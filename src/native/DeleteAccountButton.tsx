import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { confirmHaptic } from './haptics';
import { deleteOwnAccount } from './deleteAccount';
import { userFacingError } from '@/utils/userFacingError';
import { SpringSheet } from '@/app/components/settings/SpringSheet';
import { SettingsRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';
import { Pressable } from '@/app/components/ui/pressable';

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
        <>
            <SettingsRow
                tone="destructive"
                icon={<Trash2 className={settingsIconClass} strokeWidth={SETTINGS_STROKE} />}
                title="Delete account"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(true)}
            />
            <SpringSheet
                open={open}
                onClose={() => {
                    if (busy) return;
                    setOpen(false);
                    reset();
                    setError('');
                }}
                title="Delete account"
                description="Hold to confirm account deletion"
            >
                <h2 className="text-base font-semibold text-foreground">Delete this account?</h2>
                <p className="mt-1 text-sm leading-5 text-secondary">
                    This removes your PaperStack login and the profile stored for this account. Past questions you uploaded stay up. Hold the button to confirm.
                </p>
                {error ? <p className="mt-2 text-sm font-medium text-destructive" role="alert">{error}</p> : null}
                <button
                    type="button"
                    disabled={busy}
                    onPointerDown={startHold}
                    className="relative mt-4 h-12 w-full overflow-hidden rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-60"
                >
                    <span
                        className="absolute inset-y-0 left-0 bg-black/15"
                        style={{ width: `${Math.round(progress * 100)}%` }}
                    />
                    <span className="relative">{busy ? 'Deleting…' : 'Hold to delete'}</span>
                </button>
                <Pressable
                    disabled={busy}
                    onClick={() => {
                        setOpen(false);
                        reset();
                        setError('');
                    }}
                    className="mt-2 h-11 w-full rounded-2xl text-sm font-semibold text-secondary"
                >
                    Cancel
                </Pressable>
            </SpringSheet>
        </>
    );
}
