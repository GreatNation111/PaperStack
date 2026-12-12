import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const THROTTLE_MS = 4 * 60 * 60 * 1000;
let writeInFlight = false;
let lastWriteAt = 0;

function millis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && value && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const date = (value as { toDate: () => Date }).toDate();
    return date instanceof Date ? date.getTime() : 0;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  }
  return 0;
}

/** Stamp the signed-in user's own profile at most once every four hours. Failures are ignored. */
export function touchLastActive(uid: string, current: unknown) {
  try {
    const seen = millis(current);
    if ((seen && Date.now() - seen < THROTTLE_MS) || (lastWriteAt && Date.now() - lastWriteAt < THROTTLE_MS)) return;
    if (writeInFlight) return;
    writeInFlight = true;
    lastWriteAt = Date.now();
    void updateDoc(doc(db, 'users', uid), { lastActiveAt: serverTimestamp() }).catch(() => {
      lastWriteAt = 0;
    }).finally(() => {
      writeInFlight = false;
    });
  } catch {
    writeInFlight = false;
    lastWriteAt = 0;
  }
}
