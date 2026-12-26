import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { confirmHaptic } from './haptics';
import { deleteOwnAccount, deletionProvider, reauthenticateForDeletion } from './deleteAccount';
import { toast } from '@/lib/toast';
import { userFacingError } from '@/utils/userFacingError';
import { SpringSheet } from '@/app/components/settings/SpringSheet';
import { SettingsRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';
import { Pressable } from '@/app/components/ui/pressable';

/** Explicit confirmation and recent authentication; keyboard- and touch-accessible. */
export function DeleteAccountButton() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [password, setPassword] = useState('');

    const confirm = async () => {
        if (!user || busy) return;
        setBusy(true);
        setError('');
        try {
            await confirmHaptic();
            const token = await reauthenticateForDeletion(user, password);
            const status = await deleteOwnAccount(token, user.uid);
            toast.success(status === 'complete' ? 'Your PaperStack account has been closed.' : 'Deletion request accepted. Cleanup will be completed automatically.');
            navigate('/welcome', { replace: true });
        } catch (deleteError) {
            setError(userFacingError(deleteError, 'Could not delete the account.'));
            setPassword('');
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
                    setPassword('');
                    setError('');
                }}
                title="Delete account"
                description="Verify and confirm permanent account deletion"
            >
                <h2 className="text-base font-semibold text-foreground">Delete this account?</h2>
                <p className="mt-1 text-sm leading-5 text-secondary">
                    This permanently closes your PaperStack account. We remove personal study data and profile photos, retain lawfully shared papers and necessary payment or legal records, and stop future PaperStack web renewals. Apple or Google Play subscriptions must be cancelled separately. You will verify your identity before submitting.
                </p>
                {error ? <p className="mt-2 text-sm font-medium text-destructive" role="alert">{error}</p> : null}
                {deletionProvider(user) === 'password' && (
                    <label className="block mt-4 text-sm font-medium">
                        Current password
                        <input type="password" autoComplete="current-password" value={password}
                            onChange={event => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-base" />
                    </label>
                )}
                <button type="button" disabled={busy || (deletionProvider(user) === 'password' && !password)}
                    onClick={() => void confirm()}
                    className="mt-4 h-12 w-full rounded-2xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-60">
                    {busy ? 'Verifying and deleting…' : 'Verify and delete account'}
                </button>
                <Pressable
                    disabled={busy}
                    onClick={() => {
                        setOpen(false);
                        setPassword('');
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
