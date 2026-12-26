import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebaseAdmin.js';
import { isOwnerEmail, normalizeAdminEmail } from './adminAllowlist.js';

/**
 * `/api/delete-account` is rewritten onto the admin delete function with `self=1`.
 * Self-service is also detected from the original path so a missing query flag
 * cannot fall through into the admin delete path.
 */
export function isSelfServiceDelete(input: { url?: string; querySelf?: unknown }): boolean {
    const raw = Array.isArray(input.querySelf) ? input.querySelf[0] : input.querySelf;
    if (raw === '1' || raw === 'true' || raw === true) return true;
    return String(input.url || '').includes('/api/delete-account');
}

/**
 * Deletes the Firebase Auth user and the personal Firestore data for that uid.
 * Shared academic content (papers, courses, departments) is kept.
 * `deleted_accounts/{uid}` is written first so an ID token that is still valid
 * cannot keep reading or writing.
 */
export async function deleteAccountData(targetUid: string, deletedBy: string, options?: { removeAdmin?: boolean }) {
    const database = adminDb();
    await database.collection('deleted_accounts').doc(targetUid).set({
        deletedAt: FieldValue.serverTimestamp(),
        deletedBy,
        selfService: deletedBy === targetUid,
    }, { merge: true });

    try {
        await adminAuth().revokeRefreshTokens(targetUid);
    } catch (error: any) {
        if (error.code !== 'auth/user-not-found') throw error;
    }

    let removedEmail = '';
    if (options?.removeAdmin) {
        try {
            const account = await adminAuth().getUser(targetUid);
            removedEmail = normalizeAdminEmail(account.email || '');
        } catch (error: any) {
            if (error.code !== 'auth/user-not-found') throw error;
        }
    }

    try {
        await adminAuth().deleteUser(targetUid);
    } catch (error: any) {
        if (error.code !== 'auth/user-not-found') throw error;
    }

    const schools = await database.collection('schools').listDocuments();
    for (const school of schools) {
        await database.recursiveDelete(school.collection('users').doc(targetUid));
        for (const kind of ['contributors','academic_records','student_feedback']) {
            await school.collection(kind).doc(targetUid).delete();
        }
    }
    await database.recursiveDelete(database.collection('users').doc(targetUid));
    await database.collection('contributors').doc(targetUid).delete().catch(() => undefined);
    if (options?.removeAdmin) {
        await database.collection('admins').doc(targetUid).delete().catch(() => undefined);
        if (removedEmail && !isOwnerEmail(removedEmail)) {
            await database.collection('adminAllowlist').doc(removedEmail).delete().catch(() => undefined);
        }
    }

    const installationQuery = database.collection('pwa_installations')
        .where('userId', '==', targetUid)
        .limit(400);
    while (true) {
        const installations = await installationQuery.get();
        if (installations.empty) break;
        const batch = database.batch();
        installations.docs.forEach((installation) => batch.delete(installation.ref));
        await batch.commit();
        if (installations.size < 400) break;
    }
}

/** Finishes deletion flags left when `/api/delete-account` did not complete. */
export async function processDeletionRequests(limit = 20): Promise<number> {
    const snap = await adminDb().collection('users')
        .where('accountDeletionRequested', '==', true)
        .limit(limit)
        .get();
    let deleted = 0;
    for (const docSnap of snap.docs) {
        await deleteAccountData(docSnap.id, 'deletion-request', { removeAdmin: true });
        deleted += 1;
    }
    return deleted;
}
