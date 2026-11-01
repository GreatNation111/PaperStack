import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getDatabaseWithUrl } from 'firebase-admin/database';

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

export async function assertAdminRequest(req: { headers?: Record<string, unknown> }) {
    const token = getBearerToken(req);
    if (!token) {
        const error = new Error('Authentication is required.') as Error & { status: number };
        error.status = 401;
        throw error;
    }
    const caller = await verifyActiveIdToken(token);
    const actorAdmin = await adminDb().collection('admins').doc(caller.uid).get();
    if (!actorAdmin.exists) {
        const error = new Error('Administrator access is required.') as Error & { status: number };
        error.status = 403;
        throw error;
    }
    return caller;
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
