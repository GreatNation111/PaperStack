/** Self-reported age screening; not identity or independent age verification. */
export const AGE_POLICY_VERSION = 1;
export type EligibilityStatus = 'adult' | 'not-eligible' | 'unconfirmed';
export function eligibilityStatus(value: unknown): EligibilityStatus {
  if (!value || typeof value !== 'object') return 'unconfirmed';
  const record = value as Record<string, unknown>;
  if (record.policyVersion !== AGE_POLICY_VERSION) return 'unconfirmed';
  return record.status === 'adult' || record.status === 'not-eligible' ? record.status : 'unconfirmed';
}

/** Compare a real calendar birthday to the current date in Nigeria. Do not retain DOB. */
export function classifyBirthDate(value: unknown, now = new Date()): 'adult' | 'not-eligible' | 'invalid' {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'invalid';
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return 'invalid';
  const today = new Date(now.getTime() + 60 * 60 * 1000);
  if (year < today.getUTCFullYear() - 125 || parsed.getTime() > Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) return 'invalid';
  const years = today.getUTCFullYear() - year;
  const birthdayPassed = today.getUTCMonth() + 1 > month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() >= day);
  return years > 18 || (years === 18 && birthdayPassed) ? 'adult' : 'not-eligible';
}
