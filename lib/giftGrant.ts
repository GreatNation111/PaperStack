import { adminAuth, adminDb } from './firebaseAdmin.js';
import { getPricingConfig, syncContributorPremium } from './premium.js';
import {
    giftCodeOk,
    normalizeEmail,
    normalizeNgPhone,
    planGiftRedeem,
    type GiftRedeemPlan,
} from '../src/lib/growth.js';
import { isPlanId, planById, type ProPlan } from '../src/lib/pricingPlans.js';

function asDate(value: unknown): Date | null {
    if (!value || typeof value !== 'object') return null;
    const stamped = value as { toDate?: () => Date };
    if (typeof stamped.toDate !== 'function') return null;
    const date = stamped.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

function text(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function planFromGift(data: Record<string, unknown>, fallback: ProPlan | null): ProPlan | null {
    const raw = data.plan;
    if (!raw || typeof raw !== 'object') return fallback;
    const plan = raw as ProPlan;
    if (!isPlanId(plan.id) || !Number.isInteger(plan.amount) || plan.amount <= 0) return fallback;
    if (!Number.isInteger(plan.durationDays) || plan.durationDays <= 0) return fallback;
    return plan;
}

export async function fulfillGiftPurchase(input: {
    reference: string;
    purchaserId: string;
    plan: ProPlan;
    amount: number;
    paidAt?: string;
    code: string;
    recipientEmail?: string | null;
    recipientPhone?: string | null;
}): Promise<{ code: string; redeemed: boolean }> {
    if (!giftCodeOk(input.code)) {
        throw Object.assign(new Error('Gift code is missing.'), { statusCode: 400 });
    }
    const db = adminDb();
    const giftRef = db.doc(`gifts/${input.code}`);
    const paymentRef = db.doc(`payments/${input.reference}`);
    const now = new Date();
    const created = await db.runTransaction(async (tx) => {
        const paymentSnap = await tx.get(paymentRef);
        const giftSnap = await tx.get(giftRef);
        if (paymentSnap.data()?.giftFulfilled === true || giftSnap.exists) return false;
        tx.set(giftRef, {
            code: input.code,
            reference: input.reference,
            purchaserId: input.purchaserId,
            recipientEmail: normalizeEmail(input.recipientEmail || '') || null,
            recipientPhone: normalizeNgPhone(input.recipientPhone || '') || null,
            plan: input.plan,
            planId: input.plan.id,
            planName: input.plan.name,
            amount: input.amount,
            status: 'unredeemed',
            createdAt: now,
        });
        tx.set(paymentRef, {
            status: 'success',
            giftSend: true,
            gift: false,
            giftCode: input.code,
            giftFulfilled: true,
            amount: input.amount,
            planId: input.plan.id,
            planName: input.plan.name,
            paidAt: input.paidAt || now.toISOString(),
            updatedAt: now,
        }, { merge: true });
        return true;
    });

    let redeemed = false;
    const email = normalizeEmail(input.recipientEmail || '');
    if (created && email) {
        try {
            const account = await adminAuth().getUserByEmail(email);
            if (account.uid !== input.purchaserId) {
                const result = await redeemGift(input.code, account.uid);
                redeemed = result.ok;
            }
        } catch (error: any) {
            if (error?.code !== 'auth/user-not-found') throw error;
        }
    }
    return { code: input.code, redeemed };
}

async function authEmailOf(uid: string): Promise<string | null> {
    try {
        const account = await adminAuth().getUser(uid);
        return normalizeEmail(account.email || '');
    } catch (error: any) {
        if (error?.code === 'auth/user-not-found') return null;
        throw error;
    }
}

export async function redeemGift(code: string, recipientId: string, typedPhone?: unknown): Promise<GiftRedeemPlan> {
    if (!giftCodeOk(code)) return { ok: false, reason: 'missing' };
    const db = adminDb();
    const now = new Date();
    const pricing = await getPricingConfig();
    const giftRef = db.doc(`gifts/${code}`);
    const recipientRef = db.doc(`users/${recipientId}`);
    const authEmail = await authEmailOf(recipientId);

    const result = await db.runTransaction(async (tx) => {
        const giftSnap = await tx.get(giftRef);
        if (!giftSnap.exists) return { ok: false as const, reason: 'missing' as const };
        const gift = giftSnap.data() || {};
        const purchaserId = text(gift.purchaserId) || '';
        const purchaserRef = db.doc(`users/${purchaserId}`);
        if ((await tx.get(db.doc(`deleted_accounts/${recipientId}`))).exists) return { ok: false as const, reason: 'missing' as const };
        const recipientSnap = await tx.get(recipientRef);
        const purchaserSnap = purchaserId ? await tx.get(purchaserRef) : null;
        if (!recipientSnap.exists) return { ok: false as const, reason: 'missing' as const };

        const fallback = planById(pricing, gift.planId);
        const plan = planFromGift(gift, fallback);
        if (!plan) return { ok: false as const, reason: 'missing' as const };

        const recipient = recipientSnap.data() || {};
        const purchaser = purchaserSnap?.data() || {};
        const phone = normalizeNgPhone(typedPhone) || text(recipient.phone);
        const decision = planGiftRedeem({
            gift: {
                status: String(gift.status || ''),
                purchaserId,
                recipientEmail: text(gift.recipientEmail),
                recipientPhone: text(gift.recipientPhone),
                plan,
            },
            recipient: {
                id: recipientId,
                email: authEmail,
                phone,
                premiumExpiresAt: asDate(recipient.premiumExpiresAt),
            },
            purchaserEmail: text(purchaser.email),
            purchaserPhone: text(purchaser.phone),
            now,
        });
        if (!decision.ok) return decision;

        const userUpdate: Record<string, unknown> = {
            isPremium: true,
            premiumExpiresAt: decision.expiresAt,
            premiumUpdatedAt: now,
            premiumPlanId: decision.plan.id,
            premiumPlanName: decision.plan.name,
            premiumReference: text(gift.reference) || code,
        };
        if (!asDate(recipient.premiumStartedAt)) userUpdate.premiumStartedAt = now;
        tx.set(recipientRef, userUpdate, { merge: true });
        tx.set(giftRef, {
            status: 'redeemed',
            redeemedBy: recipientId,
            redeemedAt: now,
        }, { merge: true });
        return decision;
    });

    if (result.ok) await syncContributorPremium(recipientId, true);
    return result;
}

export function giftRedeemMessage(reason: string): string {
    if (reason === 'used') return 'This gift has already been opened.';
    if (reason === 'self') return 'This gift is for someone else.';
    if (reason === 'email') return 'This gift is for a different email.';
    if (reason === 'phone') return 'This gift is for a different phone number.';
    return 'That gift link is not ready.';
}
