import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { decideAdminAccess, isOwnerEmail, normalizeAdminEmail, type AdminRole } from './adminAllowlist.js';

function sanitizePrivateKey(value: string): string {
    let privateKey = value || '';
    if (privateKey.startsWith('"') && privateKey.endsWith('"')) {
        privateKey = privateKey.substring(1, privateKey.length - 1);
    }
    return privateKey.replace(/\\n/g, '\n');
}

export function getAdminApp(): App {
    const existing = getApps()[0];
    if (existing) return existing;

    const projectId = process.env.FB_SA_PROJECT_ID;
    const clientEmail = process.env.FB_SA_CLIENT_EMAIL;
    const privateKey = sanitizePrivateKey(process.env.FB_SA_PRIVATE_KEY || '');

    if (!projectId || !clientEmail || !privateKey) {
        throw new Error('Firebase Admin credentials are not configured.');
    }

    const storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim()
        || process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim()
        || undefined;

    return initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        ...(storageBucket ? { storageBucket } : {}),
    });
}

export function adminAuth() {
    return getAuth(getAdminApp());
}

let firestoreDb: Firestore | undefined;

export function adminDb() {
    if (firestoreDb) return firestoreDb;
    firestoreDb = getFirestore(getAdminApp());
    firestoreDb.settings({ ignoreUndefinedProperties: true });
    return firestoreDb;
}

export function adminMessaging() {
    return getMessaging(getAdminApp());
}

export function adminPresenceDatabase() {
    const databaseURL = process.env.FIREBASE_DATABASE_URL?.trim();
    return databaseURL ? getDatabaseWithUrl(databaseURL, getAdminApp()) : null;
}

export function adminStorageBucket() {
    return process.env.FIREBASE_STORAGE_BUCKET?.trim()
        || process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim()
        || '';
}

function getBearerToken(req: { headers?: Record<string, unknown> }) {
    const authorization = String(req.headers?.authorization || req.headers?.Authorization || '');
    return authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
}

function httpError(status: number, message: string) {
    const error = new Error(message) as Error & { status: number };
    error.status = status;
    return error;
}

export type AdminCaller = {
    uid: string;
    email: string;
    name: string;
    adminRole: AdminRole;
    email_verified: boolean;
};

function callerName(name: unknown, email: string): string {
    const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
    return (clean || email.split('@')[0] || 'Admin').slice(0, 80);
}

/**
 * Admin APIs accept a verified ID token whose email is the owner, on the
 * allowlist, or already recorded in `admins`. The allowlist and `admins`
 * documents are written here with the Admin SDK. Clients cannot write them.
 */
export async function assertAdminRequest(req: { headers?: Record<string, unknown> }): Promise<AdminCaller> {
    const token = getBearerToken(req);
    if (!token) throw httpError(401, 'Authentication is required.');

    let decoded: { uid: string; email?: string; email_verified?: boolean; name?: string };
    try {
        decoded = await adminAuth().verifyIdToken(token, true);
    } catch {
        throw httpError(401, 'Your session is no longer valid.');
    }

    const database = adminDb();
    const email = normalizeAdminEmail(decoded.email || '');
    const [deleted, allowSnap, adminSnap] = await Promise.all([
        database.collection('deleted_accounts').doc(decoded.uid).get(),
        email ? database.collection('adminAllowlist').doc(email).get() : Promise.resolve(null),
        database.collection('admins').doc(decoded.uid).get(),
    ]);
    const role = decideAdminAccess({
        emailVerified: decoded.email_verified === true,
        email,
        allowlisted: Boolean(allowSnap?.exists),
        adminDoc: adminSnap.exists,
        deleted: deleted.exists,
    });
    if (!role || !email) throw httpError(403, 'Administrator access is required.');

    const adminData = adminSnap.data() || {};
    if (!adminSnap.exists || adminData.email !== email || adminData.role !== role) {
        await database.collection('admins').doc(decoded.uid).set({
            email,
            name: callerName(decoded.name, email),
            role,
            updatedAt: FieldValue.serverTimestamp(),
            ...(adminSnap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        }, { merge: true });
    }
    if (isOwnerEmail(email) && !allowSnap?.exists) {
        await database.collection('adminAllowlist').doc(email).set({
            email,
            role: 'owner',
            createdAt: FieldValue.serverTimestamp(),
        });
    }

    return {
        uid: decoded.uid,
        email,
        name: callerName(decoded.name, email),
        adminRole: role,
        email_verified: true,
    };
}

export async function verifyActiveIdToken(idToken: string) {
    const decoded = await adminAuth().verifyIdToken(idToken, true);
    const database = adminDb();
    const deletedAccount = await database.collection('deleted_accounts').doc(decoded.uid).get();
    if (deletedAccount.exists) {
        const error = new Error('This account is no longer active.') as Error & { code: string };
        error.code = 'auth/user-disabled';
        throw error;
    }

    if (!decoded.email_verified) {
        const [userProfile, adminProfile] = await Promise.all([
            database.collection('users').doc(decoded.uid).get(),
            database.collection('admins').doc(decoded.uid).get(),
        ]);
        if (userProfile.data()?.requiresEmailVerification === true && !adminProfile.exists) {
            const error = new Error('Please verify your email before continuing.') as Error & { code: string };
            error.code = 'auth/email-not-verified';
            throw error;
        }
    }

    return decoded;
}
