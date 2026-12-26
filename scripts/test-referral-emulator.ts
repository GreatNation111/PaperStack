import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { adminDb, adminAuth } from '../lib/firebaseAdmin';
import { applyReferralReward, bindSignupInvite, validInvite } from '../lib/referralGrant';
import { referralSupport } from '../lib/referralSupport';
import { lagosDateKey } from '../src/lib/growth';
async function main() {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId: 'demo-ref-' + Date.now() });
  try {
    const db = adminDb(),
      code = 'abcde234',
      admin = {
        uid: 'admin',
        name: 'Staff',
        email: 'staff@example.org',
        email_verified: true,
        adminRole: 'admin' as const,
      };
    // Isolated Firestore with a simulated verified Firebase Auth identity.
    const auth = adminAuth();
    Object.assign(auth, { getUser: async (uid: string) => ({ uid, emailVerified: true }) });
    const owner = db.doc('users/owner'),
      student = db.doc('users/student');
    await owner.set({ name: 'Test', email: 'owner@example.org', referralCode: code });
    await db.doc('referral_codes/' + code).set({ userId: 'owner' });
    await db.doc('schools/yabatech-epe').set({ published: true, levels: ['ND1', 'HND2'] });
    const dept = 'campus:yabatech-epe:art';
    await db.doc('schools/yabatech-epe/departments/' + dept).set({ name: 'Art' });
    await student.set({ name: 'New student', email: 'student@example.org', departmentId: 'General' });
    assert.equal(await validInvite(code), true);
    assert.equal(await validInvite('abcd2345'), false);
    assert.equal(await bindSignupInvite('owner', code), false);
    assert.equal(await bindSignupInvite('student', code), true);
    assert.equal(await bindSignupInvite('student', 'abcd2345'), false);
    const claim = () => applyReferralReward('student', 'onboarding');
    assert.deepEqual(await claim(), { ok: false, reason: 'incomplete' });
    const lookup = async (term: string) => (await referralSupport(admin, { term })) as any;
    assert.equal((await lookup(code)).entries[0].onboarding.state, 'Incomplete profile');
    await student.update({ departmentId: dept, level: 'HND2' });
    const results = await Promise.all([claim(), claim(), claim()]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    const before = (await owner.get()).data()!.premiumExpiresAt.toMillis();
    const retry = () => referralSupport(admin, { action: 'retry-referral', kind: 'paid', userId: 'student' });
    assert.equal(((await retry()) as any).message, 'No qualifying payment');
    const payment = db.doc('payments/payment1');
    await payment.set({
      userId: 'student',
      amount: 500,
      provider: 'paystack',
      status: 'success',
      giftSend: true,
    });
    assert.equal(((await retry()) as any).message, 'No qualifying payment');
    for (const patch of [
      { giftSend: false, sandbox: true },
      { sandbox: false, status: 'refunded' },
      { status: 'success', userId: 'different' },
    ]) {
      await payment.update(patch);
      assert.equal((await applyReferralReward('student', 'paid', payment.id)).ok, false);
    }
    await payment.update({ userId: 'student' });
    await Promise.all([retry(), retry()]);
    const profile = (await owner.get()).data()!;
    assert.equal(profile.referralJoined, 1);
    assert.equal(profile.premiumExpiresAt.toMillis() - before, 7 * 86400000);
    const history = (await lookup('student')).incoming;
    assert.equal(history.paid.state, 'Granted');
    assert.equal(history.onboarding.state, 'Granted');
    assert.equal(Date.parse(history.onboarding.expiry) - Date.parse(history.onboarding.at), 3 * 86400000);
    await owner.update({ referralRewardDay: lagosDateKey(new Date()), referralRewardCount: 12 });
    await db
      .doc('users/second')
      .set({ name: 'Test2', level: 'ND1', departmentId: dept, referredByCode: code });
    assert.deepEqual(await applyReferralReward('second', 'onboarding'), { ok: false, reason: 'limit' });
    assert.equal((await lookup('second')).incoming.onboarding.state, 'Daily limit reached');
    assert.deepEqual((await lookup('owner')).incoming, null);
    console.log(
      'Referral verification, profile completion, 3+7, duplicate calls, admin lookup/retry and cap passed.',
    );
  } finally {
    await deleteApp(app);
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
