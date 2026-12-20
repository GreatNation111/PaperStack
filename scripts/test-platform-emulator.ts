import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { adminDb } from '../lib/firebaseAdmin';
import { platformMetrics } from '../lib/platformMetrics';
import { performAdminAction } from '../lib/adminActions';
import { getPricingConfig, grantPremiumFromPayment } from '../lib/premium';

async function run() {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId: 'demo-platform-' + Date.now() });
  try {
    const db = adminDb();
    const id = 'yabatech-epe';
    const profile = db.doc('users/learner');
    await Promise.all([
      db.doc('schools/' + id).set({ name: 'YABATECH', published: true }),
      db.doc('schools/' + id + '/papers/a').set({ course: 'HHH 222' }),
      db.doc('admins/staff').set({ role: 'admin' }),
      db.doc('users/staff').set({ departmentId: 'industrial_tech' }),
      profile.set({ departmentId: 'industrial_tech' }),
      db
        .doc('payments/test')
        .set({ schoolId: 'unn', amount: 1300, status: 'initialized', userId: 'learner' }),
    ]);
    const actor = {
      uid: 'staff',
      email: 'staff@example.org',
      name: 'Staff',
      email_verified: true,
      adminRole: 'admin' as const,
    };
    await performAdminAction(
      actor,
      { action: 'settings', scope: 'school', school: id, patch: { semester: 1300, freeDailyLimit: 0 } },
      {},
    );
    const pricing = await getPricingConfig(id);
    const plan = pricing.plans.find((p) => p.id === 'semester')!;
    assert.equal(plan.amount, 1300);
    assert.equal(pricing.stacky.freeDailyLimit, 0);
    assert.deepEqual(await getPricingConfig('unn'), await getPricingConfig());
    await profile.update({ departmentId: 'campus:yabatech-epe:engineering' });
    await grantPremiumFromPayment({
      userId: 'learner',
      reference: 'test',
      amount: 1300,
      plan,
      autoRenew: false,
    });
    const result = await platformMetrics({});
    const unn = result.rows!.find((r) => r.id === 'unn')!;
    const yaba = result.rows!.find((r) => r.id === id)!;
    assert.deepEqual(
      [unn.students, unn.gross, yaba.students, yaba.pro, yaba.gross, yaba.papers],
      [0, 1300, 1, 1, 0, 1],
    );
    assert.equal((await platformMetrics({ ledger: true, filter: id })).total, 0);
    assert.equal((await platformMetrics({ ledger: true, filter: 'unn' })).total, 1);
    await performAdminAction(actor, { action: 'settings', scope: 'school', school: id, patch: {} }, {});
    assert.deepEqual(await getPricingConfig(id), await getPricingConfig());
    console.log('Passed Firestore school overrides, account transfer, payment and analytics checks.');
  } finally {
    await deleteApp(app);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
