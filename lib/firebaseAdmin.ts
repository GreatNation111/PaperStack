import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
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

    return initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
    });
}

export function adminAuth() {
    return getAuth(getAdminApp());
}

export function adminDb() {
    return getFirestore(getAdminApp());
}

export function adminMessaging() {
    return getMessaging(getAdminApp());
}

export function adminPresenceDatabase() {
    const databaseURL = process.env.FIREBASE_DATABASE_URL?.trim();
    return databaseURL ? getDatabaseWithUrl(databaseURL, getAdminApp()) : null;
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
