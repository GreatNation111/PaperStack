import { createHmac, timingSafeEqual } from 'crypto';
import { adminDb } from './firebaseAdmin';

export const PREMIUM_DURATION_DAYS = 180;
export const FALLBACK_PLAN_AMOUNTS = [1000, 2000, 3000];

export function isPremiumActive(data: { isPremium?: boolean; premiumExpiresAt?: { toDate?: () => Date } } | undefined): boolean {
    if (!data?.isPremium) return false;
    const expiry = data.premiumExpiresAt?.toDate?.();
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

export async function getAllowedPlanAmounts(): Promise<number[]> {
    const snap = await adminDb().doc('config/pricing').get();
    const options = Array.isArray(snap.data()?.options) ? snap.data()?.options : [];
    const amounts = options
        .map((option: { amount?: number }) => Number(option.amount) || 0)
        .filter((amount: number) => amount > 0);
    return amounts.length ? amounts : FALLBACK_PLAN_AMOUNTS;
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

export async function grantPremiumFromPayment(params: {
    userId: string;
    reference: string;
    amount: number;
    paidAt?: string;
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
        const expiresAt = new Date(base.getTime() + PREMIUM_DURATION_DAYS * 24 * 60 * 60 * 1000);

        tx.set(paymentRef, {
            reference: params.reference,
            userId: params.userId,
            amount: params.amount,
            currency: 'NGN',
            status: 'success',
            paidAt: params.paidAt || now.toISOString(),
            expiresAt,
            createdAt: now,
        });

        tx.update(userRef, {
            isPremium: true,
            premiumExpiresAt: expiresAt,
            premiumReference: params.reference,
            premiumUpdatedAt: now,
        });

        return { alreadyProcessed: false, expiresAt };
    });
}
