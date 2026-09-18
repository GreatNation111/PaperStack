import { adminAuth } from '../lib/firebaseAdmin.js';
import { grantPremiumFromPayment, verifyPaystackReference } from '../lib/premium.js';

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers?.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) {
            return res.status(401).json({ error: 'Please sign in to finish payment.' });
        }

        const decoded = await adminAuth().verifyIdToken(token);
        const reference = String(req.body?.reference || '').trim();
        if (!reference) {
            return res.status(400).json({ error: 'Missing payment reference.' });
        }

        const payload = await verifyPaystackReference(reference);
        const data = payload?.data;
        if (!payload?.status || data?.status !== 'success') {
            return res.status(400).json({ error: payload?.message || 'Payment could not be confirmed yet.' });
        }

        const userId = data?.metadata?.userId;
        const amountNaira = Math.round(Number(data?.amount || 0) / 100);
        const planAmount = Number(data?.metadata?.planAmount);

        if (!userId || userId !== decoded.uid) {
            return res.status(403).json({ error: 'This payment does not belong to your account.' });
        }

        if (!planAmount || amountNaira !== planAmount) {
            return res.status(400).json({ error: 'Paid amount does not match PaperStack Pro.' });
        }

        const result = await grantPremiumFromPayment({
            userId,
            reference,
            amount: amountNaira,
            paidAt: data?.paid_at,
            authorization: data?.authorization,
            autoRenew: Boolean(data?.metadata?.autoRenew),
        });

        return res.status(200).json({
            success: true,
            alreadyProcessed: result.alreadyProcessed,
            expiresAt: result.expiresAt,
        });
    } catch (error: any) {
        console.error('Paystack verify error:', error);
        return res.status(500).json({ error: 'Could not confirm payment.' });
    }
}
