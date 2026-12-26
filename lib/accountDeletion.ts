import { FieldValue, type CollectionReference, type Query } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { adminAuth, adminDb, adminPresenceDatabase, adminStorageBucket } from './firebaseAdmin.js';
import { isOwnerEmail, normalizeAdminEmail } from './adminAllowlist.js';

const RECENT_AUTH_SECONDS = 300;
export function recentDeletionAuth(authTime: unknown, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
    return typeof authTime === 'number' && Number.isFinite(authTime) && authTime <= nowSeconds + 30 && authTime >= nowSeconds - RECENT_AUTH_SECONDS;
}

export function isSelfServiceDelete(input: { url?: string; querySelf?: unknown }): boolean {
    const raw = Array.isArray(input.querySelf) ? input.querySelf[0] : input.querySelf;
    return raw === '1' || raw === 'true' || raw === true || String(input.url || '').includes('/api/delete-account');
}
function notFound(error: unknown) {
    return (error as { code?: unknown })?.code === 'auth/user-not-found';
}

export async function enqueueAccountDeletion(uid: string, actor: string) {
    const db = adminDb(), marker = db.doc(`deleted_accounts/${uid}`), profile = db.doc(`users/${uid}`);
    const account = await adminAuth().getUser(uid).catch(error => { if (notFound(error)) return null; throw error; });
    if (isOwnerEmail(normalizeAdminEmail(account?.email || ''))) {
        throw Object.assign(new Error('The platform owner account requires an ownership transfer before deletion.'), { status: 403 });
    }
    await db.runTransaction(async tx => {
        const job = await tx.get(marker), user = await tx.get(profile);
        if (job.data()?.status === 'complete') return;
        if (job.data()?.status !== 'pending') {
            tx.set(marker, {
                status: 'pending', requestedAt: FieldValue.serverTimestamp(),
                selfService: actor === uid, deletedBy: actor,
                ...(account?.email ? { pendingEmail: normalizeAdminEmail(account.email) } : {}),
                ...(account?.providerData.some(p => p.providerId === 'apple.com') ? { appleLinked: true } : {}),
            }, { merge: true });
        }
        if (user.exists) tx.update(profile, {
            autoRenew: false, paystackAuthorizationCode: FieldValue.delete(),
            paystackAuthReusable: false, fcmTokens: [], accountDeletionRequested: true,
        });
    });
}

async function eraseQuery(query: Query) {
    const db = adminDb();
    for (;;) {
        const snap = await query.limit(300).get();
        if (snap.empty) return;
        const batch = db.batch();
        snap.docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();
    }
}
async function redactQuery(query: Query, fields: Record<string, unknown>) {
    const db = adminDb();
    // Cursor rather than repeated first page: retained records still match the query.
    let page = query.limit(300);
    for (;;) {
        const snap = await page.get();
        if (snap.empty) return;
        const batch = db.batch();
        snap.docs.forEach(doc => batch.update(doc.ref, fields));
        await batch.commit();
        page = query.startAfter(snap.docs[snap.docs.length - 1]).limit(300);
    }
}
async function eraseCampus(collection: (name: string) => CollectionReference, uid: string) {
    const db = adminDb();
    for (const name of ['users', 'contributors', 'academic_records', 'student_feedback']) {
        await db.recursiveDelete(collection(name).doc(uid));
    }
    for (const name of ['ai_reports', 'ai_feedback']) await eraseQuery(collection(name).where('uid', '==', uid));
    // Keep the academic issue, not an identified contributor or potentially private free text.
    await redactQuery(collection('scan_reports').where('uid', '==', uid), {
        uid: FieldValue.delete(), note: FieldValue.delete(),
    });
    await redactQuery(collection('admin_submissions').where('userId', '==', uid), {
        userId: FieldValue.delete(), userName: FieldValue.delete(), userEmail: FieldValue.delete(), reason: FieldValue.delete(),
    });
    await eraseQuery(collection('notifications').where('targetId', '==', uid));
}

