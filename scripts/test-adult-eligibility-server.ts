import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { adminDb } from '../lib/firebaseAdmin';
import { recordAdultEligibility, readAdultEligibility, requireAdultEligibility } from '../lib/adultEligibility';

// Never run an age gate fixture against production data.
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):\d+$/);
initializeApp({ projectId: 'paperstack-rules' });
const db = adminDb();
const adult = 'age-test-only-adult';
const denied = 'age-test-only-denied';
const unknown = 'age-test-only-unknown';
const deleted = 'age-test-only-deleted';
const admin = 'age-test-only-admin';
const payload = (birthDate: string) => ({ birthDate, confirmed: true, policyVersion: 1 });
const refs = [adult, denied, unknown, deleted, admin].map(uid => db.doc('adult_eligibility/' + uid));
try {
  assert.equal(await readAdultEligibility(unknown), 'unconfirmed');
  await assert.rejects(requireAdultEligibility(unknown), { code: 'age/required' });
  await assert.rejects(recordAdultEligibility(unknown, payload('2000-02-30')), { statusCode: 400 });
  await assert.rejects(recordAdultEligibility(unknown, { ...payload('2000-01-01'), confirmed: false }), { statusCode: 400 });
  assert.equal((await db.doc('adult_eligibility/' + unknown).get()).exists, false);

  assert.equal(await recordAdultEligibility(adult, payload('2000-01-01')), 'adult');
  assert.equal(await readAdultEligibility(adult), 'adult');
  await requireAdultEligibility(adult);
  const stored = (await db.doc('adult_eligibility/' + adult).get()).data()!;
  assert.deepEqual(Object.keys(stored).sort(), ['method','policyVersion','recordedAt','status']);
  assert.equal(stored.method, 'self-reported-age');
  assert(!JSON.stringify(stored).includes('2000-01-01'));

  const recent = new Date(); recent.setUTCFullYear(recent.getUTCFullYear() - 5);
  assert.equal(await recordAdultEligibility(denied, payload(recent.toISOString().slice(0,10))), 'not-eligible');
  assert.equal(await recordAdultEligibility(denied, payload('2000-01-01')), 'not-eligible');
  await assert.rejects(requireAdultEligibility(denied), { code: 'age/required' });

  await db.doc('deleted_accounts/' + deleted).set({ deletedAt: new Date() });
  await assert.rejects(recordAdultEligibility(deleted, payload('2000-01-01')), { statusCode: 401 });
  assert.equal((await db.doc('adult_eligibility/' + deleted).get()).exists, false);

  await db.doc('admins/' + admin).set({ role: 'admin' });
  await requireAdultEligibility(admin, true); // admin workspace remains reachable
  await assert.rejects(requireAdultEligibility(admin), { code: 'age/required' }); // AI requires adult affirmation
  console.log('Server eligibility transaction, protected record, denial and admin checks passed.');
} finally {
  await Promise.all([...refs, db.doc('deleted_accounts/' + deleted), db.doc('admins/' + admin)].map(ref => ref.delete()));
  await db.terminate();
}
