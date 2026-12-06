import { FieldValue } from 'firebase-admin/firestore';
import { applyCors } from '../lib/http.js';
import { adminAuth, adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';

const DEFAULT_NOTIFICATION_SETTINGS = {
    pushEnabled: true,
    swipeRightAction: 'markRead',
    swipeLeftAction: 'delete',
};

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed. Use POST.' });
    }

    const authorization = String(req.headers?.authorization || '');
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    if (!token || !userId) return res.status(400).json({ error: 'A user account is required.' });

    try {
        const caller = await verifyActiveIdToken(token);
        const database = adminDb();
        const adminDoc = await database.collection('admins').doc(caller.uid).get();
        if (!adminDoc.exists) return res.status(403).json({ error: 'Administrator access is required.' });

        const profileRef = database.collection('users').doc(userId);
        const account = await adminAuth().getUser(userId);
        const result = await database.runTransaction(async transaction => {
            const existing = await transaction.get(profileRef);
            if (existing.exists) return { created: false };

            transaction.create(profileRef, {
                name: account.displayName?.trim() || 'Student',
                email: account.email || '',
                departmentId: 'General',
                level: '100L',
                role: 'student',
                isPremium: false,
                bookmarks: [],
                readNotifications: [],
                recentCourses: [],
                downloadsCount: 0,
                notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
                requiresEmailVerification: !account.emailVerified,
                profileIncomplete: true,
                createdAt: FieldValue.serverTimestamp(),
                profileRepairedAt: FieldValue.serverTimestamp(),
                profileRepairReason: 'admin-recovery',
            });
            return { created: true };
        });

        return res.status(200).json({
            created: result.created,
            message: result.created ? 'Profile repaired.' : 'Profile already exists; no changes were made.',
        });
    } catch (error: any) {
        console.error('Admin profile repair failed:', error?.code || error?.message || error);
        if (error?.code === 'auth/user-not-found') return res.status(404).json({ error: 'The authentication account no longer exists.' });
        if (error?.code?.startsWith('auth/')) return res.status(401).json({ error: 'Your administrator session is no longer valid.' });
        return res.status(500).json({ error: 'Could not repair this profile.' });
    }
}
