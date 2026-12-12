import { applyCors } from '../lib/http.js';
import { adminAuth, adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { deleteAccountData, isSelfServiceDelete } from '../lib/accountDeletion.js';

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
            let caller: { uid: string };
            try {
                caller = await adminAuth().verifyIdToken(token, true);
            } catch {
                return res.status(401).json({ error: 'Your session is no longer valid. Sign in again, then delete the account.' });
            }
            const alreadyDeleted = await adminDb().collection('deleted_accounts').doc(caller.uid).get();
            if (alreadyDeleted.exists) {
                return res.status(401).json({ error: 'This account is no longer active.' });
            }
            await deleteAccountData(caller.uid, caller.uid, { removeAdmin: true });
            return res.status(200).json({
                success: true,
                message: 'Your account and personal profile data were deleted. Shared academic content was retained.',
            });
        }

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

        const targetAdmin = await adminDb().collection('admins').doc(targetUid).get();
        if (targetAdmin.exists) {
            return res.status(403).json({ error: 'Administrator accounts must be managed separately.' });
        }

        await deleteAccountData(targetUid, actor.uid);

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
