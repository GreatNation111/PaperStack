import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, XCircle, Loader2, Crown } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { useAnalytics } from '@/app/hooks/useAnalytics';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';

type Status = 'verifying' | 'success' | 'gift' | 'sent' | 'error';

/**
 * Paystack redirects here after a user pays via the hosted checkout
 * (e.g. when the inline popup was closed mid‑payment, or on mobile
 * browsers that open the full‑page Paystack checkout).
 *
 * URL looks like: /payment/callback?trxref=REF&reference=REF
 *
 * The component grabs the reference, calls /api/paystack-verify, and
 * shows a success or error screen.
 */
export function PaymentCallback({ gift = false }: { gift?: boolean }) {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { user, loading } = useAuth();
    const { trackEvent } = useAnalytics();
    const trackRef = useRef(trackEvent);
    trackRef.current = trackEvent;
    const [status, setStatus] = useState<Status>('verifying');
    const [errorMessage, setErrorMessage] = useState('');
    const [giftUrl, setGiftUrl] = useState('');

    const reference = searchParams.get('trxref') || searchParams.get('reference') || '';

    useEffect(() => {
        if (loading) return;
        if (!reference) {
            if (gift && !user) {
                setStatus('gift');
                return;
            }
            const message = 'No payment reference found. If you just paid, go to Profile to check your Pro status.';
            setStatus('error');
            setErrorMessage(message);
            toast.error({ title: 'Payment not confirmed', description: message });
            return;
        }

        if (!user) {
            if (gift) setStatus('gift');
            else {
                setStatus('error');
                setErrorMessage('Sign in so we can confirm this payment.');
            }
            return;
        }

        let cancelled = false;

        const verify = async () => {
            try {
                const idToken = await user.getIdToken();
                const response = await fetch('/api/paystack-verify', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify({ reference }),
                });

                const text = await response.text();
                let payload: { success?: boolean; error?: string; giftSent?: boolean; giftUrl?: string; planName?: string } = {};
                try {
                    payload = text ? JSON.parse(text) : {};
                } catch {
                    // non‑JSON response
                }

                if (cancelled) return;

                if (response.ok && payload?.success) {
                    void trackRef.current('paid', { reason: gift || payload.giftSent ? 'gift' : 'general', plan_id: (payload as { planId?: string }).planId || '' });
                    if (payload.giftSent && payload.giftUrl) {
                        setGiftUrl(payload.giftUrl);
                        setStatus('sent');
                        toast.success({ title: 'Gift paid', description: 'Send them the link.' });
                    } else {
                        setStatus('success');
                        toast.success({ title: 'Pro is on', description: 'Your payment went through.' });
                    }
                } else {
                    const message = payload?.error ||
                        'We couldn\u2019t confirm your payment right now. If money left your account, Pro will activate automatically within a few minutes.';
                    void trackRef.current('failed', { reason: gift ? 'gift' : 'general', stage: 'verify' });
                    setStatus('error');
                    setErrorMessage(message);
                    toast.error({ title: 'Payment not confirmed', description: message });
                }
            } catch (err: any) {
                if (cancelled) return;
                const message = userFacingError(err, 'We could not confirm your payment right now. If money left your account, Pro will activate within a few minutes.');
                void trackRef.current('failed', { reason: gift ? 'gift' : 'general', stage: 'verify' });
                setStatus('error');
                setErrorMessage(message);
                toast.error({ title: 'Payment not confirmed', description: message });
            }
        };

        verify();

        return () => {
            cancelled = true;
        };
    }, [reference, user, loading, gift]);

    return (
        <div className="min-h-screen flex items-center justify-center px-6">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="w-full max-w-sm text-center"
            >
                {status === 'verifying' && (
                    <div className="space-y-4">
                        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                        </div>
                        <h2 className="text-xl font-black text-foreground">Confirming payment…</h2>
                        <p className="text-sm text-secondary font-medium">
                            Hold on while we verify your transaction with Paystack.
                        </p>
                    </div>
                )}

                {status === 'gift' && (
                    <div className="space-y-4">
                        <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto">
                            <Check className="w-8 h-8" strokeWidth={3} />
                        </div>
                        <h2 className="text-xl font-black text-foreground">Thanks for paying</h2>
                        <p className="text-sm text-secondary font-medium px-4">
                            If the payment went through, Pro will show on their account in a minute.
                        </p>
                        <button
                            onClick={() => navigate('/')}
                            className="w-full h-12 bg-muted text-foreground rounded-2xl font-bold text-xs uppercase tracking-[0.15em]"
                        >
                            Done
                        </button>
                    </div>
                )}

                {status === 'sent' && (
                    <div className="space-y-4">
                        <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto">
                            <Check className="w-8 h-8" strokeWidth={3} />
                        </div>
                        <h2 className="text-xl font-black text-foreground">Gift paid</h2>
                        <button
                            type="button"
                            onClick={() => {
                                const message = `I paid for your PaperStack Pro. Open this to start it: ${giftUrl}`;
                                window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
                            }}
                            className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]"
                        >
                            Send on WhatsApp
                        </button>
                    </div>
                )}

                {status === 'success' && (
                    <div className="space-y-4">
                        <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto">
                            <Check className="w-8 h-8" strokeWidth={3} />
                        </div>
                        <h2 className="text-xl font-black text-foreground">Pro is on 🎉</h2>
                        <p className="text-sm text-secondary font-medium px-4">
                            Your timetable, reminders, extra bookmarks, and offline saves are ready.
                        </p>
                        <div className="flex flex-col gap-3 pt-2">
                            <button
                                onClick={() => navigate('/timetable')}
                                className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-2"
                            >
                                <Crown className="w-4 h-4" />
                                Open my timetable
                            </button>
                            <button
                                onClick={() => navigate('/home')}
                                className="w-full h-12 bg-muted text-foreground rounded-2xl font-bold text-xs uppercase tracking-[0.15em]"
                            >
                                Go home
                            </button>
                        </div>
                    </div>
                )}

                {status === 'error' && (
                    <div className="space-y-4">
                        <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto">
                            <XCircle className="w-8 h-8" strokeWidth={2} />
                        </div>
                        <h2 className="text-xl font-black text-foreground">Something's off</h2>
                        <p className="text-sm text-secondary font-medium px-2">
                            {errorMessage}
                        </p>
                        <div className="flex flex-col gap-3 pt-2">
                            {user ? (
                                <button
                                    onClick={() => navigate('/premium')}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]"
                                >
                                    Back to Pro plans
                                </button>
                            ) : (
                                <button
                                    onClick={() => navigate('/signin')}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]"
                                >
                                    Sign in
                                </button>
                            )}
                            <button
                                onClick={() => navigate(user ? '/home' : '/')}
                                className="w-full h-12 bg-muted text-foreground rounded-2xl font-bold text-xs uppercase tracking-[0.15em]"
                            >
                                {user ? 'Go home' : 'Done'}
                            </button>
                        </div>
                    </div>
                )}
            </motion.div>
        </div>
    );
}
