import { applyCors } from '../lib/http.js';
import { adminDb } from '../lib/firebaseAdmin.js';
import { fulfillGiftPurchase } from '../lib/giftGrant.js';
import { assessPaystackCharge, checkoutRecordMatches, getPricingConfig, grantPremiumFromPayment, isGiftCharge, isValidPaystackSignature, storedGiftCode } from '../lib/premium.js';
import { applyReferralReward } from '../lib/referralGrant.js';
import { isGiftSend } from '../src/lib/giftCharge.js';
import { giftCodeOk } from '../src/lib/growth.js';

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
        await grantPremiumFromPayment({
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
            await applyReferralReward(userId, 'paid');
        } catch (referralError) {
            console.error('Referral reward error:', referralError);
        }

        return res.status(200).json({ received: true });
    } catch (error: any) {
        console.error('Paystack webhook error:', error);
        return res.status(500).json({ error: 'Webhook processing failed.' });
    }
}
