import { lazy, Suspense, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { ExamReminderPrompt } from '@/app/components/ExamReminderPrompt';
import { PaymentStatusCard } from '@/app/components/PaymentStatusCard';
import { clearStoredGiftCode, giftCodeOk, rememberGiftCode } from '@/lib/growth';
import { canAskNotificationSoftPrompt } from '@/lib/notificationPrompt';
import { readReceipt, type ReceiptDetails } from '@/lib/receipt';
import { userFacingError } from '@/utils/userFacingError';
import { apiHeaders } from '@/lib/apiHeaders';

const PaymentReceipt = lazy(() => import('@/app/components/PaymentReceipt').then((module) => ({ default: module.PaymentReceipt })));

export function GiftRedeem() {
    const { code = '' } = useParams();
    const navigate = useNavigate();
    const { user, loading } = useAuth();
    const [phone, setPhone] = useState('');
    const [needPhone, setNeedPhone] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [receipt, setReceipt] = useState<ReceiptDetails | null>(null);
    const [askReminders, setAskReminders] = useState(false);
    const giftCode = code.trim().toLowerCase();

    const redeem = async (withPhone = false) => {
        if (!user || busy) return;
        setBusy(true);
        setError('');
        try {
            const idToken = await user.getIdToken();
            const response = await fetch('/api/growth', {
                method: 'POST',
                headers: await apiHeaders(idToken, true),
                body: JSON.stringify({
                    action: 'redeem',
                    code: giftCode,
                    phone: withPhone ? phone : '',
                }),
            });
            const payload = await response.json().catch(() => ({})) as {
                error?: string;
                reason?: string;
                success?: boolean;
                planName?: string;
                amount?: number;
                expiresAt?: string;
                reference?: string;
                method?: string;
                paidAt?: string;
            };
            if (!response.ok) {
                if (payload.reason === 'phone') setNeedPhone(true);
                throw new Error(payload.error || 'That gift link is not ready.');
            }
            clearStoredGiftCode();
            setReceipt(readReceipt(payload, giftCode));
            setDone(true);
        } catch (redeemError) {
            setError(userFacingError(redeemError, 'That gift link is not ready.'));
        } finally {
            setBusy(false);
        }
    };

    if (!giftCodeOk(giftCode)) {
        return (
            <div className="min-h-screen px-6 py-16 text-center">
                <h1 className="text-xl font-black text-foreground">That gift link is not ready.</h1>
            </div>
        );
    }

    if (loading) {
        return (
            <div role="status" aria-busy="true" className="min-h-screen px-6 py-16">
                <span className="sr-only">Loading gift</span>
                <div className="mx-auto max-w-sm space-y-4">
                    <span className="ps-skel h-8 w-48 mx-auto rounded-lg" />
                    <span className="ps-skel h-12 w-full rounded-2xl" />
                    <span className="ps-skel h-4 w-56 mx-auto rounded-md" />
                </div>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="min-h-screen px-6 py-16">
                <div className="mx-auto max-w-sm space-y-4 text-center">
                    <h1 className="text-2xl font-black text-foreground">Your Pro is ready</h1>
                    <button
                        type="button"
                        onClick={() => {
                            rememberGiftCode(giftCode);
                            navigate('/signin');
                        }}
                        className="h-12 w-full rounded-2xl bg-primary text-sm font-black text-primary-foreground"
                    >
                        Sign in
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            rememberGiftCode(giftCode);
                            navigate('/signup');
                        }}
                        className="h-12 w-full rounded-2xl bg-muted text-sm font-bold text-foreground"
                    >
                        Create account
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen px-6 py-16">
            <div className="mx-auto max-w-sm space-y-4 text-center">
                {!(done && receipt) && (
                    <h1 className="text-2xl font-black text-foreground">{done ? "You're on Pro" : 'Open your Pro'}</h1>
                )}
                {needPhone && !done && (
                    <input
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        inputMode="tel"
                        placeholder="Phone number on the gift"
                        className="h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm"
                    />
                )}
                {error && <p className="text-sm font-semibold text-red-500">{error}</p>}
                {done ? (
                    receipt ? (
                        <Suspense fallback={<PaymentStatusCard phase="done" />}>
                            <PaymentReceipt
                                details={receipt}
                                onStudy={() => navigate('/home')}
                                onSettled={() => {
                                    if (canAskNotificationSoftPrompt()) setAskReminders(true);
                                }}
                            />
                        </Suspense>
                    ) : (
                        <button type="button" onClick={() => navigate('/home')} className="h-12 w-full rounded-2xl bg-primary text-sm font-black text-primary-foreground">
                            Start studying
                        </button>
                    )
                ) : (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => void redeem(needPhone)}
                        className="h-12 w-full rounded-2xl bg-primary text-sm font-black text-primary-foreground disabled:opacity-60"
                    >
                        {busy ? 'Opening…' : 'Start Pro'}
                    </button>
                )}
            </div>
            <ExamReminderPrompt
                open={askReminders}
                userId={user?.uid || null}
                onClose={() => setAskReminders(false)}
            />
        </div>
    );
}
