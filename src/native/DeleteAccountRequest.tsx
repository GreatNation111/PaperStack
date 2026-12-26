import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, getAdditionalUserInfo, deleteUser, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { deleteOwnAccount, deletionProvider, reauthenticateForDeletion, type DeletionStatus } from './deleteAccount';
import { userFacingError } from '@/utils/userFacingError';

export default function DeleteAccountRequest() {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [status, setStatus] = useState<DeletionStatus | null>(null);

    useEffect(() => onAuthStateChanged(auth, next => {
        setUser(next);
        setLoading(false);
    }), []);

    const signIn = async (kind: 'password' | 'google') => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            if (kind === 'password') await signInWithEmailAndPassword(auth, email.trim(), password);
            else {
                const credential = await signInWithPopup(auth, new GoogleAuthProvider());
                // The deletion route is not registration. A Google account without
                // an existing Firebase login can create a bare Auth user; remove
                // that empty incidental login without ever loading profile setup.
                if (getAdditionalUserInfo(credential)?.isNewUser) {
                    await deleteUser(credential.user);
                    throw new Error('That Google account did not have a PaperStack account. Try your original sign-in method.');
                }
            }
        } catch (err) {
            setError(userFacingError(err, 'Unable to verify your existing account.'));
        } finally {
            setPassword('');
            setBusy(false);
        }
    };

    const confirm = async () => {
        if (!user || busy) return;
        setBusy(true);
        setError('');
        try {
            const token = await reauthenticateForDeletion(user, confirmPassword);
            setStatus(await deleteOwnAccount(token, user.uid));
        } catch (err) {
            setError(userFacingError(err, 'Could not confirm deletion. Try again.'));
        } finally {
            setConfirmPassword('');
            setBusy(false);
        }
    };
    const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base';
    const buttonClass = 'min-h-12 w-full rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60';
    return (
        <main className="min-h-screen bg-[#F7F8FC] px-5 py-10 text-[#0A2540]">
            <article className="mx-auto max-w-lg space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-9">
                <a className="text-sm font-bold text-[#4F46E5]" href="/delete-account">← PaperStack account deletion</a>
                <h1 className="text-3xl font-extrabold tracking-tight">Delete your PaperStack account</h1>
                {status ? (
                    <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
                        {status === 'complete'
                            ? 'Your PaperStack account has been closed.'
                            : 'Your deletion request has been accepted. Your account is closed and cleanup will retry automatically.'}
                    </p>
                ) : loading ? <p role="status">Checking your session...</p> : user ? (
                    <>
                        <p className="text-sm text-slate-600">You are signed in as <strong>{user.email || 'your account'}</strong>. Permanent deletion removes personal study data and profile information. Necessary payment and legal records may remain. Web renewals stop; cancel any store subscriptions separately if applicable.</p>
                        {deletionProvider(user) === 'password' && <label className="block text-sm font-medium">Current password<input type="password" autoComplete="current-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className={inputClass} /></label>}
                        <button type="button" className="min-h-12 w-full rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60" disabled={busy || (deletionProvider(user) === 'password' && !confirmPassword)} onClick={() => void confirm()}>{busy ? 'Checking...' : 'Verify identity and permanently delete'}</button>
                        <a className="block text-center text-sm font-semibold text-[#4F46E5]" href="/delete-account">Cancel</a>
                    </>
                ) : (
                    <>
                        <p className="text-sm text-slate-600">Sign in to your existing account to request deletion. You do not need the app or a completed study profile.</p>
                        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void signIn('password'); }}>
                            <label className="block text-sm font-medium">Email<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} className={inputClass} /></label>
                            <label className="block text-sm font-medium">Password<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} className={inputClass} /></label>
                            <button className={buttonClass} disabled={busy} type="submit">{busy ? 'Verifying...' : 'Sign in to existing account'}</button>
                        </form>
                        <button type="button" className="min-h-12 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold disabled:opacity-60" disabled={busy} onClick={() => void signIn('google')}>Continue with existing Google account</button>
                        <p className="text-xs leading-relaxed text-slate-600">Forgot your password? <a className="underline" href="/signin">Reset it on the sign-in page</a>, then return here. We never ask you to send a password to support.</p>
                    </>
                )}
                {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                <p className="border-t border-slate-200 pt-4 text-xs text-slate-600">See the <a className="underline" href="/privacy">Privacy Policy</a> for retention and contact information.</p>
            </article>
        </main>
    );
}
