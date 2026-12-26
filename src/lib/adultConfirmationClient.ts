import type { User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { apiHeaders } from '@/lib/apiHeaders';
import { AGE_POLICY_VERSION, validPendingAdultConfirmation, type PendingAdultConfirmation, type EligibilityStatus } from './adultEligibility';

const STORAGE_KEY = 'paperstack_pending_adult_confirmation';
export const ADULT_CONFIRMATION_CHANGED = 'paperstack:adult-confirmation-changed';
let pendingInMemory: PendingAdultConfirmation | null = null;

// This is a short-lived record of a real signup checkbox tap, not an access
// credential. The API must still receive a positive authenticated declaration.
export function rememberSignupAdultConfirmation(uid: string) {
  pendingInMemory = { uid, policyVersion: AGE_POLICY_VERSION, acknowledgedAt: Date.now() };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pendingInMemory)); } catch { /* in-memory fallback */ }
  window.dispatchEvent(new Event(ADULT_CONFIRMATION_CHANGED));
}

export function hasPendingAdultConfirmation(uid: string): boolean {
  if (validPendingAdultConfirmation(pendingInMemory, uid)) return true;
  if (pendingInMemory && !validPendingAdultConfirmation(pendingInMemory, pendingInMemory.uid)) pendingInMemory = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const pending = JSON.parse(raw) as PendingAdultConfirmation;
      if (!validPendingAdultConfirmation(pending, pending?.uid)) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      return validPendingAdultConfirmation(pending, uid);
    }
  } catch { /* use memory if storage is unavailable */ }
  return false;
}

export function clearPendingAdultConfirmation(uid: string) {
  if (pendingInMemory?.uid === uid) pendingInMemory = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && JSON.parse(raw)?.uid === uid) localStorage.removeItem(STORAGE_KEY);
  } catch { /* ignore unavailable storage */ }
}

const requests = new Map<string, Promise<EligibilityStatus>>();

export function confirmAdultEligibility(user: User): Promise<EligibilityStatus> {
  // A switched account cannot reuse another account's acknowledgement.
  if (auth.currentUser?.uid !== user.uid || !user.emailVerified) return Promise.reject(new Error('Verify your email and sign in before continuing.'));
  const existing = requests.get(user.uid);
  if (existing) return existing;
  const request = (async () => {
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 15000);
    try {
      const headers = await apiHeaders(await user.getIdToken(true), true);
      if (auth.currentUser?.uid !== user.uid) throw new Error('Your account changed. Sign in again to continue.');
      const response = await fetch('/api/growth', {
        method: 'POST', headers, signal: abort.signal,
        body: JSON.stringify({ action: 'age-eligibility', adultConfirmed: true, policyVersion: AGE_POLICY_VERSION }),
      });
      const result = await response.json();
      if (!response.ok) {
        // During a split deployment an older backend still expects the DOB
        // payload; do not fall back to DOB or mark the account as eligible.
        const oldApi = result.error === 'Confirm that the information is accurate.' || result.error === 'Enter a valid date of birth.';
        throw new Error(oldApi ? 'PaperStack is updating. Please retry shortly.' :
          typeof result.error === 'string' ? result.error : 'Could not confirm your age.');
      }
      if (result.status !== 'adult' && result.status !== 'not-eligible') throw new Error('Could not confirm your age.');
      clearPendingAdultConfirmation(user.uid);
      return result.status as EligibilityStatus;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw new Error('Confirmation timed out. Please retry.');
      throw error;
    } finally {
      window.clearTimeout(timeout);
      requests.delete(user.uid);
    }
  })();
  requests.set(user.uid, request);
  return request;
}
