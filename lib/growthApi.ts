import { requireAdultEligibility, recordAdultEligibility, readAdultEligibility } from './adultEligibility.js';
import { getWrappedConfig, isWrappedAvailableForUser, recordWrappedTelemetry } from './wrappedAnalytics.js';
import { allowAbuseWindow } from './abuseLimit.js';
import { assertAppCheck } from './appCheck.js';
import { publicErrorMessage } from './http.js';
import { adminDb, verifyActiveIdToken } from './firebaseAdmin.js';
import { redeemGift, giftRedeemMessage } from './giftGrant.js';
import { applyReferralReward, ensureReferralCode } from './referralGrant.js';
import { readSocialProof } from './socialProof.js';
import { buildStudyCardPayload } from './studyCardRank.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';
import { requestClientMeta } from './adminAudit.js';
import { bindSignupInvite, validInvite } from './referralGrant.js';
import { giftCodeOk, normalizeNgPhone } from '../src/lib/growth.js';

function actionOf(req: { query?: Record<string, unknown>; body?: { action?: unknown } }): string {
    const query = req.query?.action;
    const fromQuery = Array.isArray(query) ? query[0] : query;
    const raw = typeof fromQuery === 'string' && fromQuery ? fromQuery : req.body?.action;
    return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

async function caller(req: { headers?: { authorization?: string } }) {
    const authorization = String(req.headers?.authorization || '');
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) {
        const error = Object.assign(new Error('Please sign in.'), { statusCode: 401 });
        throw error;
    }
    return verifyActiveIdToken(token);
}

