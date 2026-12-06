import { applyCors } from '../lib/http.js';
import { adminAuth, adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { FieldValue } from 'firebase-admin/firestore';

function getBearerToken(req: any) {
    const authorization = String(req.headers?.authorization || '');
    return authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
}

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed. Use POST.' });
    }

    const token = getBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Authentication is required.' });

    try {
        const actor = await verifyActiveIdToken(token);
        const actorAdmin = await adminDb().collection('admins').doc(actor.uid).get();
        if (!actorAdmin.exists) {
            return res.status(403).json({ error: 'Administrator access is required.' });
        }

        const targetUid = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
        if (!targetUid || targetUid.length > 128 || targetUid.includes('/')) {
            return res.status(400).json({ error: 'A valid user ID is required.' });
        }
        if (targetUid === actor.uid) {
            return res.status(400).json({ error: 'Administrators cannot delete their own account here.' });
        }

        const database = adminDb();
        const targetAdmin = await database.collection('admins').doc(targetUid).get();
        if (targetAdmin.exists) {
            return res.status(403).json({ error: 'Administrator accounts must be managed separately.' });
        }

        const deletedAccountRef = database.collection('deleted_accounts').doc(targetUid);
        await deletedAccountRef.set({
            deletedAt: FieldValue.serverTimestamp(),
            deletedBy: actor.uid,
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
        await database.collection('contributors').doc(targetUid).delete();

        const installationQuery = database.collection('pwa_installations')
            .where('userId', '==', targetUid)
            .limit(400);
        while (true) {
            const installations = await installationQuery.get();
            if (installations.empty) break;
            const batch = database.batch();
            installations.docs.forEach(installation => batch.delete(installation.ref));
            await batch.commit();
            if (installations.size < 400) break;
        }

        return res.status(200).json({
            success: true,
            message: 'The account and personal profile data were deleted. Shared academic content was retained.',
        });
    } catch (error: any) {
        console.error('Admin account deletion failed:', error);
        if (typeof error.code === 'string' && error.code.startsWith('auth/')) {
            return res.status(401).json({ error: 'Your administrator session is no longer valid.' });
        }
        return res.status(500).json({ error: 'Account deletion did not complete. Retry or contact support.' });
    }
}
