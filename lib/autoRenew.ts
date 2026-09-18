import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';
import { getProPriceAmount, grantPremiumFromPayment, isPremiumActive, PREMIUM_DURATION_DAYS } from './premium.js';
import { sendPushToTokens } from './push.js';

const RENEW_WINDOW_DAYS = 2;

function daysFromNow(days: number) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export async function runAutoRenewals(dryRun = false) {
    const db = adminDb();
    const amount = await getProPriceAmount();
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
                }
            }
            continue;
        }

        attempted += 1;
        if (dryRun) continue;

        try {
            const chargeResponse = await fetch('https://api.paystack.co/transaction/charge_authorization', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${secret}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    authorization_code: user.paystackAuthorizationCode,
                    email: user.email,
                    amount: Math.round(amount * 100),
                    currency: 'NGN',
                    metadata: {
                        userId: userDoc.id,
                        planAmount: amount,
                        product: 'paperstack_pro',
                        kind: 'auto_renew',
                    },
                }),
            });
            const payload = await chargeResponse.json();
            const data = payload?.data;
            if (!payload?.status || data?.status !== 'success') {
                throw new Error(payload?.message || 'Auto-renew charge failed');
            }

            await grantPremiumFromPayment({
                userId: userDoc.id,
                reference: data.reference,
                amount,
                paidAt: data.paid_at,
                authorization: data.authorization,
                autoRenew: true,
            });
            renewed += 1;
        } catch (error: any) {
            failed += 1;
            await userDoc.ref.update({
                autoRenew: false,
                autoRenewLastError: error?.message || 'Auto-renew failed',
                premiumUpdatedAt: new Date(),
                ...(stillActive ? {} : { isPremium: false }),
            });

            await db.collection('notifications').add({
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
        }
    }

    return {
        dryRun,
        durationDays: PREMIUM_DURATION_DAYS,
        amount,
        attempted,
        renewed,
        failed,
        expired,
    };
}
