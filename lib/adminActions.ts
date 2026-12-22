import {referralSupport} from './referralSupport.js';
import {platformMetrics} from './platformMetrics.js'
import {validatePolicy} from '../src/lib/schoolPolicy.js';
import {schoolPath,validSchool} from '../src/lib/campus.js';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, type AdminCaller } from './firebaseAdmin.js';
import { writeAdminAudit, type AuditAction } from './adminAudit.js';
import { getPricingConfig, syncContributorPremium } from './premium.js';
import {
    planById,
    pricingDocumentFromConfig,
    resolvePricingConfig,
    validatePricingDraft,
} from '../src/lib/pricingPlans.js';
import { makeCode, GIFT_CODE_LENGTH, giftCodeOk } from '../src/lib/growth.js';

function httpError(status: number, message: string) {
    const error = new Error(message) as Error & { status: number };
    error.status = status;
    return error;
}

function text(value: unknown, max = 200): string {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function asDate(value: unknown): Date | null {
    if (!value || typeof value !== 'object') return null;
    const stamped = value as { toDate?: () => Date };
    if (typeof stamped.toDate !== 'function') return null;
    const date = stamped.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

function iso(value: unknown): string | null {
    const date = asDate(value);
    if (date) return date.toISOString();
    if (typeof value === 'string' && value) return value.slice(0, 40);
    return null;
}

async function audit(actor: AdminCaller, action: AuditAction, target: string, before: unknown, after: unknown, req: { headers?: Record<string, unknown> }, schoolId?:string) {
    await writeAdminAudit({ uid: actor.uid, email: actor.email, action, target, before, after, req, schoolId });
}

async function grantOrExtend(actor: AdminCaller, userId: string, extend: boolean, req: { headers?: Record<string, unknown> }) {
    if (!userId || userId.includes('/') || userId.length > 128) throw httpError(400, 'A valid user ID is required.');
    const pricing = await getPricingConfig();
    const plan = planById(pricing, 'semester') || pricing.plans[0];
    if (!plan) throw httpError(500, 'Pro plans are not available.');
    const ref = adminDb().doc(`users/${userId}`);
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'That student was not found.');
    const data = snap.data() || {};
    const current = asDate(data.premiumExpiresAt);
    const base = extend && current && current.getTime() > Date.now() ? current : new Date();
    const next = new Date(base.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
    const before = {
        isPremium: data.isPremium === true,
        plan: text(data.premiumPlanId, 40),
        expires: iso(data.premiumExpiresAt) || '',
    };
    const patch: Record<string, unknown> = {
        isPremium: true,
        premiumExpiresAt: next,
        premiumPlanId: plan.id,
        premiumPlanName: plan.name,
        premiumSource: 'admin',
        autoRenew: false,
        premiumUpdatedAt: new Date(),
    };
    if (!asDate(data.premiumStartedAt)) patch.premiumStartedAt = new Date();
    await ref.set(patch, { merge: true });
    await syncContributorPremium(userId, true);
    await audit(actor, extend ? 'extend-pro' : 'grant-pro', userId, before, {
        isPremium: true,
        plan: plan.id,
        expires: next.toISOString(),
    }, req);
    return { expiresAt: next.toISOString(), planName: plan.name };
}

async function revokePro(actor: AdminCaller, userId: string, req: { headers?: Record<string, unknown> }) {
    if (!userId || userId.includes('/') || userId.length > 128) throw httpError(400, 'A valid user ID is required.');
    const ref = adminDb().doc(`users/${userId}`);
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'That student was not found.');
    const data = snap.data() || {};
    await ref.update({
        isPremium: false,
        autoRenew: false,
        premiumExpiresAt: FieldValue.delete(),
        premiumUpdatedAt: new Date(),
    });
    await syncContributorPremium(userId, false);
    await audit(actor, 'revoke-pro', userId, {
        isPremium: data.isPremium === true,
        plan: text(data.premiumPlanId, 40),
        expires: iso(data.premiumExpiresAt) || '',
    }, { isPremium: false }, req);
    return { ok: true };
}

async function saveSettings(actor: AdminCaller, body: Record<string, unknown>, req: { headers?: Record<string, unknown> }) {
    const scope = text(body.scope, 20);
    const database = adminDb();
    if (scope === 'school') {
        const id=body.school;
        if(!validSchool(id) || (id!=='unn' && !(await database.doc('schools/'+id).get()).exists)) throw httpError(400,'Select an existing school.');
        const ref=database.doc('config/school_'+id);
        const before=(await ref.get()).data() || {};
        const pricing=await getPricingConfig();
        let patch;
        try { patch=validatePolicy(body.patch,pricing) } catch(error) { throw httpError(400,(error as Error).message) }
        await ref.set(patch);
        await audit(actor,'settings',ref.path,before,patch,req,id);
        return {ok:true};
    }
    if (scope === 'global') {
        const ref = database.doc('config/global');
        const existing = (await ref.get()).data() || {};
        const next: Record<string, unknown> = {};
        if ('maintenanceMode' in (body.patch as object || {}) || typeof body.maintenanceMode === 'boolean') {
            const source = body.patch && typeof body.patch === 'object' ? body.patch as Record<string, unknown> : body;
            if (typeof source.maintenanceMode === 'boolean') next.maintenanceMode = source.maintenanceMode;
            if (typeof source.platformName === 'string') next.platformName = text(source.platformName, 80);
            if (typeof source.currentSession === 'string') next.currentSession = text(source.currentSession, 40);
            if (source.currentSemester === '1st' || source.currentSemester === '2nd') next.currentSemester = source.currentSemester;
        }
        const patch = body.patch && typeof body.patch === 'object' ? body.patch as Record<string, unknown> : body;
        if (typeof patch.maintenanceMode === 'boolean') next.maintenanceMode = patch.maintenanceMode;
        if (typeof patch.platformName === 'string') next.platformName = text(patch.platformName, 80);
        if (typeof patch.currentSession === 'string') next.currentSession = text(patch.currentSession, 40);
        if (patch.currentSemester === '1st' || patch.currentSemester === '2nd') next.currentSemester = patch.currentSemester;
        if (!Object.keys(next).length) throw httpError(400, 'Nothing to save.');
        const before = {
            maintenanceMode: existing.maintenanceMode === true,
            platformName: text(existing.platformName, 80),
            currentSession: text(existing.currentSession, 40),
            currentSemester: text(existing.currentSemester, 8),
        };
        await ref.set(next, { merge: true });
        await audit(actor, 'settings', 'config/global', before, next, req);
        return { ok: true };
    }
    if (scope === 'pricing') {
        const ref = database.doc('config/pricing');
        const existing = (await ref.get()).data() || {};
        const resolved = resolvePricingConfig(body.pricing && typeof body.pricing === 'object'
            ? body.pricing as Record<string, unknown>
            : null);
        const problem = validatePricingDraft(resolved);
        if (problem) throw httpError(400, problem);
        const document = pricingDocumentFromConfig(resolved);
        const before = {
            examWeek: planById(resolvePricingConfig(existing), 'exam_week')?.amount ?? '',
            semester: planById(resolvePricingConfig(existing), 'semester')?.amount ?? '',
            fullSession: planById(resolvePricingConfig(existing), 'full_session')?.amount ?? '',
        };
        await ref.set(document, { merge: true });
        await audit(actor, 'settings', 'config/pricing', before, {
            examWeek: planById(resolved, 'exam_week')?.amount ?? '',
            semester: planById(resolved, 'semester')?.amount ?? '',
            fullSession: planById(resolved, 'full_session')?.amount ?? '',
        }, req);
        return { ok: true };
    }
    throw httpError(400, 'Unknown settings.');
}

async function setResolved(actor: AdminCaller, collection: 'scan_reports' | 'ai_reports', id: string, resolved: boolean, action: AuditAction, req: { headers?: Record<string, unknown> }, resolution = '', school = 'unn') {
    if (!id || id.includes('/') || id.length > 200) throw httpError(400, 'That report was not found.');
    const ref = adminDb().doc(schoolPath(school,`${collection}/${id}`));
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'That report was not found.');
    const data = snap.data() || {};
    const outcome = resolution === 'dismissed' || resolution === 'fixed' ? resolution : '';
    await ref.set({
        resolved,
        resolvedAt: FieldValue.serverTimestamp(),
        ...(outcome ? { resolution: outcome } : {}),
    }, { merge: true });
    await audit(actor, action, id, {
        resolved: data.resolved === true,
        reason: text(data.reason, 40),
    }, { resolved }, req,school);
    return { ok: true };
}

