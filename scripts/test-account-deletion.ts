/**
 * Integration test: run ONLY with the Firebase CLI's demo-project emulators.
 * Hard fail before initialising an SDK if any required emulator is absent.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { getStorage } from 'firebase-admin/storage';
import { adminDb } from '../lib/firebaseAdmin.js';
import { enqueueAccountDeletion, deleteAccountData, recentDeletionAuth, processDeletionRequests } from '../lib/accountDeletion.js';

const project = 'demo-paperstack-deletion';
for (const key of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_DATABASE_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST']) {
    assert.match(process.env[key] || '', /^(127\.0\.0\.1|localhost):\d+$/, `${key} must be a loopback emulator`);
}
const bucket = project + '.appspot.com';
const databaseURL = 'https://' + project + '-default-rtdb.firebaseio.com';
process.env.FIREBASE_STORAGE_BUCKET = bucket;
process.env.FIREBASE_DATABASE_URL = databaseURL;
const app = initializeApp({ projectId: project, storageBucket: bucket, databaseURL });
const db = adminDb();
const auth = getAuth(app);
const uid = 'deletion-test-user';
const other = 'deletion-test-other';
const stamp = Math.floor(Date.now() / 1000);
assert.equal(recentDeletionAuth(stamp, stamp), true);
assert.equal(recentDeletionAuth(stamp - 301, stamp), false);
assert.equal(recentDeletionAuth(stamp + 60, stamp), false);
assert.equal(recentDeletionAuth(undefined, stamp), false);
console.log('Seeding Auth emulator');
await auth.createUser({ uid, email: 'delete-test@example.test' });
await auth.createUser({ uid: other, email: 'other-test@example.test' });
const season = '2026-2027-1';
const actor = createHash('sha256').update(season + ':' + uid).digest('hex');
const seeds: Record<string, Record<string, unknown>> = {
    ['users/' + uid]: { autoRenew: true, paystackAuthorizationCode: 'test-not-real', fcmTokens: ['fake'] },
    ['users/' + uid + '/stacky_chats/chat']: { body: 'private' },
    ['schools/test-campus/users/' + uid + '/bookmarks/bookmark']: { paper: 'sample' },
    ['schools/test-campus/academic_records/' + uid]: { student: 'private' },
    ['users/' + other]: { name: 'Other' },
    ['schools/test-campus/papers/shared-paper']: { title: 'public educational content' },
    ['academic_records/' + uid]: { semesters: [] },
    ['adult_eligibility/' + uid]: { adult: true },
    ['adult_eligibility/' + other]: { adult: true },
    ['abuse_limits/age-eligibility_' + uid]: { count: 1 },
    ['ai_usage/usage-test']: { uid, used: 3 },
    ['ai_reports/report-test']: { uid, answer: 'private' },
    ['academic_planner_usage/usage-test']: { uid },
    ['pwa_installations/test-user-install']: { userId: uid },
    ['scan_reports/scan-test']: { uid, paperId: 'shared-paper', note: 'private' },
    ['payments/receipt-test']: { userId: uid, email: 'delete-test@example.test', amount: 350, status: 'success', provider: 'revenuecat' },
    ['gifts/gift-test']: { purchaserId: uid, recipientEmail: 'other-test@example.test', status: 'unredeemed' },
    ['referral_grants/other-grant']: { inviterId: uid, inviteeId: other, paidGranted: true },
    ['referral_codes/oldinvite']: { userId: uid },
    ['wrapped_metrics/' + season + '/participants/' + actor]: { campus: 'test-campus' },
    ['wrapped_metrics/' + season + '/days/2026-12-26_1']: { day: '2026-12-26', view: 1 },
    ['wrapped_metrics/' + season + '/daily_participants/2026-12-26_' + actor]: { events: 1 },
    ['wrapped_metrics/' + season + '/sessions/test-session']: { actor, viewed: true },
};
console.log('Seeding Firestore emulator');
for (const [path, value] of Object.entries(seeds)) await db.doc(path).set(value);
console.log('Seeding Storage emulator');
await getStorage(app).bucket(bucket).file(`avatars/${uid}/test.jpg`).save(Buffer.from('test avatar'));
await getStorage(app).bucket(bucket).file(`avatars/${other}/test.jpg`).save(Buffer.from('other avatar'));
console.log('Seeding RTDB emulator');
await getDatabase(app).ref(`presence/${uid}`).set({ connections: { test: { state: 'online', lastChanged: 1 } } });
console.log('Enqueue deletion');
await enqueueAccountDeletion(uid, uid);
assert.equal((await db.doc('deleted_accounts/' + uid).get()).data()?.status, 'pending');
assert.equal((await db.doc('users/' + uid).get()).data()?.autoRenew, false);
assert.equal((await db.doc('users/' + uid).get()).data()?.paystackAuthorizationCode, undefined);
// Missing storage config simulates a failure after the durable marker; retry must still work.
delete process.env.FIREBASE_STORAGE_BUCKET;
delete process.env.VITE_FIREBASE_STORAGE_BUCKET;
await assert.rejects(deleteAccountData(uid, uid), /Avatar storage bucket not configured/);
assert.equal((await db.doc('deleted_accounts/' + uid).get()).data()?.status, 'pending');
process.env.FIREBASE_STORAGE_BUCKET = bucket;
console.log('Retry pending deletion');
assert.equal(await processDeletionRequests(), 1);
console.log('Verify local data and payment evidence');
assert.equal((await db.doc('deleted_accounts/' + uid).get()).data()?.status, 'complete');
await assert.rejects(auth.getUser(uid), /no user record|user-not-found/i);
for (const path of [
    'users/' + uid, 'users/' + uid + '/stacky_chats/chat',
    'schools/test-campus/users/' + uid + '/bookmarks/bookmark',
    'schools/test-campus/academic_records/' + uid, 'academic_records/' + uid, 'adult_eligibility/' + uid,
    'abuse_limits/age-eligibility_' + uid,
    'ai_usage/usage-test','ai_reports/report-test','academic_planner_usage/usage-test',
    'pwa_installations/test-user-install','referral_codes/oldinvite',
    'wrapped_metrics/' + season + '/participants/' + actor,
    'wrapped_metrics/' + season + '/daily_participants/2026-12-26_' + actor,
    'wrapped_metrics/' + season + '/sessions/test-session',
]) assert.equal((await db.doc(path).get()).exists, false, path);
assert.equal((await getStorage(app).bucket(bucket).file(`avatars/${uid}/test.jpg`).exists())[0], false);
assert.equal((await getStorage(app).bucket(bucket).file(`avatars/${other}/test.jpg`).exists())[0], true);
assert.equal((await getDatabase(app).ref(`presence/${uid}`).once('value')).exists(), false);
assert.equal((await db.doc('payments/receipt-test').get()).data()?.email, undefined);
assert.equal((await db.doc('payments/receipt-test').get()).data()?.status, 'success');
assert.equal((await db.doc('gifts/gift-test').get()).data()?.recipientEmail, 'other-test@example.test');
assert.equal((await db.doc('referral_grants/other-grant').get()).data()?.paidGranted, true);
assert.equal((await db.doc('scan_reports/scan-test').get()).data()?.uid, undefined);
assert.equal((await db.doc('scan_reports/scan-test').get()).data()?.paperId, 'shared-paper');
assert.equal((await db.doc('schools/test-campus/papers/shared-paper').get()).exists, true);
assert.equal((await db.doc('users/' + other).get()).exists, true);
assert.equal((await db.doc('adult_eligibility/' + other).get()).exists, true);
assert.equal((await db.doc('wrapped_metrics/' + season + '/days/2026-12-26_1').get()).data()?.view, 1);
assert.equal(await processDeletionRequests(), 0);
await deleteAccountData(uid, uid); // idempotent even after Auth/profile removed
console.log('Verify local data and payment evidence');
assert.equal((await db.doc('deleted_accounts/' + uid).get()).data()?.status, 'complete');
console.log('Account deletion emulator checks passed.');
process.exit(0);
