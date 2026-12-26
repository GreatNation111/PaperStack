import { FieldValue } from 'firebase-admin/firestore';
import { AGE_POLICY_VERSION, classifyBirthDate, eligibilityStatus, type EligibilityStatus } from '../src/lib/adultEligibility.js';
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

/** No client writes. Store outcome only, never the birthday or exact age.
 * A denied account cannot immediately retry with a different birth date.
 * Support may correct an erroneous declaration after appropriate review.
 */
export async function recordAdultEligibility(uid: string, body: unknown): Promise<EligibilityStatus> {
  const input = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  if (input.confirmed !== true || input.policyVersion !== AGE_POLICY_VERSION) {
    throw Object.assign(new Error('Confirm that the information is accurate.'), { statusCode: 400 });
  }
  const status = classifyBirthDate(input.birthDate);
  if (status === 'invalid') throw Object.assign(new Error('Enter a valid date of birth.'), { statusCode: 400 });
  const db = adminDb();
  const ref = db.doc('adult_eligibility/' + uid);
  const deleted = db.doc('deleted_accounts/' + uid);
  return db.runTransaction(async tx => {
    const [existing, tombstone] = await Promise.all([tx.get(ref), tx.get(deleted)]);
    if (tombstone.exists) throw Object.assign(new Error('This account is no longer active.'), { statusCode: 401 });
    const previous = eligibilityStatus(existing.data());
    if (previous !== 'unconfirmed') return previous;
    tx.set(ref, { status, policyVersion: AGE_POLICY_VERSION, method: 'self-reported-age', recordedAt: FieldValue.serverTimestamp() });
    return status;
  });
}
