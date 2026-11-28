import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { createProCheckout, getQuotedPlan } from '../lib/premium.js';

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers?.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) {
            return res.status(401).json({ error: 'Please sign in to pay.' });
        }

        const decoded = await verifyActiveIdToken(token);
        const requestedPlanId = req.body?.planId;
        if (requestedPlanId !== undefined && requestedPlanId !== null && typeof requestedPlanId !== 'string') {
            return res.status(400).json({ error: 'Pick a plan.' });
        }
        const { plan } = await getQuotedPlan(typeof requestedPlanId === 'string' ? requestedPlanId : undefined);

        const userSnap = await adminDb().doc(`users/${decoded.uid}`).get();
        const email = decoded.email || userSnap.data()?.email;
        if (!email) {
            return res.status(400).json({ error: 'Your account needs an email address to pay.' });
        }

        const checkout = await createProCheckout({
            userId: decoded.uid,
            email,
            plan,
            autoRenew: Boolean(req.body?.autoRenew),
        });

        return res.status(200).json({
            accessCode: checkout.accessCode,
            reference: checkout.reference,
            amount: checkout.amount,
            planId: checkout.planId,
        });
    } catch (error: any) {
        console.error('Paystack initialize error:', error);
        if (error.code === 'auth/email-not-verified') {
            return res.status(403).json({ error: 'Please verify your email before starting a payment.' });
        }
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message || 'Could not start payment.' });
        }
        return res.status(500).json({ error: 'Could not start payment.' });
    }
}
