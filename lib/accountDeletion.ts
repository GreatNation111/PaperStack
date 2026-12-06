import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebaseAdmin.js';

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

    try {
        await adminAuth().deleteUser(targetUid);
    } catch (error: any) {
        if (error.code !== 'auth/user-not-found') throw error;
    }

    await database.recursiveDelete(database.collection('users').doc(targetUid));
    await database.collection('contributors').doc(targetUid).delete().catch(() => undefined);
    if (options?.removeAdmin) {
        await database.collection('admins').doc(targetUid).delete().catch(() => undefined);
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
