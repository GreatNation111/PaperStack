import { createHmac, timingSafeEqual } from 'crypto';
import { adminDb } from './firebaseAdmin.js';

export const PREMIUM_DURATION_DAYS = 90;
export function isPremiumActive(data: { isPremium?: boolean; premiumExpiresAt?: { toDate?: () => Date } } | undefined): boolean {
    if (!data?.isPremium) return false;
    const expiry = data.premiumExpiresAt?.toDate?.();
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

export async function getProPriceAmount(): Promise<number> {
    const snap = await adminDb().doc('config/pricing').get();
    if (!snap.exists) throw new Error('Pro pricing is not configured.');
    const data = snap.data() || {};
    const amount = Number(data.amount) || Number(data.options?.[0]?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Pro pricing is invalid.');
    return amount;
}

export function resolvePaystackPlanPayment(data: {
    amount?: number;
    requested_amount?: number;
    fees?: number;
    currency?: string;
    metadata?: { planAmount?: number | string };
}): { ok: boolean; planAmount: number; chargedAmount: number } {
    const planAmount = Number(data?.metadata?.planAmount) || 0;
    const chargedKobo = Number(data?.amount) || 0;
    const requestedKobo = Number(data?.requested_amount) || 0;
    const feesKobo = Number(data?.fees) || 0;
    const planKobo = Math.round(planAmount * 100);
    const currency = String(data?.currency || 'NGN').toUpperCase();
    const chargedAmount = chargedKobo / 100;

    if (currency !== 'NGN' || planKobo <= 0) {
        return { ok: false, planAmount, chargedAmount };
    }

    const matchesRequested = requestedKobo === planKobo;
    const matchesAfterFees = feesKobo > 0 && chargedKobo - feesKobo === planKobo;
    const coversPlan = chargedKobo >= planKobo;

    return {
        ok: matchesRequested || matchesAfterFees || coversPlan,
        planAmount,
        chargedAmount,
    };
}

export async function verifyPaystackReference(reference: string) {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
        throw new Error('PAYSTACK_SECRET_KEY is not configured.');
    }

    const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${secret}` } }
    );
    return response.json();
}

export function isValidPaystackSignature(rawBody: string, signature: string | undefined): boolean {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret || !signature) return false;

    const hash = createHmac('sha512', secret).update(rawBody).digest('hex');
    const expected = Buffer.from(hash);
    const received = Buffer.from(signature);
    if (expected.length !== received.length) return false;
    return timingSafeEqual(expected, received);
}

export type PaystackAuthorization = {
    authorization_code?: string;
    last4?: string;
    bank?: string;
    reusable?: boolean;
    card_type?: string;
};

function addPremiumPeriod(from: Date): Date {
    return new Date(from.getTime() + PREMIUM_DURATION_DAYS * 24 * 60 * 60 * 1000);
}

export async function grantPremiumFromPayment(params: {
    userId: string;
    reference: string;
    amount: number;
    paidAt?: string;
    authorization?: PaystackAuthorization | null;
    autoRenew?: boolean;
}) {
    const db = adminDb();
    const paymentRef = db.doc(`payments/${params.reference}`);

    return db.runTransaction(async (tx) => {
        const existing = await tx.get(paymentRef);
        if (existing.exists && existing.data()?.status === 'success') {
            return {
                alreadyProcessed: true,
                expiresAt: existing.data()?.expiresAt,
            };
        }

        const userRef = db.doc(`users/${params.userId}`);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
            throw new Error('User not found');
        }

        const user = userSnap.data() || {};
        const now = new Date();
        const currentExpiry = typeof user.premiumExpiresAt?.toDate === 'function'
            ? user.premiumExpiresAt.toDate() as Date
            : null;
        const base = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
        const expiresAt = addPremiumPeriod(base);
        const authorization = params.authorization;
        const reusable = Boolean(authorization?.reusable && authorization?.authorization_code);

        const userUpdate: Record<string, unknown> = {
            isPremium: true,
            premiumExpiresAt: expiresAt,
            premiumReference: params.reference,
            premiumUpdatedAt: now,
        };

        if (reusable) {
            userUpdate.paystackAuthorizationCode = authorization?.authorization_code;
            userUpdate.paystackCardLast4 = authorization?.last4 || '';
            userUpdate.paystackCardBank = authorization?.bank || '';
            userUpdate.paystackAuthReusable = true;
            if (params.autoRenew) {
                userUpdate.autoRenew = true;
            }
        }

        tx.set(paymentRef, {
            reference: params.reference,
            userId: params.userId,
            amount: params.amount,
            currency: 'NGN',
            status: 'success',
            paidAt: params.paidAt || now.toISOString(),
            expiresAt,
            createdAt: now,
            autoRenew: Boolean(params.autoRenew && reusable),
        });

        tx.update(userRef, userUpdate);

        return { alreadyProcessed: false, expiresAt, reusable };
    });
}

export async function extendPremium(userId: string, fromDate?: Date) {
    const userRef = adminDb().doc(`users/${userId}`);
    const snap = await userRef.get();
    if (!snap.exists) throw new Error('User not found');
    const user = snap.data() || {};
    const now = new Date();
    const currentExpiry = typeof user.premiumExpiresAt?.toDate === 'function'
        ? user.premiumExpiresAt.toDate() as Date
        : null;
    const base = fromDate || (currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now);
    const expiresAt = addPremiumPeriod(base);
    await userRef.update({
        isPremium: true,
        premiumExpiresAt: expiresAt,
        premiumUpdatedAt: now,
    });
    return expiresAt;
}

export async function revokePremium(userId: string) {
    await adminDb().doc(`users/${userId}`).update({
        isPremium: false,
        autoRenew: false,
        premiumUpdatedAt: new Date(),
    });
}