async function recordPaper(actor: AdminCaller, body: Record<string, unknown>, req: { headers?: Record<string, unknown> }) {
    const paperId = text(body.target || body.paperId, 200);
    if (!paperId || paperId.includes('/')) throw httpError(400, 'A paper ID is required.');
    const before = body.before && typeof body.before === 'object' ? body.before : null;
    let after = body.after && typeof body.after === 'object' ? body.after : null;
    const snap = await adminDb().doc(schoolPath(String(body.school || "unn"),`papers/${paperId}`)).get();
    if (snap.exists) {
        const data = snap.data() || {};
        after = {
            title: text(data.title, 120),
            status: text(data.status, 40),
            courseId: text(data.courseId, 80),
            year: text(data.year, 20),
        };
    } else if (body.deleted === true) {
        after = { deleted: true };
    }
    await audit(actor, 'edit-paper', paperId, before, after, req, String(body.school || 'unn'));
    return { ok: true };
}

async function createGift(actor: AdminCaller, body: Record<string, unknown>, req: { headers?: Record<string, unknown> }) {
    const pricing = await getPricingConfig();
    const plan = planById(pricing, text(body.planId, 40)) || planById(pricing, 'semester');
    if (!plan) throw httpError(400, 'Pick a Pro plan.');
    const code = makeCode(GIFT_CODE_LENGTH);
    const recipientEmail = text(body.recipientEmail, 120).toLowerCase();
    await adminDb().doc(`gifts/${code}`).set({
        code,
        purchaserId: actor.uid,
        recipientEmail: recipientEmail || null,
        recipientPhone: null,
        plan,
        planId: plan.id,
        planName: plan.name,
        amount: 0,
        status: 'unredeemed',
        source: 'admin',
        createdAt: FieldValue.serverTimestamp(),
    });
    await audit(actor, 'create-gift', code, null, {
        plan: plan.id,
        recipient: recipientEmail || 'anyone',
    }, req);
    return { code, planName: plan.name };
}

