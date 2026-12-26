import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { adminDb, adminAuth } from '../lib/firebaseAdmin';
import { handleGrowth } from '../lib/growthApi';
import { readAdultEligibility } from '../lib/adultEligibility';

// No production requests. Both the token issuer and datastore must be local.
for (const key of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) {
  assert.match(process.env[key] || '', /^(127\.0\.0\.1|localhost):\d+$/);
}
process.env.APP_CHECK_ENFORCE = '0'; // Emulator-only; production keeps its configured enforcement.
initializeApp({ projectId: 'paperstack-rules' });
const db = adminDb();
const auth = adminAuth();
const uidA = 'age-auth-emulator-a';
const uidB = 'age-auth-emulator-b';
const uidDenied = 'age-auth-emulator-denied';
const uidUnverified = 'age-auth-emulator-unverified';
const users = [uidA, uidB, uidDenied, uidUnverified];
const password = 'Local-emulator-only-123!';
const payload = { action: 'age-eligibility', adultConfirmed: true, policyVersion: 1 };
async function create(uid: string, emailVerified = true) {
  const email = uid + '@example.test';
  await auth.createUser({ uid, email, emailVerified, password });
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert(response.ok, 'Local auth emulator sign-in failed');
  return (await response.json()).idToken as string;
}
async function call(token: string | undefined, body: unknown) {
  let status = 0;
  let data: any;
  const res = { status(n: number) { status = n; return this; }, json(value: unknown) { data = value; return this; }, setHeader() {} };
  await handleGrowth({ method: 'POST', headers: { authorization: token ? 'Bearer ' + token : '' }, body }, res);
  return { status, data };
}
try {
  const [a, b, denied, unverified] = await Promise.all([create(uidA), create(uidB), create(uidDenied), create(uidUnverified, false)]);
  await db.doc('adult_eligibility/' + uidDenied).set({ status: 'not-eligible', policyVersion: 1, method: 'self-reported-age', recordedAt: new Date() });
  await db.doc('users/' + uidUnverified).set({ requiresEmailVerification: true });
  assert.equal((await call(undefined, payload)).status, 401);
  assert.notEqual((await call(unverified, payload)).status, 200);
  assert.equal(await readAdultEligibility(uidUnverified), 'unconfirmed');
  assert.equal((await call(a, { action: 'age-eligibility', confirmed: true, birthDate: '2014-01-01', policyVersion: 1 })).status, 409);
  assert.equal(await readAdultEligibility(uidA), 'unconfirmed');
  // Body UID cannot redirect the attestation to another account.
  assert.deepEqual(await call(a, { ...payload, uid: uidB }), { status: 200, data: { status: 'adult' } });
  assert.equal(await readAdultEligibility(uidA), 'adult');
  assert.deepEqual(await call(b, { action: 'age-status', uid: uidA }), { status: 200, data: { status: 'unconfirmed' } });
  assert.deepEqual(await call(denied, payload), { status: 200, data: { status: 'not-eligible' } });
  assert.equal(await readAdultEligibility(uidDenied), 'not-eligible');
  assert.equal((await call(a, { ...payload, adultConfirmed: false })).status, 400);
  console.log('Auth emulator: verified-token, no-token, unverified, legacy payload, UID isolation and sticky denial passed.');
} finally {
  await Promise.all(users.flatMap(uid => [
    db.doc('adult_eligibility/' + uid).delete(), db.doc('users/' + uid).delete(),
    db.doc('abuse_limits/age-eligibility_' + uid).delete(),
    auth.deleteUser(uid).catch(() => undefined),
  ]));
  await db.terminate();
}
