import { grantPremiumFromPayment, isValidPaystackSignature } from '../lib/premium.js';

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
        const amountNaira = Math.round(Number(data?.amount || 0) / 100);
        const planAmount = Number(data?.metadata?.planAmount);

        if (!userId || !reference || !planAmount || amountNaira !== planAmount) {
            return res.status(200).json({ received: true, ignored: true });
        }

        await grantPremiumFromPayment({
            userId,
            reference,
            amount: amountNaira,
            paidAt: data?.paid_at,
            authorization: data?.authorization,
            autoRenew: Boolean(data?.metadata?.autoRenew),
        });

        return res.status(200).json({ received: true });
    } catch (error: any) {
        console.error('Paystack webhook error:', error);
        return res.status(500).json({ error: 'Webhook processing failed.' });
    }
}
