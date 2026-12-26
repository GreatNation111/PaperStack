import { FieldValue } from 'firebase-admin/firestore';
import {effectivePricing} from '../src/lib/schoolPolicy.js';
import {schoolPath,schoolOfProfile,paymentSchool} from '../src/lib/campus.js';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { adminDb } from './firebaseAdmin.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';
import { isGiftCharge } from '../src/lib/giftCharge.js';
import { makeCode, PAYSTACK_CHANNELS, GIFT_CODE_LENGTH } from '../src/lib/growth.js';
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

export { isGiftCharge };
export { LEGACY_PREMIUM_DAYS as PREMIUM_DURATION_DAYS } from '../src/lib/pricingPlans.js';

export function isPremiumActive(data: { isPremium?: boolean; premiumExpiresAt?: { toDate?: () => Date } } | undefined): boolean {
    if (!data?.isPremium) return false;
    const expiry = data.premiumExpiresAt?.toDate?.();
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

export async function getPricingConfig(school?:string | null): Promise<ResolvedPricing> {
    const snap = await adminDb().doc('config/pricing').get();
    const base=resolvePricingConfig(snap.exists ? snap.data() as Record<string, unknown> : null);
    if(!school)return base;
    const policy=await adminDb().doc('config/school_'+school).get();
    return effectivePricing(base,policy.data());
}

export async function getQuotedPlan(requestedPlanId: unknown,school?:string|null): Promise<{ pricing: ResolvedPricing; plan: ProPlan }> {
    const pricing = await getPricingConfig(school);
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

export async function syncContributorPremium(userId: string, isPremium: boolean) {
    try {
        const profile=await adminDb().doc('users/'+userId).get();
        const ref = adminDb().doc(schoolPath(schoolOfProfile(profile.data()),`contributors/${userId}`));
        const snap = await ref.get();
        if (!snap.exists || snap.data()?.isPremium === isPremium) return;
        await ref.set({ isPremium }, { merge: true });
    } catch (error) {
        console.error('Could not update contributor Pro badge:', error);
    }
}

export function newPaymentReference(): string {
    return `ps_${randomBytes(16).toString('hex')}`;
}

/** A charge can grant Pro only when our server wrote the checkout first. */
export function checkoutRecordMatches(
    stored: { userId?: string; planId?: string; amount?: number; status?: string } | null | undefined,
    userId: string,
): boolean {
    if (!stored || stored.userId !== userId) return false;
    if (stored.status === 'failed' || stored.status === 'cancelled' || stored.status === 'refunded') return false;
    return typeof stored.planId === 'string' && stored.planId.length > 0 && Number(stored.amount) > 0;
}

/** Gift codes come from the checkout we stored. A mismatched metadata code is rejected. */
export function storedGiftCode(
    stored: { giftCode?: string } | null | undefined,
    metadataCode: unknown,
): string {
    const storedCode = String(stored?.giftCode || '').trim().toLowerCase();
    const meta = String(metadataCode || '').trim().toLowerCase();
    if (!storedCode) return '';
    if (meta && meta !== storedCode) return '';
    return storedCode;
}

export async function createProCheckout(input: {
    schoolId:string|null;
    userId: string;
    email: string;
    plan: ProPlan;
    autoRenew?: boolean;
    gift?: boolean;
    giftSend?: boolean;
    recipientEmail?: string | null;
    recipientPhone?: string | null;
}) {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
        throw Object.assign(new Error('Payments are not ready yet. Please try again shortly.'), { statusCode: 503 });
    }
    const giftSend = Boolean(input.giftSend);
    const gift = giftSend ? false : Boolean(input.gift);
    const autoRenew = gift || giftSend ? false : Boolean(input.autoRenew);
    const amount = input.plan.amount;
    const appUrl = getPublicAppUrl();
    const giftCode = giftSend ? makeCode(GIFT_CODE_LENGTH) : '';
    const reference = newPaymentReference();
    const paymentRef = adminDb().doc(`payments/${reference}`);
    await paymentRef.set({
        reference,
        userId: input.userId,
        schoolId:input.schoolId,
        email: input.email,
        amount,
        currency: 'NGN',
        product: 'paperstack_pro',
        planId: input.plan.id,
        planName: input.plan.name,
        autoRenew,
        gift,
        giftSend,
        giftCode,
        recipientEmail: input.recipientEmail || '',
        recipientPhone: input.recipientPhone || '',
        status: 'initialized',
        initializedAt: new Date(),
        updatedAt: new Date(),
    });
    const initResponse = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            email: input.email,
            amount: Math.round(amount * 100),
            currency: 'NGN',
            reference,
            channels: [...PAYSTACK_CHANNELS],
            callback_url: gift ? `${appUrl}/payment/gift` : `${appUrl}/payment/callback`,
            metadata: {
                userId: input.userId,
                planId: input.plan.id,
                planAmount: amount,
                product: 'paperstack_pro',
                autoRenew,
                gift,
                giftSend,
                giftCode,
                recipientEmail: input.recipientEmail || '',
                recipientPhone: input.recipientPhone || '',
            },
        }),
    });
    const payload = await initResponse.json();
    const returnedReference = String(payload?.data?.reference || '').trim();
    if (!payload?.status || !payload?.data?.access_code || returnedReference !== reference) {
        await paymentRef.set({ status: 'failed', updatedAt: new Date() }, { merge: true });
        throw Object.assign(new Error('Could not start payment.'), { statusCode: 400 });
    }
    const accessCode = String(payload.data.access_code);
    const authorizationUrl = String(payload.data.authorization_url || '').trim();
    return {
        accessCode,
        reference,
        authorizationUrl,
        amount,
        planId: input.plan.id,
        planName: input.plan.name,
        giftCode,
        giftSend,
    };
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
    gift?: boolean;
    provider?: 'paystack' | 'revenuecat';
    sandbox?:boolean;
    store?: string | null;
}) {
    const db = adminDb();
    const paymentRef = db.doc(`payments/${params.reference}`);

    const result = await db.runTransaction(async (tx) => {
        const existing = await tx.get(paymentRef);
        const existingStatus = existing.data()?.status;
        if (existing.exists && (existingStatus === 'success' || existingStatus === 'refunded')) {
            return {
                alreadyProcessed: true,
                refunded: existingStatus === 'refunded',
                expiresAt: existing.data()?.expiresAt,
            };
        }

        const userRef = db.doc(`users/${params.userId}`);
        const deleted = await tx.get(db.doc(`deleted_accounts/${params.userId}`));
        if (deleted.exists) {
            // An already-authorised payment may arrive after account closure. Keep the
            // receipt for reconciliation instead of resurrecting access or charging again.
            tx.set(paymentRef, {
                reference: params.reference, userId: params.userId, amount: params.amount,
                currency: 'NGN', status: 'success', planId: params.plan.id,
                planName: params.plan.name, paidAt: params.paidAt || new Date().toISOString(),
                autoRenew: false, provider: params.provider || 'paystack',
                accountDeleted: true, requiresPaymentReview: true,
                email: FieldValue.delete(), updatedAt: new Date(),
                ...(params.store ? { store: params.store } : {}),
            }, { merge: true });
            return { alreadyProcessed: false, refunded: false, expiresAt: undefined, accountDeleted: true };
        }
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
            const policy=await tx.get(db.doc('config/school_'+schoolOfProfile(user)));
            const globalData = {...globalSnap.data(),...policy.data()};
            currentSemester = typeof globalData.currentSemester === 'string' ? globalData.currentSemester : null;
            currentSession = typeof globalData.currentSession === 'string' ? globalData.currentSession : null;
            const departmentId = typeof user.departmentId === 'string' ? user.departmentId.trim() : '';
            if (departmentId && !departmentId.includes('/')) {
                const timetableSnap = await tx.get(db.doc(schoolPath(schoolOfProfile(user),`timetables/${departmentId}`)));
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
        const gift = Boolean(params.gift);
        const paidAt = params.paidAt ? new Date(params.paidAt) : now;

        const userUpdate: Record<string, unknown> = {
            isPremium: true,
            premiumExpiresAt: expiresAt,
            premiumReference: params.reference,
            premiumUpdatedAt: now,
            premiumPlanId: params.plan.id,
            premiumPlanName: params.plan.name,
        };
        if (!asDate(user.premiumStartedAt)) {
            userUpdate.premiumStartedAt = Number.isNaN(paidAt.getTime()) ? now : paidAt;
        }

        if (reusable && !gift) {
            userUpdate.paystackAuthorizationCode = authorization?.authorization_code;
            userUpdate.paystackCardLast4 = authorization?.last4 || '';
            userUpdate.paystackCardBank = authorization?.bank || '';
            userUpdate.paystackAuthReusable = true;
            userUpdate.renewalAmount = params.amount;
            if (params.autoRenew) {
                userUpdate.autoRenew = true;
            }
        }

        tx.set(paymentRef, {
            reference: params.reference,
            userId: params.userId,
            schoolId:existing.exists ? existing.data()?.schoolId ?? null : paymentSchool(user),
            amount: params.amount,
            currency: 'NGN',
            status: 'success',
            planId: params.plan.id,
            planName: params.plan.name,
            paidAt: params.paidAt || now.toISOString(),
            expiresAt,
            createdAt: existing.data()?.createdAt || now,
            autoRenew: Boolean(params.autoRenew && reusable && !gift),
            gift,
            provider: params.provider || 'paystack',
            ...(params.sandbox ? { sandbox: true } : {}),
            ...(params.store ? { store: params.store } : {}),
            updatedAt: now,
        }, { merge: true });

        tx.update(userRef, userUpdate);

        return { alreadyProcessed: false, expiresAt, reusable, refunded:false };
    });

    if (!result.accountDeleted && !(await db.doc(`deleted_accounts/${params.userId}`).get()).exists) await syncContributorPremium(params.userId, true);
    return result;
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
    await syncContributorPremium(userId, false);
}
