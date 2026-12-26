import { timingSafeEqual } from 'crypto';
import {applyReferralReward} from './referralGrant.js';
import { adminDb } from './firebaseAdmin.js';
import { getPricingConfig, grantPremiumFromPayment, syncContributorPremium } from './premium.js';
import { planById } from '../src/lib/pricingPlans.js';
import { planIdFromStoreProduct, storePriceNgn, type StorePlanId } from '../src/lib/storeCatalog.js';

const GRANT_EVENTS = new Set(['NON_RENEWING_PURCHASE', 'INITIAL_PURCHASE']);
const REFUND_EVENTS = new Set(['CANCELLATION', 'REFUND']);

export interface RevenueCatEvent {
    type: string;
    id: string;
    appUserId: string;
    productId: string;
    transactionId: string;
    store: string;
    environment: string;
    purchasedAtMs: number | null;
    cancelReason: string;
}

/** Firebase Auth uids. Rejects anonymous RevenueCat ids and path characters. */
export function firebaseUidOk(value: string): boolean {
    return /^[A-Za-z0-9_-]{1,128}$/.test(value) && !value.startsWith('$');
}

export type RevenueCatDecision =
    | { action: 'ignore'; reason: string }
    | { action: 'grant'; planId: StorePlanId; reference: string; userId: string; amount: number; store: string; paidAt?: string }
    | { action: 'revoke'; userId: string; reference: string };

export function isValidRevenueCatAuthorization(header: string | undefined, secret = process.env.REVENUECAT_WEBHOOK_SECRET): boolean {
    const configured = typeof secret === 'string' ? secret.trim() : '';
    const receivedText = typeof header === 'string' ? header.trim() : '';
    if (!configured || !receivedText) return false;
    const candidates = [configured];
    if (!configured.startsWith('Bearer ')) candidates.push(`Bearer ${configured}`);
    const received = Buffer.from(receivedText);
    return candidates.some((candidate) => {
        const expected = Buffer.from(candidate);
        if (expected.length !== received.length) return false;
        return timingSafeEqual(expected, received);
    });
}

export function readRevenueCatEvent(body: unknown): RevenueCatEvent | null {
    if (!body || typeof body !== 'object') return null;
    const root = body as { event?: unknown };
    const event = root.event && typeof root.event === 'object' ? root.event as Record<string, unknown> : body as Record<string, unknown>;
    const type = typeof event.type === 'string' ? event.type.trim() : '';
    if (!type) return null;
    const appUserId = typeof event.app_user_id === 'string' ? event.app_user_id.trim() : '';
    const productId = typeof event.product_id === 'string' ? event.product_id.trim() : '';
    const id = typeof event.id === 'string' ? event.id.trim() : '';
    const transactionId = typeof event.transaction_id === 'string' ? event.transaction_id.trim() : '';
    const store = typeof event.store === 'string' ? event.store.trim() : '';
    const environment = typeof event.environment === 'string' ? event.environment.trim().toUpperCase() : '';
    const purchasedAtMs = typeof event.purchased_at_ms === 'number' && Number.isFinite(event.purchased_at_ms)
        ? event.purchased_at_ms
        : null;
    const cancelReason = typeof event.cancel_reason === 'string' ? event.cancel_reason.trim() : '';
    return { type, id, appUserId, productId, transactionId, store, environment, purchasedAtMs, cancelReason };
}

export function decideRevenueCatAction(event: RevenueCatEvent, options?: { allowSandbox?: boolean }): RevenueCatDecision {
    if (event.type === 'TEST') return { action: 'ignore', reason: 'test' };
    if (event.environment === 'SANDBOX' && !options?.allowSandbox) {
        return { action: 'ignore', reason: 'sandbox' };
    }
    if (!firebaseUidOk(event.appUserId)) {
        return { action: 'ignore', reason: 'anonymous' };
    }
    const reference = `rc_${event.transactionId || event.id || 'missing'}`;
    if (GRANT_EVENTS.has(event.type)) {
        const planId = planIdFromStoreProduct(event.productId);
        if (!planId) return { action: 'ignore', reason: 'unknown-product' };
        if (!event.transactionId && !event.id) return { action: 'ignore', reason: 'missing-reference' };
        const paidAt = event.purchasedAtMs ? new Date(event.purchasedAtMs).toISOString() : undefined;
        return {
            action: 'grant',
            planId,
            reference,
            userId: event.appUserId,
            amount: storePriceNgn(planId),
            store: event.store,
            paidAt,
        };
    }
    if (REFUND_EVENTS.has(event.type) && event.cancelReason === 'CUSTOMER_SUPPORT') {
        if (!event.appUserId) return { action: 'ignore', reason: 'anonymous' };
        return { action: 'revoke', userId: event.appUserId, reference };
    }
    if (event.type === 'REFUND') {
        return { action: 'revoke', userId: event.appUserId, reference };
    }
    return { action: 'ignore', reason: event.type.toLowerCase() };
}

/**
 * Grants or revokes Pro for a verified RevenueCat event.
 * Expiry uses `grantPremiumFromPayment`, which calls `computePlanExpiry`.
 * That helper extends an unexpired plan (the same idea as `extendExpiry`) and
 * lines semester and session plans up with the student's exam dates.
 */
async function revokeStorePurchase(userId: string, reference: string): Promise<boolean> {
    const db = adminDb();
    const paymentRef = db.doc(`payments/${reference}`);
    const userRef = db.doc(`users/${userId}`);
    const revoked = await db.runTransaction(async (tx) => {
        const payment = await tx.get(paymentRef);
        if (payment.data()?.status === 'refunded') return false;
        const user = await tx.get(userRef);
        tx.set(paymentRef, {
            reference,
            userId,
            status: 'refunded',
            provider: 'revenuecat',
            updatedAt: new Date(),
        }, { merge: true });
        if (!user.exists) return false;
        const current = user.data()?.premiumReference;
        if (typeof current === 'string' && current && current !== reference) return false;
        tx.set(userRef, {
            isPremium: false,
            autoRenew: false,
            premiumUpdatedAt: new Date(),
        }, { merge: true });
        return true;
    });
    if (revoked) await syncContributorPremium(userId, false);
    return revoked;
}

export async function applyRevenueCatEvent(event: RevenueCatEvent) {
    const decision = decideRevenueCatAction(event, {
        allowSandbox: process.env.REVENUECAT_ALLOW_SANDBOX === '1',
    });
    if (decision.action === 'ignore') return decision;
    if (decision.action === 'revoke') {
        await revokeStorePurchase(decision.userId, decision.reference);
        return decision;
    }
    const pricing = await getPricingConfig();
    const plan = planById(pricing, decision.planId);
    if (!plan) {
        throw Object.assign(new Error('Store plan is not configured.'), { statusCode: 500 });
    }
    const granted = await grantPremiumFromPayment({
        userId: decision.userId,
        reference: decision.reference,
        amount: decision.amount,
        paidAt: decision.paidAt,
        plan,
        provider: 'revenuecat',
        sandbox: event.environment === 'SANDBOX',
        store: decision.store || null,
    });
    if(event.environment!=='SANDBOX' && !granted.refunded) await applyReferralReward(decision.userId, 'paid', decision.reference);
    return { ...decision, alreadyProcessed: granted.alreadyProcessed, expiresAt: granted.expiresAt };
}
