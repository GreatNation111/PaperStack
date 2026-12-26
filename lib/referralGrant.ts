import { schoolOfProfile, schoolPath } from '../src/lib/campus.js';
import { adminDb } from './firebaseAdmin.js';
import { syncContributorPremium } from './premium.js';
import {
    lagosDateKey,
    makeCode,
    isSelfReferral,
    planReferralReward,
    REFERRAL_ONBOARDING_DAILY_CAP,
    referralCodeOk,
    type RewardKind,
    type RewardPlan,
} from '../src/lib/growth.js';

function asDate(value: unknown): Date | null {
    if (!value || typeof value !== 'object') return null;
    const stamped = value as { toDate?: () => Date };
    if (typeof stamped.toDate !== 'function') return null;
    const date = stamped.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

function text(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export async function ensureReferralCode(userId: string): Promise<{ code: string; joined: number }> {
    const db = adminDb();
    const userRef = db.doc(`users/${userId}`);
    const snap = await userRef.get();
    if (!snap.exists) {
        throw Object.assign(new Error('Sign in again.'), { statusCode: 401 });
    }
    const joined = Math.max(0, Number(snap.data()?.referralJoined) || 0);
    const existing = snap.data()?.referralCode;
    if (referralCodeOk(existing)) return { code: existing, joined };

    for (let attempt = 0; attempt < 6; attempt += 1) {
        const code = makeCode(8);
        const codeRef = db.doc(`referral_codes/${code}`);
        const created = await db.runTransaction(async (tx) => {
            const userSnap = await tx.get(userRef);
            const current = userSnap.data()?.referralCode;
            if (referralCodeOk(current)) return current as string;
            const taken = await tx.get(codeRef);
            if (taken.exists) return null;
            tx.set(codeRef, { userId, createdAt: new Date() });
            tx.set(userRef, { referralCode: code }, { merge: true });
            return code;
        });
        if (created) return { code: created, joined };
    }
    throw Object.assign(new Error('Could not make your invite link. Try again.'), { statusCode: 500 });
}

export function qualifiesForReferral(p: FirebaseFirestore.DocumentData | undefined) {
    return (
        p?.status === 'success' &&
        !p.giftSend &&
        !p.sandbox &&
        Number(p.amount) > 0 &&
        ['revenuecat', 'paystack'].includes(p.provider || 'paystack')
    );
}
export async function applyReferralReward(
    inviteeId: string,
    kind: RewardKind,
    reference?: string,
): Promise<RewardPlan> {
    const db = adminDb();
    const now = new Date();
    const result = await db.runTransaction(async (tx) => {
        const inviteeRef = db.doc(`users/${inviteeId}`);
        if ((await tx.get(db.doc(`deleted_accounts/${inviteeId}`))).exists) return { ok: false as const, reason: 'missing' as const };
        const inviteeSnap = await tx.get(inviteeRef);
        if (!inviteeSnap.exists) return { ok: false as const, reason: 'missing' as const };
        const invitee = inviteeSnap.data() || {};
        const code = invitee.referredByCode;
        if (!referralCodeOk(code)) return { ok: false as const, reason: 'missing' as const };

        const logRef = db.collection('referral_checks').doc(inviteeId);
        const blocked = (reason: 'missing' | 'incomplete' | 'limit' | 'self') => {
            tx.set(logRef, { [kind]: { reason, checkedAt: now } }, { merge: true });
            return { ok: false as const, reason };
        };
        if (kind === 'paid') {
            if (!reference || reference.includes('/')) return blocked('missing');
            const payment = (await tx.get(db.collection('payments').doc(reference))).data();
            if (payment?.userId !== inviteeId || !qualifiesForReferral(payment)) return blocked('missing');
        }
        const codeSnap = await tx.get(db.doc(`referral_codes/${code}`));
        const inviterId = codeSnap.data()?.userId;
        if (typeof inviterId !== 'string' || !inviterId) return blocked('missing');

        const inviterRef = db.doc(`users/${inviterId}`);
        if ((await tx.get(db.doc(`deleted_accounts/${inviterId}`))).exists) return blocked('missing');
        const inviterSnap = await tx.get(inviterRef);
        if (!inviterSnap.exists || inviterSnap.data()?.referralCode !== code) return blocked('missing');
        const inviter = inviterSnap.data() || {};

        const grantRef = db.doc(`referral_grants/${inviteeId}`);
        const grantSnap = await tx.get(grantRef);
        const grantData = grantSnap.data();
        const plan = planReferralReward({
            invitee: {
                id: inviteeId,
                email: text(invitee.email),
                phone: text(invitee.phone),
                referredByCode: code,
                name: text(invitee.name),
                departmentId: text(invitee.departmentId),
                level: text(invitee.level),
                profileIncomplete: invitee.profileIncomplete === true,
            },
            inviter: {
                id: inviterId,
                email: text(inviter.email),
                phone: text(inviter.phone),
                premiumExpiresAt: asDate(inviter.premiumExpiresAt),
            },
            grant: grantSnap.exists
                ? {
                      onboardingGranted: grantData?.onboardingGranted === true,
                      paidGranted: grantData?.paidGranted === true,
                  }
                : null,
            kind,
            now,
        });
        if ('reason' in plan) return plan.reason === 'already' ? plan : blocked(plan.reason);
        if (grantData && grantData.inviterId !== inviterId) return blocked('missing');
        if (kind === 'onboarding') {
            const dept = String(invitee.departmentId || '').trim();
            if (!dept || dept.includes('/') || dept === '.' || dept === '..') return blocked('incomplete');
            const school = schoolOfProfile(invitee);
            const department = await tx.get(db.doc(schoolPath(school, 'departments/' + dept)));
            if (!department.exists) return blocked('incomplete');
            if (school !== 'unn') {
                const campus = (await tx.get(db.doc('schools/' + school))).data();
                if (!campus?.published || !campus.levels?.includes(invitee.level))
                    return blocked('incomplete');
            }
        }

        let rewardCount = Math.max(0, Number(inviter.referralRewardCount) || 0);
        const rewardDay = lagosDateKey(now);
        if (inviter.referralRewardDay !== rewardDay) rewardCount = 0;
        if (kind === 'onboarding' && rewardCount >= REFERRAL_ONBOARDING_DAILY_CAP) {
            return blocked('limit');
        }

        tx.set(logRef, { [kind]: { reason: 'granted', checkedAt: now } }, { merge: true });
        tx.set(
            grantRef,
            {
                [kind + 'GrantedAt']: now,
                [kind + 'ExpiresAt']: plan.expiresAt,
                [kind + 'Days']: plan.days,
                inviteeId,
                inviterId,
                code,
                onboardingGranted: plan.grant.onboardingGranted,
                paidGranted: plan.grant.paidGranted,
                createdAt: grantData?.createdAt || now,
                updatedAt: now,
            },
            { merge: true },
        );

        const userUpdate: Record<string, unknown> = {
            isPremium: true,
            premiumExpiresAt: plan.expiresAt,
            premiumUpdatedAt: now,
        };
        if (!text(inviter.premiumPlanName)) userUpdate.premiumPlanName = 'Pro';
        if (!asDate(inviter.premiumStartedAt)) userUpdate.premiumStartedAt = now;
        if (plan.joinedDelta > 0) {
            userUpdate.referralJoined = Math.max(0, Number(inviter.referralJoined) || 0) + plan.joinedDelta;
        }
        if (kind === 'onboarding') {
            userUpdate.referralRewardDay = rewardDay;
            userUpdate.referralRewardCount = rewardCount + 1;
        }
        tx.set(inviterRef, userUpdate, { merge: true });
        return plan;
    });

    if (result.ok) await syncContributorPremium(result.inviterId, true);
    return result;
}

export async function validInvite(code: unknown) {
    if (!referralCodeOk(code)) return false;
    const db = adminDb();
    const owner = (await db.doc('referral_codes/' + code).get()).data()?.userId;
    if (!owner) return false;
    const profile = await db.collection('users').doc(owner).get();
    return profile.exists && profile.data()?.referralCode === code;
}

// Only fill a missing link during first setup. Never replace an existing attribution.
export async function bindSignupInvite(uid: string, code: unknown) {
    if (!referralCodeOk(code)) return false;
    const db = adminDb();
    return db.runTransaction(async (tx) => {
        const user = db.collection('users').doc(uid);
        const snap = await tx.get(user);
        const data = snap.data();
        if (!data) return false;
        if (data.referredByCode) return data.referredByCode === code;
        if (
            !snap.createTime ||
            Date.now() - snap.createTime.toMillis() > 86400000 ||
            (data.departmentId && data.departmentId !== 'General')
        )
            return false;
        const invite = await tx.get(db.doc('referral_codes/' + code));
        const owner = invite.data()?.userId;
        if (
            !owner ||
            owner === uid ||
            !invite.createTime ||
            invite.createTime.toMillis() > snap.createTime.toMillis()
        )
            return false;
        const inviter = (await tx.get(db.collection('users').doc(owner))).data();
        if (
            !inviter ||
            inviter.referralCode !== code ||
            isSelfReferral(
                { id: uid, email: data.email, phone: data.phone },
                { id: owner, email: inviter.email, phone: inviter.phone },
            )
        )
            return false;
        if ((await tx.get(db.doc('referral_grants/' + uid))).exists) return false;
        tx.update(user, { referredByCode: code });
        return true;
    });
}
