import { adminDb } from './firebaseAdmin.js';

/**
 * Small Firestore counter for auth-adjacent and payment endpoints.
 * Clients cannot read or write `abuse_limits` (see firestore.rules).
 */
export async function allowAbuseWindow(bucket: string, id: string, limit: number, windowMs: number): Promise<boolean> {
    const key = `${bucket}_${id}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 700) || 'unknown';
    const ref = adminDb().doc(`abuse_limits/${key}`);
    const now = Date.now();
    return adminDb().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const start = Number(snap.data()?.windowStart) || 0;
        const count = Number(snap.data()?.count) || 0;
        if (!start || now - start >= windowMs) {
            tx.set(ref, { windowStart: now, count: 1, updatedAt: new Date() });
            return true;
        }
        if (count >= limit) return false;
        tx.set(ref, { windowStart: start, count: count + 1, updatedAt: new Date() }, { merge: true });
        return true;
    });
}
