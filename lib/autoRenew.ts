import {applyReferralReward} from './referralGrant.js';
import {schoolPath,schoolOfProfile,paymentSchool} from '../src/lib/campus.js';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';
import { assessPaystackCharge, getPricingConfig, grantPremiumFromPayment, isPremiumActive, newPaymentReference, syncContributorPremium } from './premium.js';
import { defaultPlan, planById, planPriceAllowed } from '../src/lib/pricingPlans.js';
import { sendPushToTokens } from './push.js';

const RENEW_WINDOW_DAYS = 2;

function daysFromNow(days: number) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export async function runAutoRenewals(dryRun = false) {
    const db = adminDb();
    const pricing = await getPricingConfig();
    const bySchool = new Map<string, Awaited<ReturnType<typeof getPricingConfig>>>();
    const secret = process.env.PAYSTACK_SECRET_KEY;
    const cutoff = daysFromNow(RENEW_WINDOW_DAYS);

    const snap = await db.collection('users').where('autoRenew', '==', true).get();
    let attempted = 0;
    let renewed = 0;
    let failed = 0;
    let expired = 0;

    for (const userDoc of snap.docs) {
        const user = userDoc.data() as {
            email?: string;
            isPremium?: boolean;
            premiumExpiresAt?: { toDate?: () => Date };
            paystackAuthorizationCode?: string;
            paystackAuthReusable?: boolean;
            fcmTokens?: string[];
            notificationSettings?: { pushEnabled?: boolean };
            autoRenew?: boolean;
            premiumPlanId?: string;
        };

        const expiry = user.premiumExpiresAt?.toDate?.();
        const stillActive = isPremiumActive(user);
        const dueSoon = expiry ? expiry.getTime() <= cutoff.getTime() : false;

        if (stillActive && !dueSoon) continue;

        if (!user.paystackAuthReusable || !user.paystackAuthorizationCode || !user.email || !secret) {
            if (!stillActive) {
                expired += 1;
                if (!dryRun) {
                    await userDoc.ref.update({ isPremium: false, autoRenew: false, premiumUpdatedAt: new Date() });
                    await syncContributorPremium(userDoc.id, false);
                }
            }
            continue;
        }

        let schoolPricing;
        try {
            const school = schoolOfProfile(userDoc.data());
            schoolPricing = bySchool.get(school) ?? await getPricingConfig(school);
            bySchool.set(school, schoolPricing);
        } catch {
            // A temporary lookup failure must not cause a fallback charge or block other schools.
            failed++;
            continue;
        }
        const plan = planById(schoolPricing, user.premiumPlanId) || defaultPlan(schoolPricing);
        const agreed=userDoc.data().renewalAmount ?? planById(pricing,plan.id)?.amount;
        if(!Number.isSafeInteger(agreed) || plan.amount>agreed){
            if(!dryRun)await userDoc.ref.update({autoRenew:false,autoRenewLastError:'Please confirm the new price before renewing.'});
            failed++;
            continue;
        }
        if (!planPriceAllowed(plan)) {
            failed += 1;
            if (!dryRun) {
                await userDoc.ref.update({
                    autoRenew: false,
                    autoRenewLastError: 'This plan price needs a review before it can renew.',
                    premiumUpdatedAt: new Date(),
                });
            }
            continue;
        }

        if ((await db.doc(`deleted_accounts/${userDoc.id}`).get()).exists) continue;
        attempted += 1;
        if (dryRun) continue;

        try {
            const reference = newPaymentReference();
            await db.doc(`payments/${reference}`).set({
                reference,
                schoolId:paymentSchool(userDoc.data()),
                userId: userDoc.id,
                email: user.email,
                amount: plan.amount,
                currency: 'NGN',
                product: 'paperstack_pro',
                planId: plan.id,
                planName: plan.name,
                autoRenew: true,
                status: 'initialized',
                kind: 'auto_renew',
                initializedAt: new Date(),
                updatedAt: new Date(),
            });
            if ((await db.doc(`deleted_accounts/${userDoc.id}`).get()).exists) {
                await db.doc(`payments/${reference}`).set({ status: 'cancelled', autoRenew: false, accountDeleted: true, email: FieldValue.delete() }, { merge: true });
                continue;
            }
            const chargeResponse = await fetch('https://api.paystack.co/transaction/charge_authorization', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${secret}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    authorization_code: user.paystackAuthorizationCode,
                    email: user.email,
                    amount: Math.round(plan.amount * 100),
                    currency: 'NGN',
                    reference,
                    metadata: {
                        userId: userDoc.id,
                        planId: plan.id,
                        planAmount: plan.amount,
                        product: 'paperstack_pro',
                        kind: 'auto_renew',
                        autoRenew: true,
                    },
                }),
            });
            const payload = await chargeResponse.json();
            const data = payload?.data;
            if (!payload?.status || data?.status !== 'success' || String(data?.reference || '') !== reference) {
                await db.doc(`payments/${reference}`).set({ status: 'failed', updatedAt: new Date() }, { merge: true });
                throw new Error('Auto-renew charge failed');
            }
            const paid = assessPaystackCharge(data, pricing, { planId: plan.id, amount: plan.amount });
            if (!paid.ok) {
                throw new Error('Auto-renew charge did not match the plan price.');
            }

            await grantPremiumFromPayment({
                userId: userDoc.id,
                reference,
                amount: paid.amount,
                paidAt: data.paid_at,
                authorization: data.authorization,
                autoRenew: true,
                plan: paid.plan,
                fixedDays: paid.fixedDays,
            });
            await applyReferralReward(userDoc.id, 'paid', reference).catch(error=>console.error('Referral retry needed',error));
            renewed += 1;
        } catch (error: any) {
            failed += 1;
            if ((await db.doc(`deleted_accounts/${userDoc.id}`).get()).exists) continue;
            await userDoc.ref.update({
                autoRenew: false,
                autoRenewLastError: error?.message || 'Auto-renew failed',
                premiumUpdatedAt: new Date(),
                ...(stillActive ? {} : { isPremium: false }),
            });
            if (!stillActive) await syncContributorPremium(userDoc.id, false);

            await db.collection(schoolPath(schoolOfProfile(userDoc.data()),'notifications')).add({
                title: 'Your Pro plan needs a quick renew',
                body: 'We could not renew PaperStack Pro automatically. Open Pro in your profile to keep your timetable and reminders.',
                type: 'alert',
                target: 'user',
                targetId: userDoc.id,
                createdAt: FieldValue.serverTimestamp(),
                source: 'auto-renew',
                status: 'sent',
            });

            const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens : [];
            if (tokens.length && user.notificationSettings?.pushEnabled !== false) {
                await sendPushToTokens(
                    tokens,
                    'Time to renew PaperStack Pro',
                    'Your exam timetable and reminders pause until you renew. It only takes a minute.',
                    { route: '/premium', kind: 'renew' }
                );
            }
        }
    }

    // Clear Pro flag for expired users who are not on auto-renew
    const expiredSnap = await db.collection('users').where('isPremium', '==', true).get();
    for (const userDoc of expiredSnap.docs) {
        const user = userDoc.data();
        if (user.autoRenew) continue;
        if (isPremiumActive(user)) continue;
        expired += 1;
        if (!dryRun) {
            await userDoc.ref.update({ isPremium: false, premiumUpdatedAt: new Date() });
            await syncContributorPremium(userDoc.id, false);
        }
    }

    const headline = defaultPlan(pricing);
    return {
        dryRun,
        durationDays: headline.durationDays,
        amount: headline.amount,
        planId: headline.id,
        attempted,
        renewed,
        failed,
        expired,
    };
}
