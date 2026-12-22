import { applyCors } from '../lib/http.js';
import { adminDb } from '../lib/firebaseAdmin.js';
import { fulfillGiftPurchase } from '../lib/giftGrant.js';
import { assessPaystackCharge, checkoutRecordMatches, getPricingConfig, grantPremiumFromPayment, isGiftCharge, isValidPaystackSignature, storedGiftCode } from '../lib/premium.js';
import { applyRevenueCatEvent, isValidRevenueCatAuthorization, readRevenueCatEvent } from '../lib/revenueCat.js';
import { applyReferralReward } from '../lib/referralGrant.js';
import { isGiftSend } from '../src/lib/giftCharge.js';
import { giftCodeOk } from '../src/lib/growth.js';

function queryFlag(req: any, key: string): boolean {
    const value = req.query?.[key];
    const text = Array.isArray(value) ? value[0] : value;
    return text === '1' || text === 'true';
}

export const config = {
    api: {
        bodyParser: false,
    },
};

async function readRawBody(req: any): Promise<string> {
    if (typeof req.body === 'string') return req.body;
    if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const rawBody = await readRawBody(req);
        if (queryFlag(req, 'revenuecat')) {
            const authorization = String(req.headers?.authorization || req.headers?.Authorization || '');
            if (!isValidRevenueCatAuthorization(authorization)) {
                return res.status(401).json({ error: 'Invalid authorization' });
            }
            let parsed: unknown = null;
            try {
                parsed = rawBody ? JSON.parse(rawBody) : null;
            } catch {
                return res.status(400).json({ error: 'Invalid JSON' });
            }
            const event = readRevenueCatEvent(parsed);
            if (!event) return res.status(200).json({ received: true, ignored: true });
            try {
                const result = await applyRevenueCatEvent(event);
                return res.status(200).json({ received: true, ...result });
            } catch (error: any) {
                if (error?.message === 'User not found') {
                    return res.status(500).json({ error: 'User not found' });
                }
                console.error('RevenueCat webhook error:', error);
                return res.status(500).json({ error: 'Could not apply the store purchase.' });
            }
        }

        const signature = String(req.headers['x-paystack-signature'] || '');

        if (!isValidPaystackSignature(rawBody, signature)) {
            return res.status(401).json({ error: 'Invalid signature' });
        }

        const event = JSON.parse(rawBody);
        if (event?.event !== 'charge.success') {
            return res.status(200).json({ received: true });
        }

        const data = event.data || {};
        const userId = data?.metadata?.userId;
        const reference = data?.reference;
        if (!userId || !reference) {
            return res.status(200).json({ received: true, ignored: true });
        }

        const pricing = await getPricingConfig();
        const storedSnap = await adminDb().doc(`payments/${reference}`).get();
        const stored = storedSnap.data();
        if (!checkoutRecordMatches(stored, userId)) {
            return res.status(200).json({ received: true, ignored: true });
        }
        const payment = assessPaystackCharge(data, pricing, stored);

        if (!payment.ok) {
            return res.status(200).json({ received: true, ignored: true });
        }

        const giftSend = isGiftSend(data?.metadata, stored?.giftSend);
        if (giftSend) {
            const code = storedGiftCode(stored, data?.metadata?.giftCode);
            if (!giftCodeOk(code)) {
                return res.status(200).json({ received: true, ignored: true });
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
            return res.status(200).json({ received: true, giftSent: true });
        }

        const gift = isGiftCharge(data?.metadata, stored?.gift);
        const grant = await grantPremiumFromPayment({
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
            if (!grant.refunded) await applyReferralReward(userId, 'paid', reference);
        } catch (referralError) {
            console.error('Referral reward error:', referralError);
            return res.status(500).json({error:'Retry referral processing.'});
        }

        return res.status(200).json({ received: true });
    } catch (error: any) {
        console.error('Paystack webhook error:', error);
        return res.status(500).json({ error: 'Webhook processing failed.' });
    }
}
