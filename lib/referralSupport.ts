import { adminDb, adminAuth, type AdminCaller } from './firebaseAdmin.js';
import { applyReferralReward, qualifiesForReferral } from './referralGrant.js';
import { writeAdminAudit } from './adminAudit.js';
import {
  onboardingComplete,
  referralCodeOk,
  isSelfReferral,
  lagosDateKey,
  REFERRAL_ONBOARDING_DAILY_CAP,
} from '../src/lib/growth.js';
import { schoolPath, schoolOfProfile } from '../src/lib/campus.js';
function stamp(v: any) {
  return v?.toDate?.().toISOString() || null;
}
function person(d: FirebaseFirestore.DocumentSnapshot) {
  const v = d.data() || {};
  return {
    uid: d.id,
    name: v.name || 'Student',
    email: v.email || '',
    code: v.referralCode || '',
    joined: stamp(d.createTime),
  };
}
async function findUser(term: string) {
  const db = adminDb(),
    users = db.collection('users');
  if (!term || term.includes('/') || term === '.' || term === '..') return null;
  if (referralCodeOk(term.toLowerCase())) {
    const owner = (await db.doc('referral_codes/' + term.toLowerCase()).get()).data()?.userId;
    if (owner) return users.doc(owner).get();
  }
  if (term.includes('@')) {
    try {
      return users.doc((await adminAuth().getUserByEmail(term)).uid).get();
    } catch (e: any) {
      if (e.code !== 'auth/user-not-found') throw e;
    }
    return (await users.where('email', '==', term.toLowerCase()).limit(1).get()).docs[0];
  }
  return users.doc(term).get();
}
async function inspect(d: FirebaseFirestore.DocumentSnapshot) {
  const db = adminDb(),
    u = d.data()!,
    uid = d.id,
    code = u.referredByCode;
  if (!referralCodeOk(code)) return null;
  const owner = (await db.doc('referral_codes/' + code).get()).data()?.userId;
  const [inviter, record, checks, charges, auth] = await Promise.all([
    owner ? db.collection('users').doc(owner).get() : null,
    db.doc('referral_grants/' + uid).get(),
    db.doc('referral_checks/' + uid).get(),
    db
      .collection('payments')
      .where('userId', '==', uid)
      .select('status', 'giftSend', 'sandbox', 'amount', 'provider', 'paidAt')
      .get(),
    adminAuth()
      .getUser(uid)
      .catch((e: any) => {
        if (e.code === 'auth/user-not-found') return null;
        throw e;
      }),
  ]);
  const v = inviter?.data(),
    grant = record.data() || {},
    log = checks.data() || {};
  const paid = charges.docs.find((doc) => qualifiesForReferral(doc.data()));
  const common =
    !auth || auth.disabled
      ? 'Inactive account'
      : !v || v.referralCode !== code || (grant.inviterId && grant.inviterId !== owner)
        ? 'Invite owner unavailable'
        : isSelfReferral(
              { id: uid, email: u.email, phone: u.phone },
              { id: owner, email: v.email, phone: v.phone },
            )
          ? 'Self-referral blocked'
          : '';
  let setup =
    common ||
    (!auth?.emailVerified
      ? 'Awaiting email verification'
      : !onboardingComplete(u)
        ? 'Incomplete profile'
        : '');
  if (!setup && !grant.onboardingGranted) {
    const school = schoolOfProfile(u);
    const dept = String(u.departmentId);
    const campus = school === 'unn' ? null : (await db.doc('schools/' + school).get()).data();
    if (
      dept.includes('/') ||
      dept === '.' ||
      dept === '..' ||
      !(await db.doc(schoolPath(school, 'departments/' + dept)).get()).exists ||
      (school !== 'unn' && (!campus?.published || !campus.levels?.includes(u.level)))
    )
      setup = 'Check department or level';
    else if (
      v?.referralRewardDay === lagosDateKey(new Date()) &&
      v?.referralRewardCount >= REFERRAL_ONBOARDING_DAILY_CAP
    )
      setup = 'Daily limit reached';
  }
  function step(kind: 'onboarding' | 'paid', blocked: string) {
    const granted = !!grant[kind + 'Granted'];
    return {
      state: granted ? 'Granted' : blocked || 'Eligible',
      at: stamp(grant[kind + 'GrantedAt']),
      expiry: stamp(grant[kind + 'ExpiresAt']),
      checked: stamp(log[kind]?.checkedAt),
      last: log[kind]?.reason || '',
    };
  }
  return {
    student: person(d),
    code,
    inviter: inviter?.exists ? person(inviter) : null,
    department: u.department || u.departmentId || '',
    level: u.level || '',
    payment: paid?.id || '',
    onboarding: step('onboarding', setup),
    paid: step('paid', common || (!paid ? 'No qualifying payment' : '')),
  };
}
export async function referralSupport(actor: AdminCaller, body: Record<string, unknown>) {
  const db = adminDb();
  if (body.action === 'retry-referral') {
    const id = String(body.userId || ''),
      kind = body.kind;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id) || (kind !== 'paid' && kind !== 'onboarding'))
      return { message: 'Invalid request' };
    const snap = await db.collection('users').doc(id).get();
    const review = snap.exists ? await inspect(snap) : null;
    if (!review || review[kind].state !== 'Eligible')
      return { message: review?.[kind].state || 'No linked invite' };
    await writeAdminAudit({
      uid: actor.uid,
      email: actor.email,
      action: 'retry-referral',
      target: id,
      after: { kind },
    });
    const result = await applyReferralReward(id, kind, review.payment);
    return {
      message:
        'reason' in result ? 'No new credit · ' + result.reason : 'Credited ' + result.days + ' Pro days',
    };
  }
  const term = String(body.term || '')
    .trim()
    .slice(0, 254);
  const user = term ? await findUser(term) : null;
  if (term && !user?.exists) return { missing: true };
  const code = user?.data()?.referralCode;
  const base = db.collection('users');
  let query = term ? base.where('referredByCode', '==', code || '__never__') : base.orderBy('referredByCode');
  const cursor = String(body.cursor || '');
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(cursor)) {
    const last = await base.doc(cursor).get();
    if (last.exists && last.data()?.referredByCode) query = query.startAfter(last);
  }
  const docs = (await query.limit(11).get()).docs;
  const entries = await Promise.all(docs.slice(0, 10).map(inspect));
  return {
    account: user ? person(user) : null,
    incoming: user ? await inspect(user) : null,
    entries: entries.filter(Boolean),
    next: docs.length > 10 ? docs[9].id : '',
  };
}
