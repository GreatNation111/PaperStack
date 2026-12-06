import { applyCors } from '../lib/http.js';
import { sendPushToTokens } from '../lib/push.js';
import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { handlePaperShare } from '../lib/paperOg.js';

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    const paper = req.query?.paper;
    if (req.method === 'GET' && (typeof paper === 'string' || Array.isArray(paper))) {
        try {
            await handlePaperShare(req, res);
        } catch (error) {
            console.error('Paper share preview failed:', error);
            if (!res.writableEnded && !res.headersSent) {
                res.status(500).json({ error: 'Could not open that paper.' });
            }
        }
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed. Use POST.' });
    }

    const authorization = String(req.headers?.authorization || '');
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) {
        return res.status(401).json({ error: 'Authentication is required.' });
    }

    try {
        const caller = await verifyActiveIdToken(token);
        const admin = await adminDb().collection('admins').doc(caller.uid).get();
        if (!admin.exists) {
            return res.status(403).json({ error: 'Administrator access is required.' });
        }

        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({ error: 'A notification payload is required.' });
        }

        const { tokens, title, body, data } = req.body;

        if (!Array.isArray(tokens) || tokens.length === 0 || tokens.length > 500
            || tokens.some((value: unknown) => typeof value !== 'string' || !value.trim())) {
            return res.status(400).json({ error: 'No valid device tokens provided.' });
        }
        if (typeof title !== 'string' || !title.trim() || title.length > 200
            || typeof body !== 'string' || !body.trim() || body.length > 4000) {
            return res.status(400).json({ error: 'A valid notification title and message are required.' });
        }

        const stringData: Record<string, string> = {};
        if (data && typeof data === 'object') {
            for (const [key, value] of Object.entries(data)) {
                if (value == null) continue;
                stringData[key] = String(value);
            }
        }

        const response = await sendPushToTokens(tokens, title, body, stringData);

        res.status(200).json({
            success: true,
            successCount: response.successCount,
            failureCount: response.failureCount,
        });
    } catch (error: any) {
        console.error('Error dispatching push notification:', error);
        if (error.code === 'auth/id-token-expired' || error.code === 'auth/argument-error'
            || error.code === 'auth/invalid-id-token' || error.code === 'auth/revoked-id-token') {
            return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
        }
        res.status(500).json({ error: 'Internal server error while dispatching push.' });
    }
}
