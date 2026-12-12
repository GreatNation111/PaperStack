import { GoogleAuthProvider, OAuthProvider, signInWithCredential, signInWithPopup, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { isNativeApp } from './platform';

const POPUP_TIMEOUT_MS = 45000;

function cancelled(error: unknown): boolean {
    const code = String((error as { code?: string })?.code || '');
    const message = String((error as { message?: string })?.message || '').toLowerCase();
    return code === 'auth/popup-closed-by-user'
        || code === 'auth/cancelled-popup-request'
        || message.includes('cancel');
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
    let timer = 0;
    try {
        return await Promise.race([
            work,
            new Promise<never>((_, reject) => {
                timer = window.setTimeout(() => reject({ code: 'auth/network-request-failed' }), POPUP_TIMEOUT_MS);
            }),
        ]);
    } finally {
        window.clearTimeout(timer);
    }
}

/** Google sign-in. Native uses the system account picker. The web keeps the popup. */
export async function signInWithGoogle(): Promise<User | null> {
    try {
        if (isNativeApp()) {
            const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
            const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
            const idToken = result.credential?.idToken;
            if (!idToken) {
                throw Object.assign(new Error('Google did not return a sign-in token.'), { code: 'auth/internal-error' });
            }
            const credential = GoogleAuthProvider.credential(idToken, result.credential?.accessToken);
            const signedIn = await signInWithCredential(auth, credential);
            return signedIn.user;
        }
        const provider = new GoogleAuthProvider();
        const signedIn = await withTimeout(signInWithPopup(auth, provider));
        return signedIn.user;
    } catch (error) {
        if (cancelled(error)) return null;
        throw error;
    }
}

/**
 * Sign in with Apple. Required on iOS when Google sign-in is offered.
 * The web uses the Firebase Apple popup. iOS uses the native sheet.
 */
export async function signInWithApple(): Promise<User | null> {
    try {
        if (isNativeApp()) {
            const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
            const result = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true });
            const idToken = result.credential?.idToken;
            if (!idToken) {
                throw Object.assign(new Error('Apple did not return a sign-in token.'), { code: 'auth/internal-error' });
            }
            const provider = new OAuthProvider('apple.com');
            const credential = provider.credential({
                idToken,
                rawNonce: result.credential?.nonce,
            });
            const signedIn = await signInWithCredential(auth, credential);
            return signedIn.user;
        }
        const provider = new OAuthProvider('apple.com');
        provider.addScope('email');
        provider.addScope('name');
        const signedIn = await withTimeout(signInWithPopup(auth, provider));
        return signedIn.user;
    } catch (error) {
        if (cancelled(error)) return null;
        throw error;
    }
}
