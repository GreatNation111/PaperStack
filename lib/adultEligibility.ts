import { FieldValue } from 'firebase-admin/firestore';
import { AGE_POLICY_VERSION, adultConfirmationValid, eligibilityStatus, type EligibilityStatus } from '../src/lib/adultEligibility.js';
import { adminDb } from './firebaseAdmin.js';

export async function readAdultEligibility(uid: string): Promise<EligibilityStatus> {
  return eligibilityStatus((await adminDb().doc('adult_eligibility/' + uid).get()).data());
}

export async function requireAdultEligibility(uid: string, allowAdmin = false): Promise<void> {
  const db = adminDb();
  const [record, admin] = await Promise.all([
    db.doc('adult_eligibility/' + uid).get(),
    allowAdmin ? db.doc('admins/' + uid).get() : Promise.resolve(null),
  ]);
  if (eligibilityStatus(record.data()) === 'adult' || admin?.exists) return;
  throw Object.assign(new Error('Confirm your age before using PaperStack.'), { status: 403, statusCode: 403, code: 'age/required' });
}

/** Only a positive adult attestation can establish new eligibility. Preserve
 * the existing version, adult results and denials; a denied account can seek
 * support review but cannot remove its denial by ticking a checkbox.
 */
export async function recordAdultEligibility(uid: string, body: unknown): Promise<EligibilityStatus> {
  if (!adultConfirmationValid(body)) {
    if (body && typeof body === 'object' && ('birthDate' in body || 'confirmed' in body)) {
      // Cached date-picker clients must not accidentally convert their old
      // accuracy checkbox into a new adult declaration. Closing the old
      // clients also lets a waiting Workbox update activate.
      throw Object.assign(new Error('Close PaperStack and any open PaperStack tabs, then reopen to get the latest version and confirm you are 18 or older.'), { statusCode: 409 });
    }
    throw Object.assign(new Error('Confirm that you are 18 or older.'), { statusCode: 400 });
  }
  const db = adminDb();
  const ref = db.doc('adult_eligibility/' + uid);
  const deleted = db.doc('deleted_accounts/' + uid);
  return db.runTransaction(async tx => {
    const [existing, tombstone] = await Promise.all([tx.get(ref), tx.get(deleted)]);
    if (tombstone.exists) throw Object.assign(new Error('This account is no longer active.'), { statusCode: 401 });
    const previous = eligibilityStatus(existing.data());
    if (previous !== 'unconfirmed') return previous;
    tx.set(ref, { status: 'adult', policyVersion: AGE_POLICY_VERSION, method: 'adult-self-attestation', recordedAt: FieldValue.serverTimestamp() });
    return 'adult';
  });
}