/** Locally erase personal data while keeping paid gifts, payment references, and other users' existing entitlements intact. */
export async function deleteAccountData(uid: string, actor: string, options?: { removeAdmin?: boolean }) {
    const db = adminDb(), marker = db.doc(`deleted_accounts/${uid}`);
    await enqueueAccountDeletion(uid, actor);
    const job = (await marker.get()).data();
    if (job?.status === 'complete') return;
    // The tombstone blocks access before any cleanup; Auth remains until cleanup succeeds.
    try { await adminAuth().revokeRefreshTokens(uid); } catch (error) { if (!notFound(error)) throw error; }
    try { await adminAuth().updateUser(uid, { disabled: true }); } catch (error) { if (!notFound(error)) throw error; }

    const bucket = adminStorageBucket();
    if (!bucket) throw new Error('Avatar storage bucket not configured.');
    // Prefix includes slash to prevent touching another user's objects.
    await getStorage().bucket(bucket).deleteFiles({ prefix: `avatars/${uid}/` });
    const presence = adminPresenceDatabase();
    if (!presence) throw new Error('Presence database is not configured.');
    await presence.ref(`presence/${uid}`).remove();

    const schools = await db.collection('schools').listDocuments();
    for (const school of schools) await eraseCampus(name => school.collection(name), uid);
    await eraseCampus(name => db.collection(name), uid);
    for (const name of ['pricingFeedback', 'academic_feature_usage', 'community_invite_analytics', 'study_ranks', 'referral_checks', 'ai_rate', 'adult_eligibility']) {
        await db.recursiveDelete(db.collection(name).doc(uid));
    }
    for (const [name, field] of [
        ['ai_rate','uid'], ['ai_usage','uid'], ['academic_planner_usage','uid'], ['pwa_installations','userId'],
        ['feature_interest','userId'], ['exam_reminders','userId'], ['referral_codes','userId'],
    ]) await eraseQuery(db.collection(name).where(field, '==', uid));
    for (const kind of ['giftredeem', 'referralclaim', 'studycard', 'payinit', 'age-eligibility']) {
        const id = `${kind}_${uid}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 700);
        await db.doc(`abuse_limits/${id}`).delete();
    }
    // Wrapped metrics store pseudonymous markers, not raw UIDs. Keep historical aggregate
    // counts while severing the re-identifiable per-account markers.
    for (const season of await db.collection('wrapped_metrics').listDocuments()) {
        const actor = createHash('sha256').update(season.id + ':' + uid).digest('hex');
        await season.collection('participants').doc(actor).delete();
        await eraseQuery(season.collection('sessions').where('actor', '==', actor));
        // Existing daily IDs have date + hash. Use date from daily aggregates, without scanning other participants.
        const dates = new Set((await season.collection('days').get()).docs.map(doc => doc.data().day).filter(day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)));
        for (const day of dates) await season.collection('daily_participants').doc(day + '_' + actor).delete();
    }
    // Keep financial references, status and UID linkage for chargebacks, idempotency and tax evidence;
    // remove avoidable identity fields. Gift recipient identity is required only for unredeemed gifts.
    await redactQuery(db.collection('payments').where('userId', '==', uid), {
        email: FieldValue.delete(), autoRenew: false, accountDeleted: true,
    });
    await redactQuery(db.collection('gifts').where('redeemedBy', '==', uid), {
        recipientEmail: FieldValue.delete(), recipientPhone: FieldValue.delete(),
    });
    await redactQuery(db.collection('referral_grants').where('inviterId', '==', uid), { inviterDeleted: true });
    await redactQuery(db.collection('referral_grants').where('inviteeId', '==', uid), { inviteeDeleted: true });
    if (options?.removeAdmin) {
        await db.doc(`admins/${uid}`).delete();
        if (typeof job?.pendingEmail === 'string' && job.pendingEmail && !isOwnerEmail(job.pendingEmail)) {
            await db.doc(`adminAllowlist/${job.pendingEmail}`).delete();
        }
    }
    // Record required external follow-up, not a false claim that App Store / RevenueCat vendor records are erased.
    const storePayments = await db.collection('payments').where('userId', '==', uid).get();
    const vendorNeeded = storePayments.docs.some(doc => doc.data().provider === 'revenuecat') || process.env.VITE_REVENUECAT_ENABLED === 'true';
    try { await adminAuth().deleteUser(uid); } catch (error) { if (!notFound(error)) throw error; }
    await marker.set({
        status: 'complete', completedAt: FieldValue.serverTimestamp(),
        pendingEmail: FieldValue.delete(),
        externalReviewRequired: vendorNeeded || job?.appleLinked === true,
        revenueCatReviewRequired: vendorNeeded,
    }, { merge: true });
}

/** Retry durable pending markers (including after the profile or Auth record is gone). Each failure is isolated. */
export async function processDeletionRequests(limit = 20): Promise<number> {
    const snap = await adminDb().collection('deleted_accounts').where('status', '==', 'pending').limit(limit).get();
    let deleted = 0;
    for (const doc of snap.docs) {
        try {
            // remove admin access on all retries; owner deletion is expressly denied.
            await deleteAccountData(doc.id, String(doc.data().deletedBy || 'deletion-request'), { removeAdmin: true });
            deleted++;
        } catch (error) {
            await doc.ref.set({ lastAttemptAt: FieldValue.serverTimestamp(), failedAttempts: FieldValue.increment(1) }, { merge: true }).catch(() => undefined);
            console.error('Account deletion retry failed:', error instanceof Error ? error.name : 'unknown');
        }
    }
    return deleted;
}
