import { FieldPath, type DocumentData, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { applyCors } from '../lib/http.js';
import { adminAuth, adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import metricsHandler from '../lib/adminUserMetrics.js';

function wantsUserMetrics(req: { query?: { action?: unknown }; url?: string }) {
    const action = String(req.query?.action || '').toLowerCase();
    const path = String(req.url || '');
    return action === 'metrics' || path.includes('admin-user-metrics');
}

const PAGE_SIZE = 500;
const AUTH_PAGE_SIZE = 1000;

function serializeCreatedAt(value: unknown): string | null {
    if (!value) return null;
    if (typeof value === 'object' && value !== null && 'toDate' in value
        && typeof value.toDate === 'function') {
        return value.toDate().toISOString();
    }
    const date = new Date(value as string | number);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function serializeProfile(profile: QueryDocumentSnapshot<DocumentData>) {
    const data = profile.data();
    return {
        id: profile.id,
        name: typeof data.name === 'string' ? data.name : '',
        email: typeof data.email === 'string' ? data.email : '',
        departmentId: typeof data.departmentId === 'string' ? data.departmentId : undefined,
        department: typeof data.department === 'string' ? data.department : undefined,
        level: typeof data.level === 'string' ? data.level : undefined,
        role: data.role === 'admin' || data.role === 'contributor' ? data.role : 'student',
        createdAt: serializeCreatedAt(data.createdAt),
        lastSeenAt: serializeCreatedAt(data.lastSeenAt),
        avatar: typeof data.avatar === 'string' ? data.avatar : undefined,
        avatarMode: data.avatarMode === 'photo' || data.avatarMode === 'google' || data.avatarMode === 'blob'
            ? data.avatarMode
            : undefined,
        isPremium: data.isPremium === true,
        downloadsCount: typeof data.downloadsCount === 'number' ? data.downloadsCount : 0,
    };
}

export default async function handler(req: any, res: any) {
    if (applyCors(req, res)) return;
    if (wantsUserMetrics(req)) return metricsHandler(req, res);

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed. Use GET.' });
    }

    const authorization = String(req.headers?.authorization || '');
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Authentication is required.' });

    try {
        const caller = await verifyActiveIdToken(token);
        const database = adminDb();
        const adminProfile = await database.collection('admins').doc(caller.uid).get();
        if (!adminProfile.exists) {
            return res.status(403).json({ error: 'Administrator access is required.' });
        }

        const profilesRef = database.collection('users');
        const profileCountPromise = profilesRef.count().get();
        const adminSnapshotPromise = database.collection('admins').select().get();
        const profilesById = new Map<string, ReturnType<typeof serializeProfile>>();
        let lastProfile: QueryDocumentSnapshot<DocumentData> | undefined;
        while (true) {
            let profileQuery = profilesRef.orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
            if (lastProfile) profileQuery = profileQuery.startAfter(lastProfile);
            const page = await profileQuery.get();
            for (const profile of page.docs) {
                profilesById.set(profile.id, serializeProfile(profile));
            }
            if (page.size < PAGE_SIZE) break;
            lastProfile = page.docs[page.docs.length - 1];
        }

        const accountsById = new Map<string, {
            id: string;
            name: string;
            email: string;
            createdAt: string | null;
            lastSignInAt: string | null;
            providers: string[];
            emailVerified: boolean;
            photoURL?: string;
        }>();
        let pageToken: string | undefined;
        do {
            const page = await adminAuth().listUsers(AUTH_PAGE_SIZE, pageToken);
            for (const account of page.users) {
                accountsById.set(account.uid, {
                    id: account.uid,
                    name: account.displayName || '',
                    email: account.email || '',
                    createdAt: serializeCreatedAt(account.metadata.creationTime),
                    lastSignInAt: serializeCreatedAt(account.metadata.lastSignInTime),
                    providers: account.providerData.map(provider => provider.providerId),
                    emailVerified: account.emailVerified,
                    photoURL: account.photoURL || undefined,
                });
            }
            pageToken = page.pageToken;
        } while (pageToken);
        const adminSnapshot = await adminSnapshotPromise;
        const adminIds = new Set(adminSnapshot.docs.map(profile => profile.id));

        const users = Array.from(profilesById.values()).map(profile => {
            const account = accountsById.get(profile.id);
            return {
                ...profile,
                role: adminIds.has(profile.id) ? 'admin' : profile.role,
                name: profile.name || account?.name || '',
                email: profile.email || account?.email || '',
                createdAt: profile.createdAt || account?.createdAt || null,
                lastSignInAt: account?.lastSignInAt || null,
                providers: account?.providers || [],
                emailVerified: account?.emailVerified ?? false,
                photoURL: account?.photoURL,
                hasAuthAccount: Boolean(account),
                hasProfile: true,
            };
        });

        for (const account of accountsById.values()) {
            if (profilesById.has(account.id)) continue;
            users.push({
                ...account,
                photoURL: account.photoURL,
                departmentId: undefined,
                department: undefined,
                level: undefined,
                role: adminIds.has(account.id) ? 'admin' : 'student',
                avatar: undefined,
                avatarMode: undefined,
                isPremium: false,
                downloadsCount: 0,
                lastSeenAt: null,
                hasAuthAccount: true,
                hasProfile: false,
            });
        }

        users.sort((left, right) => {
            const leftDate = left.createdAt ? Date.parse(left.createdAt) : 0;
            const rightDate = right.createdAt ? Date.parse(right.createdAt) : 0;
            return rightDate - leftDate || left.id.localeCompare(right.id);
        });

        return res.status(200).json({
            users,
            authenticationAccounts: accountsById.size,
            firestoreProfiles: (await profileCountPromise).data().count,
            authenticationAccountsWithoutProfiles: Array.from(accountsById.keys())
                .filter(id => !profilesById.has(id)).length,
        });
    } catch (error) {
        console.error('Admin user directory failed:', error);
        return res.status(500).json({ error: 'Could not load the user directory.' });
    }
}
