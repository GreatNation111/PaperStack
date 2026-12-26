import {
    EmailAuthProvider, GoogleAuthProvider, OAuthProvider, reauthenticateWithCredential,
    reauthenticateWithPopup, revokeAccessToken, signOut, type User,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { setSignedInHint } from '@/lib/authHint';
import { isNativeApp, nativePlatform } from './platform';
import { logOutStoreBilling } from './billing';

export type DeletionStatus = 'complete' | 'pending';

export function deletionProvider(user: User): string {
    // Apple requires token revocation even if another provider is linked.
    const providers = user.providerData.map(provider => provider.providerId);
    if (providers.includes('apple.com')) return 'apple.com';
    if (providers.includes('google.com')) return 'google.com';
    if (providers.includes('password')) return 'password';
    return '';
}

export async function reauthenticateForDeletion(user: User, password: string): Promise<string> {
    const kind = deletionProvider(user);
    if (kind === 'password' && user.email) {
        if (!password) throw new Error('Enter your current password.');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    } else if (kind === 'google.com' || kind === 'apple.com') {
        const apple = kind === 'apple.com';
        if (isNativeApp()) {
            const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
            if (apple && nativePlatform() !== 'ios') throw new Error('Use the PaperStack website to verify your Apple account.');
            const result = apple
                ? await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true })
                : await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
            if (!result.credential?.idToken) throw new Error('Sign-in did not return a verification token.');
            const credential = apple
                ? new OAuthProvider('apple.com').credential({ idToken: result.credential.idToken, rawNonce: result.credential.nonce })
                : GoogleAuthProvider.credential(result.credential.idToken, result.credential.accessToken);
            await reauthenticateWithCredential(user, credential);
            if (apple) {
                if (!result.credential.authorizationCode) throw new Error('Could not obtain Apple authorisation. Try again.');
                // Capacitor Firebase iOS calls revokeToken(withAuthorizationCode:).
                await FirebaseAuthentication.revokeAccessToken({ token: result.credential.authorizationCode });
            }
        } else {
            const provider = apple ? new OAuthProvider('apple.com') : new GoogleAuthProvider();
            const result = await reauthenticateWithPopup(user, provider);
            if (apple) {
                const token = OAuthProvider.credentialFromResult(result)?.accessToken;
                if (!token) throw new Error('Could not obtain Apple authorisation. Try again.');
                await revokeAccessToken(auth, token);
            }
        }
    } else {
        throw new Error('Contact PaperStack support to verify your account and request deletion.');
    }
    if (auth.currentUser?.uid !== user.uid) throw new Error('The verified account does not match.');
    return user.getIdToken(true);
}

export async function deleteOwnAccount(idToken: string, uid: string): Promise<DeletionStatus> {
    const response = await fetch('/api/delete-account', { method: 'POST', headers: { Authorization: `Bearer ${idToken}` } });
    const payload = await response.json().catch(() => null) as { success?: boolean; status?: DeletionStatus; error?: string } | null;
    if (!response.ok || !payload?.success || !['complete', 'pending'].includes(payload.status || '')) {
        throw new Error(payload?.error || 'Could not confirm the deletion request. Please try again or contact support.');
    }
    // Do not flag deletion from the browser on a failed request; only the server may accept it.
    setSignedInHint(false);
    try { await logOutStoreBilling(); } catch { /* Local billing identity will be reset on new sign-in. */ }
    try { await signOut(auth); } catch { /* Server tombstone blocks this account. */ }
    try {
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith('paperstack') && key.includes(uid)) localStorage.removeItem(key);
        }
    } catch { /* Private mode may prevent local access. */ }
    return payload.status!;
}
