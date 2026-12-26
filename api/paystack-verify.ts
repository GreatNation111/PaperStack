import { assertAppCheck } from '../lib/appCheck.js';
import { applyCors, publicErrorMessage } from '../lib/http.js';
import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { fulfillGiftPurchase } from '../lib/giftGrant.js';
import { assessPaystackCharge, checkoutRecordMatches, getPricingConfig, grantPremiumFromPayment, isGiftCharge, storedGiftCode, verifyPaystackReference } from '../lib/premium.js';
import { applyReferralReward } from '../lib/referralGrant.js';
import { isGiftSend } from '../src/lib/giftCharge.js';
import { giftCodeOk } from '../src/lib/growth.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';

function isoStamp(value: unknown): string | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
    if (typeof value === 'string') {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date.toISOString();
    }
    if (typeof value === 'object' && typeof (value as { toDate?: unknown }).toDate === 'function') {
        const date = (value as { toDate: () => Date }).toDate();
        return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
    }
    return null;
}

function paymentMethodLabel(data: {
    channel?: string;
    authorization?: { channel?: string; card_type?: string; brand?: string; bank?: string; last4?: string };
} | null | undefined): string | null {
    const authorization = data?.authorization;
    const channel = String(data?.channel || authorization?.channel || '').toLowerCase();
    const last4 = String(authorization?.last4 || '').replace(/\D/g, '').slice(-4);
    const brand = String(authorization?.card_type || authorization?.brand || '').trim();
    const bank = String(authorization?.bank || '').trim();
    if (channel === 'card') {
        const name = brand || 'Card';
        return last4 ? `${name} ···· ${last4}` : name;
    }
    const known: Record<string, string> = {
        bank: 'Bank',
        bank_transfer: 'Bank transfer',
        dedicated_nuban: 'Bank transfer',
        ussd: 'USSD',
        qr: 'QR',
        mobile_money: 'Mobile money',
        eft: 'Bank transfer',
    };
    const label = known[channel];
    if (!label) return null;
    if (bank && channel !== 'ussd' && channel !== 'qr') return `${label} · ${bank}`;
    return label;
}

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers?.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) {
            return res.status(401).json({ error: 'Please sign in to finish payment.' });
        }

        await assertAppCheck(req);
        const decoded = await verifyActiveIdToken(token);
        const reference = String(req.body?.reference || '').trim();
        if (reference.length > 100) {
            return res.status(400).json({ error: 'Missing payment reference.' });
        }
        const clientEvent = String(req.body?.clientEvent || '').trim().toLowerCase();
        if (!reference) {
            return res.status(400).json({ error: 'Missing payment reference.' });
        }

        // If client explicitly notifies that checkout modal was cancelled or errored before completion,
        // record that lifecycle state on the initialized payment document without granting Pro.
        if (clientEvent === 'cancelled' || clientEvent === 'error') {
            const paymentRef = adminDb().doc(`payments/${reference}`);
            const paymentSnap = await paymentRef.get();
            const existing = paymentSnap.data();
            if (existing && existing.userId === decoded.uid && existing.status !== 'success') {
                await paymentRef.set(
                    {
                        status: clientEvent === 'cancelled' ? 'cancelled' : 'failed',
                        cancelledAt: new Date(),
                        updatedAt: new Date(),
                    },
                    { merge: true }
                );
            }
            return res.status(200).json({ recorded: true, status: clientEvent });
        }

        const payload = await verifyPaystackReference(reference);
        const data = payload?.data;
        if (!payload?.status || data?.status !== 'success') {
            const gatewayStatus = String(data?.status || 'abandoned').toLowerCase();
            if (data?.metadata?.userId === decoded.uid) {
                await adminDb()
                    .doc(`payments/${reference}`)
                    .set(
                        {
                            reference,
                            userId: decoded.uid,
                            status: gatewayStatus === 'failed' ? 'failed' : 'abandoned',
                            gatewayResponse: data?.gateway_response || payload?.message || null,
                            updatedAt: new Date(),
                        },
                        { merge: true }
                    );
            }
            return res.status(400).json({ error: payload?.message || 'Payment could not be confirmed yet.' });
        }

        const userId = data?.metadata?.userId;
        const pricing = await getPricingConfig();
        const storedSnap = await adminDb().doc(`payments/${reference}`).get();
        const stored = storedSnap.data();
        if (stored?.userId && stored.userId !== decoded.uid) {
            return res.status(403).json({ error: 'This payment does not belong to your account.' });
        }
        if (!checkoutRecordMatches(stored, decoded.uid)) {
            return res.status(400).json({ error: 'This payment could not be confirmed.' });
        }
        const payment = assessPaystackCharge(data, pricing, stored);

        if (!userId || userId !== decoded.uid) {
            return res.status(403).json({ error: 'This payment does not belong to your account.' });
        }

        if (!payment.ok) {
            return res.status(400).json({ error: 'This payment does not match the plan you chose.' });
        }

        const giftSend = isGiftSend(data?.metadata, stored?.giftSend);
        if (giftSend) {
            const code = storedGiftCode(stored, data?.metadata?.giftCode);
            if (!giftCodeOk(code)) {
                return res.status(400).json({ error: 'This gift is not ready yet.' });
            }
            await fulfillGiftPurchase({
                reference,
                purchaserId: userId,
                plan: payment.plan,
                amount: payment.amount,
                paidAt: data?.paid_at,
                code,
                recipientEmail: data?.metadata?.recipientEmail || stored?.recipientEmail,
                recipientPhone: data?.metadata?.recipientPhone || stored?.recipientPhone,
            });
            return res.status(200).json({
                success: true,
                giftSent: true,
                giftCode: code,
                giftUrl: `${getPublicAppUrl()}/gift/${code}`,
                planId: payment.plan.id,
                planName: payment.plan.name,
            });
        }

        const gift = isGiftCharge(data?.metadata, stored?.gift);
        const result = await grantPremiumFromPayment({
            userId,
            reference,
            amount: payment.amount,
            paidAt: data?.paid_at,
            authorization: gift ? null : data?.authorization,
            autoRenew: gift ? false : Boolean(data?.metadata?.autoRenew),
            plan: payment.plan,
            fixedDays: payment.fixedDays,
            gift,
        });
        try {
            if (!result.refunded) await applyReferralReward(userId, 'paid', reference);
        } catch (referralError) {
            console.error('Referral reward error:', referralError);
        }

        return res.status(200).json({
            success: true,
            alreadyProcessed: result.alreadyProcessed,
            expiresAt: isoStamp(result.expiresAt),
            planId: payment.plan.id,
            planName: payment.plan.name,
            amount: payment.amount,
            reference,
            paidAt: isoStamp(data?.paid_at) || isoStamp(data?.paidAt) || new Date().toISOString(),
            method: paymentMethodLabel(data),
        });
    } catch (error: any) {
        console.error('Paystack verify error:', error);
        if (error.code === 'auth/email-not-verified') {
            return res.status(403).json({ error: 'Please verify your email before confirming payment.' });
        }
        if (error?.statusCode === 401) {
            return res.status(401).json({ error: 'App Check is required.' });
        }
        const status = Number(error?.statusCode) || 500;
        return res.status(status >= 400 && status < 600 ? status : 500).json({
            error: publicErrorMessage(error, 'Could not confirm payment.', status),
        });
    }
}
