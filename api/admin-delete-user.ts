import { applyCors } from '../lib/http.js';
import { adminAuth, adminDb, assertAdminRequest } from '../lib/firebaseAdmin.js';
import { deleteAccountData, enqueueAccountDeletion, isSelfServiceDelete, recentDeletionAuth } from '../lib/accountDeletion.js';
import { writeAdminAudit } from '../lib/adminAudit.js';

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

    const requestUrl = [
        req.url,
        req.originalUrl,
        req.headers?.['x-invoke-path'],
        req.headers?.['x-forwarded-uri'],
        req.headers?.['x-vercel-original-url'],
    ].filter(Boolean).join(' ');
    const selfService = isSelfServiceDelete({ url: requestUrl, querySelf: req.query?.self });

    try {
        if (selfService) {
            let caller: { uid: string; auth_time?: number };
            try {
                caller = await adminAuth().verifyIdToken(token, true);
            } catch {
                return res.status(401).json({ error: 'Your session is no longer valid. Sign in again, then delete the account.' });
            }
            if (!recentDeletionAuth(caller.auth_time)) return res.status(403).json({ error: 'Sign in again before deleting your account.' });
            await enqueueAccountDeletion(caller.uid, caller.uid);
            try {
                await deleteAccountData(caller.uid, caller.uid, { removeAdmin: true });
                return res.status(200).json({ success: true, status: 'complete' });
            } catch (error) {
                console.error('Deletion queued for retry:', error instanceof Error ? error.name : 'unknown');
                return res.status(202).json({ success: true, status: 'pending' });
            }
        }

        const actor = await assertAdminRequest(req);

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

        const profile = await database.collection('users').doc(targetUid).get();
        const profileData = profile.data() || {};
        await enqueueAccountDeletion(targetUid, actor.uid);
        await writeAdminAudit({
            uid: actor.uid,
            email: actor.email,
            action: 'delete-user',
            target: targetUid,
            before: {
                isPremium: profileData.isPremium === true,
            },
            after: { deletionRequested: true },
            req,
        });
        try { await deleteAccountData(targetUid, actor.uid, { removeAdmin: true }); }
        catch (error) {
            console.error('Admin deletion queued for retry:', error instanceof Error ? error.name : 'unknown');
            return res.status(202).json({ success: true, status: 'pending', message: 'Deletion accepted. Cleanup will retry automatically.' });
        }

        return res.status(200).json({
            success: true,
            message: 'The account and personal profile data were deleted. Shared academic content was retained.',
        });
    } catch (error: any) {
        console.error('Admin account deletion failed:', error);
        const status = Number(error?.status) || 0;
        if (status === 401 || status === 403) return res.status(status).json({ error: error.message });
        if (typeof error.code === 'string' && error.code.startsWith('auth/')) {
            return res.status(401).json({ error: 'Your administrator session is no longer valid.' });
        }
        return res.status(500).json({ error: 'Account deletion did not complete. Retry or contact support.' });
    }
}
