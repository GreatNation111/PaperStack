import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { getQuotedPlan } from '../lib/premium.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';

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

        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) {
            return res.status(503).json({ error: 'Payments are not ready yet. Please try again shortly.' });
        }

        const decoded = await verifyActiveIdToken(token);
        const requestedPlanId = req.body?.planId;
        if (requestedPlanId !== undefined && requestedPlanId !== null && typeof requestedPlanId !== 'string') {
            return res.status(400).json({ error: 'Pick a plan.' });
        }
        const { plan } = await getQuotedPlan(typeof requestedPlanId === 'string' ? requestedPlanId : undefined);
        const amount = plan.amount;
        const autoRenew = Boolean(req.body?.autoRenew);

        const userSnap = await adminDb().doc(`users/${decoded.uid}`).get();
        const email = decoded.email || userSnap.data()?.email;
        if (!email) {
            return res.status(400).json({ error: 'Your account needs an email address to pay.' });
        }

        const appUrl = getPublicAppUrl();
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
                callback_url: `${appUrl}/payment/callback`,
                metadata: {
                    userId: decoded.uid,
                    planId: plan.id,
                    planAmount: amount,
                    product: 'paperstack_pro',
                    autoRenew,
                },
            }),
        });

        const payload = await initResponse.json();
        if (!payload?.status || !payload?.data?.access_code) {
            return res.status(400).json({ error: payload?.message || 'Could not start payment.' });
        }

        const reference = String(payload.data.reference || '').trim();
        if (reference) {
            await adminDb()
                .doc(`payments/${reference}`)
                .set(
                    {
                        reference,
                        userId: decoded.uid,
                        email,
                        amount,
                        currency: 'NGN',
                        product: 'paperstack_pro',
                        planId: plan.id,
                        planName: plan.name,
                        autoRenew,
                        status: 'initialized',
                        initializedAt: new Date(),
                        updatedAt: new Date(),
                    },
                    { merge: true }
                );
        }

        return res.status(200).json({
            accessCode: payload.data.access_code,
            reference: payload.data.reference,
            amount,
            planId: plan.id,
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
