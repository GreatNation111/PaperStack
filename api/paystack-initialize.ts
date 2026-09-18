import { adminAuth, adminDb } from './_lib/firebaseAdmin';
import { getAllowedPlanAmounts } from './_lib/premium';

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers?.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) {
            return res.status(401).json({ error: 'Sign in required.' });
        }

        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) {
            return res.status(503).json({ error: 'Paystack is not configured yet.' });
        }

        const decoded = await adminAuth().verifyIdToken(token);
        const amount = Number(req.body?.amount);
        const allowedAmounts = await getAllowedPlanAmounts();

        if (!allowedAmounts.includes(amount)) {
            return res.status(400).json({ error: 'Choose a valid premium plan.' });
        }

        const userSnap = await adminDb().doc(`users/${decoded.uid}`).get();
        const email = decoded.email || userSnap.data()?.email;
        if (!email) {
            return res.status(400).json({ error: 'Your account needs an email address to pay.' });
        }

        const initResponse = await fetch('https://api.paystack.co/transaction/initialize', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${secret}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                email,
                amount: Math.round(amount * 100),
                currency: 'NGN',
                metadata: {
                    userId: decoded.uid,
                    planAmount: amount,
                    product: 'paperstack_pro',
                },
            }),
        });

        const payload = await initResponse.json();
        if (!payload?.status || !payload?.data?.access_code) {
            return res.status(400).json({ error: payload?.message || 'Could not start payment.' });
        }

        return res.status(200).json({
            accessCode: payload.data.access_code,
            reference: payload.data.reference,
            authorizationUrl: payload.data.authorization_url,
        });
    } catch (error: any) {
        console.error('Paystack initialize error:', error);
        return res.status(500).json({ error: 'Could not start payment.' });
    }
}