async function voidGift(actor: AdminCaller, body: Record<string, unknown>, req: { headers?: Record<string, unknown> }) {
    const code = text(body.code, 20);
    if (!giftCodeOk(code)) throw httpError(400, 'That gift code is not valid.');
    const ref = adminDb().doc(`gifts/${code}`);
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'That gift code was not found.');
    const data = snap.data() || {};
    if (data.status === 'redeemed') throw httpError(400, 'That gift was already used.');
    await ref.set({ status: 'void', voidedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(actor, 'void-gift', code, { status: text(data.status, 20) }, { status: 'void' }, req);
    return { ok: true };
}

export async function performAdminAction(actor: AdminCaller, body: Record<string, unknown>, req: { headers?: Record<string, unknown> }) {
    const action = text(body.action, 40);
    if(action==='platform-metrics')return platformMetrics(body);
    if(action==='referrals'||action==='retry-referral')return referralSupport(actor,body);
    const userId = text(body.userId, 128);
    if (action === 'grant-pro') return grantOrExtend(actor, userId, false, req);
    if (action === 'extend-pro') return grantOrExtend(actor, userId, true, req);
    if (action === 'revoke-pro') return revokePro(actor, userId, req);
    if (action === 'settings') return saveSettings(actor, body, req);
    if (action === 'approve-scan') {
        const resolution = text(body.resolution, 20);
        return setResolved(actor, 'scan_reports', text(body.target || body.id, 200), body.resolved !== false, 'approve-scan', req, resolution, String(body.school || 'unn'));
    }
    if (action === 'resolve-report') return setResolved(actor, 'ai_reports', text(body.target || body.id, 200), body.resolved !== false, 'resolve-report', req, '', String(body.school || 'unn'));
    if (action === 'edit-paper') return recordPaper(actor, body, req);
    if (action === 'create-gift') return createGift(actor, body, req);
    if (action === 'void-gift') return voidGift(actor, body, req);
    throw httpError(400, 'Unknown action.');
}
