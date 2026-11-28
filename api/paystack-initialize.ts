import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { lookupNextExam } from '../lib/nextExamLookup.js';
import { createProCheckout, getQuotedPlan } from '../lib/premium.js';

function queryFlag(req: any, key: string): boolean {
    const value = req.query?.[key];
    const text = Array.isArray(value) ? value[0] : value;
    return text === '1' || text === 'true';
}

function sendError(res: any, error: any, fallback: string) {
    if (error?.code === 'auth/email-not-verified') {
        return res.status(403).json({ error: 'Please verify your email before starting a payment.' });
    }
    if (error?.statusCode) {
        return res.status(error.statusCode).json({ error: error.message || fallback });
    }
    return res.status(500).json({ error: fallback });
}

async function readStudent(req: any, res: any) {
    const authHeader = String(req.headers?.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
        res.status(401).json({ error: 'Please sign in to pay.' });
        return null;
    }
    return verifyActiveIdToken(token);
}

export default async function handler(req: any, res: any) {
    const wantsNextExam = req.method === 'GET' || queryFlag(req, 'nextExam');
    if (wantsNextExam) {
        if (req.method !== 'GET' && req.method !== 'POST') {
            return res.status(405).json({ error: 'Method not allowed' });
        }
        try {
            const decoded = await readStudent(req, res);
            if (!decoded) return;
            const next = await lookupNextExam(decoded.uid);
            return res.status(200).json({
                courseCode: next?.courseCode ?? null,
                daysAway: next?.daysAway ?? null,
            });
        } catch (error: any) {
            console.error('Next exam lookup error:', error);
            return sendError(res, error, 'Could not check your timetable.');
        }
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const gift = queryFlag(req, 'gift') || req.body?.gift === true;

    try {
        const decoded = await readStudent(req, res);
        if (!decoded) return;

        const requestedPlanId = req.body?.planId;
        if (gift) {
            if (typeof requestedPlanId !== 'string' || !requestedPlanId) {
                return res.status(400).json({ error: 'Pick a plan.' });
            }
        } else if (requestedPlanId !== undefined && requestedPlanId !== null && typeof requestedPlanId !== 'string') {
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
            autoRenew: gift ? false : Boolean(req.body?.autoRenew),
            gift,
        });

        if (gift) {
            if (!checkout.authorizationUrl || !checkout.reference) {
                return res.status(400).json({ error: 'Could not make a pay link.' });
            }
            return res.status(200).json({
                url: checkout.authorizationUrl,
                reference: checkout.reference,
                amount: checkout.amount,
                planId: checkout.planId,
                planName: checkout.planName,
            });
        }

        return res.status(200).json({
            accessCode: checkout.accessCode,
            reference: checkout.reference,
            amount: checkout.amount,
            planId: checkout.planId,
        });
    } catch (error: any) {
        console.error(gift ? 'Paystack gift link error:' : 'Paystack initialize error:', error);
        return sendError(res, error, gift ? 'Could not make a pay link.' : 'Could not start payment.');
    }
}
