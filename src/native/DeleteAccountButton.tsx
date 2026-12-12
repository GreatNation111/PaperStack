import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { confirmHaptic } from './haptics';
import { deleteOwnAccount } from './deleteAccount';
import { userFacingError } from '@/utils/userFacingError';

const HOLD_MS = 1600;

/**
 * Hold-to-confirm account deletion. Shown on web and native.
 * The server deletes the Auth user and Firestore profile. If that call fails,
 * the profile is flagged so the deletion can be finished.
 */
export function DeleteAccountButton() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [progress, setProgress] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const holding = useRef(false);

    const reset = () => setProgress(0);

    const startHold = () => {
        if (busy || holding.current) return;
        holding.current = true;
        const started = Date.now();
        const tick = window.setInterval(() => {
            const next = Math.min(1, (Date.now() - started) / HOLD_MS);
            setProgress(next);
            if (next >= 1) {
                window.clearInterval(tick);
                void confirm();
            }
        }, 30);
        const stop = () => {
            holding.current = false;
            window.clearInterval(tick);
            window.removeEventListener('pointerup', stop);
            window.removeEventListener('pointercancel', stop);
            setProgress((current) => (current >= 1 ? current : 0));
        };
        window.addEventListener('pointerup', stop);
        window.addEventListener('pointercancel', stop);
    };

    const confirm = async () => {
        if (!user || busy) return;
        setBusy(true);
        setError('');
        try {
            await confirmHaptic();
            const token = await user.getIdToken();
            await deleteOwnAccount(token, user.uid);
            navigate('/welcome', { replace: true });
        } catch (deleteError) {
            setError(userFacingError(deleteError, 'Could not delete the account.'));
            reset();
            setBusy(false);
        }
    };

    if (!user) return null;

    return (
        <div className="w-full">
            {!open ? (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="w-full bg-card border border-destructive/20 rounded-xl p-4 text-center font-medium text-destructive hover:bg-destructive/5 transition-all"
                >
                    Delete account
                </button>
            ) : (
                <div className="bg-card border border-destructive/30 rounded-xl p-4">
                    <p className="text-sm font-semibold text-foreground">Delete this account?</p>
                    <p className="mt-1 text-xs leading-relaxed text-secondary">
                        This removes your PaperStack login and the profile stored for this account. Past questions you uploaded for everyone stay up. Hold the button to confirm.
                    </p>
                    {error && <p className="mt-2 text-xs font-medium text-destructive" role="alert">{error}</p>}
                    <button
                        type="button"
                        disabled={busy}
                        onPointerDown={startHold}
                        className="relative mt-3 h-12 w-full overflow-hidden rounded-xl bg-destructive/15 text-sm font-bold text-destructive disabled:opacity-60"
                    >
                        <span
                            className="absolute inset-y-0 left-0 bg-destructive/30"
                            style={{ width: `${Math.round(progress * 100)}%` }}
                        />
                        <span className="relative">{busy ? 'Deleting…' : 'Hold to delete'}</span>
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                            setOpen(false);
                            reset();
                            setError('');
                        }}
                        className="mt-2 w-full py-2 text-xs font-semibold text-secondary"
                    >
                        Cancel
                    </button>
                </div>
            )}
        </div>
    );
}
