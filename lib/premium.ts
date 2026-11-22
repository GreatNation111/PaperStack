import { createHmac, timingSafeEqual } from 'crypto';
import { adminDb } from './firebaseAdmin.js';
import {
    assessPaidPlan,
    computePlanExpiry,
    defaultPlan,
    isPlanId,
    planById,
    planPriceAllowed,
    resolvePricingConfig,
    type ExamDateHint,
    type PaidPlanDecision,
    type ProPlan,
    type ResolvedPricing,
} from '../src/lib/pricingPlans.js';

export { LEGACY_PREMIUM_DAYS as PREMIUM_DURATION_DAYS } from '../src/lib/pricingPlans.js';

export function isPremiumActive(data: { isPremium?: boolean; premiumExpiresAt?: { toDate?: () => Date } } | undefined): boolean {
    if (!data?.isPremium) return false;
    const expiry = data.premiumExpiresAt?.toDate?.();
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

export async function getPricingConfig(): Promise<ResolvedPricing> {
    const snap = await adminDb().doc('config/pricing').get();
    return resolvePricingConfig(snap.exists ? snap.data() as Record<string, unknown> : null);
}

export async function getQuotedPlan(requestedPlanId: unknown): Promise<{ pricing: ResolvedPricing; plan: ProPlan }> {
    const pricing = await getPricingConfig();
    const plan = requestedPlanId
        ? planById(pricing, requestedPlanId)
        : defaultPlan(pricing);
    if (!plan || (requestedPlanId && !isPlanId(requestedPlanId))) {
        throw Object.assign(new Error('Pick a plan.'), { statusCode: 400 });
    }
    if (!planPriceAllowed(plan)) {
        throw Object.assign(new Error('This plan is not available right now.'), { statusCode: 503 });
    }
    return { pricing, plan };
}

export async function getProPriceAmount(): Promise<number> {
    const { plan } = await getQuotedPlan(undefined);
    return plan.amount;
}

export function assessPaystackCharge(
    data: {
        amount?: number;
        requested_amount?: number;
        fees?: number;
        currency?: string;
        metadata?: { planAmount?: number | string; planId?: string };
    },
    pricing: ResolvedPricing,
    stored?: { planId?: string; amount?: number } | null
): PaidPlanDecision {
    return assessPaidPlan({
        currency: data?.currency,
        amountKobo: data?.amount,
        requestedAmountKobo: data?.requested_amount,
        feesKobo: data?.fees,
        metadataPlanId: data?.metadata?.planId,
        metadataPlanAmount: Number(data?.metadata?.planAmount),
        storedPlanId: stored?.planId,
        storedAmount: stored?.amount,
        pricing,
    });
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

function asDate(value: unknown): Date | null {
    if (!value || typeof value !== 'object') return null;
    const stamped = value as { toDate?: () => Date };
    if (typeof stamped.toDate !== 'function') return null;
    const date = stamped.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

export async function grantPremiumFromPayment(params: {
    userId: string;
    reference: string;
    amount: number;
    paidAt?: string;
    authorization?: PaystackAuthorization | null;
    autoRenew?: boolean;
    plan: ProPlan;
    fixedDays?: number;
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
        const needsExams = !params.fixedDays && params.plan.durationMode !== 'fixed_days';
        let currentSemester: string | null = null;
        let currentSession: string | null = null;
        let exams: ExamDateHint[] = [];
        if (needsExams) {
            const globalSnap = await tx.get(db.doc('config/global'));
            const globalData = globalSnap.data() || {};
            currentSemester = typeof globalData.currentSemester === 'string' ? globalData.currentSemester : null;
            currentSession = typeof globalData.currentSession === 'string' ? globalData.currentSession : null;
            const departmentId = typeof user.departmentId === 'string' ? user.departmentId.trim() : '';
            if (departmentId && !departmentId.includes('/')) {
                const timetableSnap = await tx.get(db.doc(`timetables/${departmentId}`));
                const timetableExams = timetableSnap.data()?.exams;
                if (Array.isArray(timetableExams)) exams = timetableExams as ExamDateHint[];
            }
        }

        const currentExpiry = asDate(user.premiumExpiresAt);
        const expiresAt = computePlanExpiry({
            plan: params.plan,
            now,
            currentExpiry,
            exams,
            currentSemester,
            currentSession,
            student: {
                level: typeof user.level === 'string' ? user.level : null,
                option: typeof user.option === 'string' ? user.option : null,
            },
            fixedDays: params.fixedDays,
        });
        const authorization = params.authorization;
        const reusable = Boolean(authorization?.reusable && authorization?.authorization_code);

        const userUpdate: Record<string, unknown> = {
            isPremium: true,
            premiumExpiresAt: expiresAt,
            premiumReference: params.reference,
            premiumUpdatedAt: now,
            premiumPlanId: params.plan.id,
            premiumPlanName: params.plan.name,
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
            planId: params.plan.id,
            planName: params.plan.name,
            paidAt: params.paidAt || now.toISOString(),
            expiresAt,
            createdAt: existing.data()?.createdAt || now,
            autoRenew: Boolean(params.autoRenew && reusable),
            updatedAt: now,
        }, { merge: true });

        tx.update(userRef, userUpdate);

        return { alreadyProcessed: false, expiresAt, reusable };
    });
}

export async function extendPremium(userId: string, fromDate?: Date) {
    const pricing = await getPricingConfig();
    const plan = defaultPlan(pricing);
    const userRef = adminDb().doc(`users/${userId}`);
    const snap = await userRef.get();
    if (!snap.exists) throw new Error('User not found');
    const user = snap.data() || {};
    const now = new Date();
    const currentExpiry = asDate(user.premiumExpiresAt);
    const expiresAt = computePlanExpiry({
        plan,
        now,
        currentExpiry: fromDate || currentExpiry,
    });
    await userRef.update({
        isPremium: true,
        premiumExpiresAt: expiresAt,
        premiumPlanId: plan.id,
        premiumPlanName: plan.name,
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
