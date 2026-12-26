import { requireAdultEligibility } from '../lib/adultEligibility.js';
import {paymentSchool,schoolOfProfile} from '../src/lib/campus.js';
import { allowAbuseWindow } from '../lib/abuseLimit.js';
import { assertAppCheck } from '../lib/appCheck.js';
import { applyCors, publicErrorMessage } from '../lib/http.js';
import { adminDb,verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { handleGrowth } from '../lib/growthApi.js';
import { lookupNextExam } from '../lib/nextExamLookup.js';
import { createProCheckout, getQuotedPlan } from '../lib/premium.js';
import { normalizeEmail, parseGiftRecipient } from '../src/lib/growth.js';

function queryFlag(req: any, key: string): boolean {
    const value = req.query?.[key];
    const text = Array.isArray(value) ? value[0] : value;
    return text === '1' || text === 'true';
}

function sendError(res: any, error: any, fallback: string) {
    if (error?.code === 'auth/email-not-verified') {
        return res.status(403).json({ error: 'Please verify your email before starting a payment.' });
    }
    const status = Number(error?.statusCode) || 500;
    return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: publicErrorMessage(error, fallback, status),
    });
}

async function readStudent(req: any, res: any) {
    const authHeader = String(req.headers?.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
        res.status(401).json({ error: 'Please sign in to pay.' });
        return null;
    }
    const decoded = await verifyActiveIdToken(token);
    await requireAdultEligibility(decoded.uid, decoded.email_verified === true);
    return decoded;
}

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (queryFlag(req, 'growth')) {
        return handleGrowth(req, res);
    }

    const wantsNextExam = req.method === 'GET' || queryFlag(req, 'nextExam');
    if (wantsNextExam) {
        if (req.method !== 'GET' && req.method !== 'POST') {
            return res.status(405).json({ error: 'Method not allowed' });
        }
        try {
            await assertAppCheck(req);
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

    const giftSend = req.body?.giftSend === true;
    const gift = !giftSend && (queryFlag(req, 'gift') || req.body?.gift === true);

    try {
        await assertAppCheck(req);
        const decoded = await readStudent(req, res);
        if (!decoded) return;
        const allowed = await allowAbuseWindow('payinit', decoded.uid, 8, 10 * 60 * 1000);
        if (!allowed) {
            return res.status(429).json({ error: 'Too many payment attempts. Wait a few minutes and try again.' });
        }

        const requestedPlanId = req.body?.planId;
        if (gift || giftSend) {
            if (typeof requestedPlanId !== 'string' || !requestedPlanId) {
                return res.status(400).json({ error: 'Pick a plan.' });
            }
        } else if (requestedPlanId !== undefined && requestedPlanId !== null && typeof requestedPlanId !== 'string') {
            return res.status(400).json({ error: 'Pick a plan.' });
        }

        const profile=(await adminDb().doc('users/'+decoded.uid).get()).data();
        const schoolId=paymentSchool(profile);
        const { plan } = await getQuotedPlan(typeof requestedPlanId === 'string' ? requestedPlanId : undefined,schoolOfProfile(profile));
        const email = typeof decoded.email === 'string' ? decoded.email.trim() : '';
        if (!email) {
            return res.status(400).json({ error: 'Your account needs an email address to pay.' });
        }

        let recipientEmail: string | null = null;
        let recipientPhone: string | null = null;
        if (giftSend) {
            const recipient = parseGiftRecipient(req.body?.recipient);
            if ('error' in recipient) return res.status(400).json({ error: recipient.error });
            if ('email' in recipient) {
                if (recipient.email === normalizeEmail(email)) {
                    return res.status(400).json({ error: 'That is your email. Pay for yourself, or send it to someone else.' });
                }
                recipientEmail = recipient.email;
            } else if ('phone' in recipient) {
                recipientPhone = recipient.phone;
            }
        }

        const checkout = await createProCheckout({
            schoolId,
            userId: decoded.uid,
            email,
            plan,
            autoRenew: gift || giftSend ? false : Boolean(req.body?.autoRenew),
            gift,
            giftSend,
            recipientEmail,
            recipientPhone,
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
            giftSend: checkout.giftSend,
        });
    } catch (error: any) {
        console.error(gift ? 'Paystack gift link error:' : 'Paystack initialize error:', error);
        return sendError(res, error, gift ? 'Could not make a pay link.' : 'Could not start payment.');
    }
}
