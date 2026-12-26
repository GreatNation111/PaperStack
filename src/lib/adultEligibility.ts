/** Explicit self-attestation, not identity or independent age verification. */
export const AGE_POLICY_VERSION = 1;
export const AGE_CONFIRMATION_LABEL = 'I confirm that I am 18 years of age or older.';
export type EligibilityStatus = 'adult' | 'not-eligible' | 'unconfirmed';

export function eligibilityStatus(value: unknown): EligibilityStatus {
  if (!value || typeof value !== 'object') return 'unconfirmed';
  const record = value as Record<string, unknown>;
  // An earlier denial is never cleared by a future consent/policy version.
  if (record.status === 'not-eligible') return 'not-eligible';
  if (record.policyVersion !== AGE_POLICY_VERSION) return 'unconfirmed';
  return record.status === 'adult' ? 'adult' : 'unconfirmed';
}

/** The version is unchanged so existing age records (including denials) remain valid.
 * The payload is distinct from the old date-of-birth form: its accuracy checkbox
 * must never be interpreted as an affirmative adult declaration.
 */
export function adultConfirmationValid(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return input.adultConfirmed === true && input.policyVersion === AGE_POLICY_VERSION
    && !('birthDate' in input) && !('confirmed' in input);
}

export const PENDING_ADULT_CONFIRMATION_MS = 7 * 24 * 60 * 60 * 1000;
export type PendingAdultConfirmation = { uid: string; policyVersion: number; acknowledgedAt: number };
export function validPendingAdultConfirmation(value: unknown, uid: string, now = Date.now()): boolean {
  if (!value || typeof value !== 'object') return false;
  const pending = value as PendingAdultConfirmation;
  return pending.uid === uid && pending.policyVersion === AGE_POLICY_VERSION &&
    Number.isFinite(pending.acknowledgedAt) && pending.acknowledgedAt <= now &&
    now - pending.acknowledgedAt < PENDING_ADULT_CONFIRMATION_MS;
}