export async function handleGrowth(req: any, res: any) {
    const action = actionOf(req);
    try {
        if (req.method === 'GET' && (action === 'social' || action === '')) {
            const proof = await readSocialProof();
            return res.status(200).json({
                students: proof.visible.students,
                papers: proof.visible.papers,
                questionsAnswered: proof.visible.questionsAnswered,
            });
        }
        if (req.method !== 'POST') {
            return res.status(405).json({ error: 'Method not allowed' });
        }

        await assertAppCheck(req);
        if (action === 'validate-invite') {
            if (!await allowAbuseWindow('invitecheck', requestClientMeta(req).ip || 'unknown', 60, 60000))
                return res.status(429).json({ error: 'Try again shortly.' });
            return res.status(200).json({ valid: await validInvite(req.body?.code) });
        }
        const decoded = await caller(req);
        if (action === 'age-status') {
            res.setHeader('Cache-Control', 'private, no-store');
            return res.status(200).json({ status: await readAdultEligibility(decoded.uid) });
        }
        if (action === 'age-eligibility') {
            res.setHeader('Cache-Control', 'private, no-store');
            if (!decoded.email_verified) return res.status(403).json({ error: 'Verify your email first.' });
            if (!await allowAbuseWindow('age-eligibility', decoded.uid, 8, 60 * 60 * 1000))
                return res.status(429).json({ error: 'Try again later.' });
            const status = await recordAdultEligibility(decoded.uid, req.body);
            return res.status(200).json({ status });
        }
        await requireAdultEligibility(decoded.uid, decoded.email_verified === true);
        if (action === 'wrapped-config') {
            const config = await getWrappedConfig();
            res.setHeader('Cache-Control', 'private, no-store');
            // Old semester clients lack the annual protocol and would otherwise
            // fall back to a local semester recap when the annual API rejects.
            const supported = req.body?.wrappedVersion === 2;
            const available = supported && await isWrappedAvailableForUser(decoded.uid, config);
            return res.status(200).json({ config, available });
        }
        if (action === 'wrapped-event') {
            if (!decoded.email_verified) return res.status(403).json({ error: 'Verify your email first.' });
            if (!await allowAbuseWindow('wrapped', decoded.uid, 120, 60 * 60 * 1000))
                return res.status(429).json({ error: 'Try again shortly.' });
            const result = await recordWrappedTelemetry(decoded.uid, req.body?.event);
            if ('invalid' in result) return res.status(400).json({ error: 'Invalid event.' });
            return res.status(200).json(result);
        }

        if (action === 'redeem' || action === 'claim' || action === 'attach-invite') {
            const allowed = await allowAbuseWindow(
                action === 'redeem' ? 'giftredeem' : 'referralclaim',
                decoded.uid,
                action === 'redeem' ? 8 : 20,
                60 * 60 * 1000,
            );
            if (!allowed) {
                return res.status(429).json({ error: 'Too many attempts. Wait a while and try again.' });
            }
        }
        if (action === 'invite') {
            const invite = await ensureReferralCode(decoded.uid);
            const url = `${getPublicAppUrl()}/signup?ref=${invite.code}`;
            return res.status(200).json({ code: invite.code, url, joined: invite.joined });
        }
        if (action === 'attach-invite') {
            if (!decoded.email_verified) return res.status(403).json({error:'Verify your email first.'});
            return res.status(200).json({linked:await bindSignupInvite(decoded.uid,req.body?.code)});
        }
        if (action === 'claim') {
            if (!decoded.email_verified) return res.status(403).json({error:'Verify your email first.'});
            const result = await applyReferralReward(decoded.uid, 'onboarding');
            return res.status(200).json({
                granted: result.ok,
                reason: 'reason' in result ? result.reason : 'granted',
                days: result.ok ? result.days : 0,
            });
        }
        if (action === 'card') {
            res.setHeader('Cache-Control', 'private, no-store');
            const config = await getWrappedConfig();
            if (req.body?.campaignId !== config.campaignId || !config.campaignId ||
              !await isWrappedAvailableForUser(decoded.uid, config)) {
                return res.status(403).json({ error: 'Wrapped is not available for this account or session.' });
            }
            const allowed = await allowAbuseWindow('studycard', decoded.uid, 24, 60 * 60 * 1000);
            if (!allowed) return res.status(429).json({ error: 'Too many recap requests. Try again shortly.' });
            const payload = await buildStudyCardPayload(decoded.uid, req.body.campaignId);
            return res.status(200).json(payload);
        }
        if (action === 'redeem') {
            const code = String(req.body?.code || '').trim().toLowerCase();
            if (!giftCodeOk(code)) {
                return res.status(400).json({ error: giftRedeemMessage('missing') });
            }
            const phone = normalizeNgPhone(req.body?.phone);
            const result = await redeemGift(code, decoded.uid, phone);
            if (!result.ok) return res.status(400).json({ error: giftRedeemMessage(result.reason), reason: result.reason });
            const giftSnap = await adminDb().doc(`gifts/${code}`).get();
            const gift = giftSnap.data() || {};
            const stamped = gift.paidAt as { toDate?: () => Date } | string | Date | undefined;
            const paidDate = stamped instanceof Date
                ? stamped
                : (stamped && typeof stamped === 'object' && typeof stamped.toDate === 'function' ? stamped.toDate() : null);
            const paidAt = paidDate && !Number.isNaN(paidDate.getTime())
                ? paidDate.toISOString()
                : (typeof stamped === 'string' ? stamped : new Date().toISOString());
            return res.status(200).json({
                success: true,
                expiresAt: result.expiresAt,
                planId: result.plan.id,
                planName: result.plan.name,
                amount: Number(gift.amount) || result.plan.amount,
                reference: String(gift.reference || code),
                paidAt,
                method: 'Gift',
            });
        }
        return res.status(400).json({ error: 'That request is not ready.' });
    } catch (error: any) {
        if (action !== 'age-eligibility') console.error('Growth request error:', error);
        const status = Number(error?.statusCode) || (String(error?.code || '').includes('auth/') ? 401 : 500);
        const fallback = status === 401 ? 'Please sign in.' : 'Something went wrong. Try again.';
        return res.status(status).json({ error: publicErrorMessage(error, fallback, status) });
    }
}
