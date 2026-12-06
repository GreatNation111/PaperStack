import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { useAuth } from '@/app/context/AuthContext';
import { ProPaywall } from '@/app/components/ProPaywall';
import { useAnalytics } from '@/app/hooks/useAnalytics';
import { getPremiumExpiryDate, hasSavedCard, usePricingConfig, useUserProfile } from '@/hooks/useData';
import { resumePaystackTransaction } from '@/lib/paystack';
import { giftAskText, parsePaywallReason, preferExamWeek } from '@/lib/paywall';
import { giftSendText } from '@/lib/growth';
import { fetchInvite, inviteMessage, nativeShare, openWhatsApp, type InviteLink } from '@/lib/growthClient';
import { InviteFriends } from '@/app/components/InviteFriends';
import { SocialProof } from '@/app/components/SocialProof';
import { planById, type PlanId } from '@/lib/pricingPlans';
import { readReceipt, type ReceiptDetails } from '@/lib/receipt';
import { canAskNotificationSoftPrompt } from '@/lib/notificationPrompt';
import { ExamReminderPrompt } from '@/app/components/ExamReminderPrompt';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';

export function PremiumPlans() {
    const { user } = useAuth();
    const { profile } = useUserProfile(user?.uid);
    const { pricingConfig, loading: pricingLoading, error: pricingError } = usePricingConfig();
    const { trackEvent } = useAnalytics();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const reason = parsePaywallReason(params.get('reason'));
    const [chosenPlanId, setChosenPlanId] = useState<PlanId | null>(null);
    const [nextExam, setNextExam] = useState<{ courseCode: string; daysAway: number } | null>(null);
    const [autoRenew, setAutoRenew] = useState(false);
    const [isPaying, setIsPaying] = useState(false);
    const [asking, setAsking] = useState(false);
    const [gifting, setGifting] = useState(false);
    const [giftOpen, setGiftOpen] = useState(false);
    const [giftRecipient, setGiftRecipient] = useState('');
    const [invite, setInvite] = useState<InviteLink | null>(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [receipt, setReceipt] = useState<ReceiptDetails | null>(null);
    const [giftPaid, setGiftPaid] = useState(false);
    const [askReminders, setAskReminders] = useState(false);
    const trackedReason = useRef<string | null>(null);
    const trackRef = useRef(trackEvent);
    trackRef.current = trackEvent;

    const paystackReady = Boolean(import.meta.env.VITE_PAYSTACK_PUBLIC_KEY);
    const expiryDate = getPremiumExpiryDate(profile);
    const isPremium = !!profile?.isPremium;
    const savedCard = hasSavedCard(profile);
    const examWeekFirst = preferExamWeek(nextExam?.daysAway);
    const fallbackPlanId: PlanId = examWeekFirst ? 'exam_week' : 'semester';
    const selectedPlanId: PlanId = chosenPlanId && pricingConfig?.plans.some((plan) => plan.id === chosenPlanId)
        ? chosenPlanId
        : (pricingConfig && planById(pricingConfig, fallbackPlanId) ? fallbackPlanId : 'semester');

    useEffect(() => {
        if (trackedReason.current === reason) return;
        trackedReason.current = reason;
        void trackRef.current('paywall_view', { reason });
    }, [reason]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        void user.getIdToken()
            .then((token) => fetchInvite(token))
            .then((next) => {
                if (!cancelled && next) setInvite(next);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [user]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        void (async () => {
            try {
                const idToken = await user.getIdToken();
                const response = await fetch('/api/next-exam', {
                    headers: { Authorization: `Bearer ${idToken}` },
                });
                if (!response.ok) return;
                const payload = await response.json() as { courseCode?: string | null; daysAway?: number | null };
                if (cancelled) return;
                if (typeof payload.courseCode === 'string' && typeof payload.daysAway === 'number') {
                    setNextExam({ courseCode: payload.courseCode, daysAway: payload.daysAway });
                }
            } catch {
                // The paywall still works without a countdown.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [user]);

    const verifyPayment = async (reference: string, idToken: string) => {
        const response = await fetch('/api/paystack-verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ reference }),
        });
        const text = await response.text();
        let payload: {
            success?: boolean;
            error?: string;
            giftSent?: boolean;
            giftUrl?: string;
            planName?: string;
            amount?: number;
            expiresAt?: string;
            reference?: string;
            method?: string | null;
            paidAt?: string;
        } = {};
        try {
            payload = text ? JSON.parse(text) : {};
        } catch {
            throw new Error('Payment went through, but Pro is not on yet. Refresh in a moment.');
        }
        if (!response.ok || !payload?.success) {
            throw new Error(payload?.error || 'Payment went through, but Pro is not on yet. Refresh in a moment.');
        }
        return payload;
    };

    const selectPlan = (planId: PlanId) => {
        setChosenPlanId(planId);
        void trackRef.current('plan_select', { reason, plan_id: planId });
    };

    const handlePay = async () => {
        if (!user || isPaying || !pricingConfig) return;
        const plan = pricingConfig.plans.find((item) => item.id === selectedPlanId);
        if (!plan) return;
        setError('');
        setIsPaying(true);

        try {
            if (!paystackReady) {
                throw new Error('Payments are being set up. Please try again in a bit.');
            }

            const idToken = await user.getIdToken();
            const initResponse = await fetch('/api/paystack-initialize', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ planId: plan.id, autoRenew }),
            });
            const initText = await initResponse.text();
            let initPayload: { accessCode?: string; reference?: string; error?: string; amount?: number } = {};
            try {
                initPayload = initText ? JSON.parse(initText) : {};
            } catch {
                throw new Error('Could not open checkout. Restart the app with npm run dev and try again.');
            }
            if (!initResponse.ok || !initPayload?.accessCode) {
                throw new Error(initPayload?.error || 'Could not open checkout.');
            }
            if (typeof initPayload.amount === 'number' && initPayload.amount !== plan.amount) {
                throw new Error('The price changed. Refresh and try again.');
            }

            void trackRef.current('checkout_open', { reason, plan_id: plan.id });

            const recordCheckoutLifecycleEvent = (clientEvent: 'cancelled' | 'error') => {
                if (!initPayload.reference) return;
                void fetch('/api/paystack-verify', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify({
                        reference: initPayload.reference,
                        clientEvent,
                    }),
                }).catch(() => {});
            };

            await resumePaystackTransaction(initPayload.accessCode, {
                onSuccess: async (transaction) => {
                    try {
                        const confirmed = await verifyPayment(transaction.reference, idToken);
                        void trackRef.current('paid', { reason, plan_id: plan.id });
                        if (confirmed.giftSent && confirmed.giftUrl) {
                            const message = giftSendText(confirmed.planName || plan.name, confirmed.giftUrl);
                            openWhatsApp(message);
                            setReceipt(null);
                            setGiftPaid(true);
                            toast.success({ title: 'Gift paid', description: 'Send them the WhatsApp message.' });
                        } else {
                            setGiftPaid(false);
                            setReceipt(readReceipt(confirmed, transaction.reference));
                            toast.success({ title: 'Pro is on', description: 'Your payment went through.' });
                        }
                        setSuccess(true);
                    } catch (verifyError: unknown) {
                        const message = userFacingError(verifyError, 'Payment went through, but Pro is not on yet. Refresh in a moment.');
                        void trackRef.current('failed', { reason, plan_id: plan.id, stage: 'verify' });
                        setError(message);
                        toast.error({ title: 'Payment not confirmed', description: message });
                    } finally {
                        setIsPaying(false);
                    }
                },
                onCancel: () => {
                    recordCheckoutLifecycleEvent('cancelled');
                    setIsPaying(false);
                    setError('Checkout closed. Nothing was charged.');
                    toast.info({ title: 'Checkout closed', description: 'Nothing was charged.' });
                },
                onError: (paystackError) => {
                    recordCheckoutLifecycleEvent('error');
                    setIsPaying(false);
                    const message = userFacingError(paystackError, 'Checkout could not finish.');
                    void trackRef.current('failed', { reason, plan_id: plan.id, stage: 'checkout' });
                    setError(message);
                    toast.error({ title: 'Payment failed', description: message });
                },
            });
        } catch (payError: unknown) {
            console.error('Paystack checkout error:', payError);
            const message = userFacingError(payError, 'Could not start payment.');
            void trackRef.current('failed', { reason, plan_id: plan.id, stage: 'start' });
            setError(message);
            toast.error({ title: 'Payment failed', description: message });
            setIsPaying(false);
        }
    };

    const handleAskSomeone = async () => {
        if (!user || asking || isPaying || !pricingConfig) return;
        const plan = pricingConfig.plans.find((item) => item.id === selectedPlanId);
        if (!plan) return;
        setError('');
        setAsking(true);
        try {
            if (!paystackReady) {
                throw new Error('Payments are being set up. Please try again in a bit.');
            }
            const idToken = await user.getIdToken();
            const response = await fetch('/api/paystack-gift', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ planId: plan.id }),
            });
            const text = await response.text();
            let payload: { url?: string; amount?: number; error?: string } = {};
            try {
                payload = text ? JSON.parse(text) : {};
            } catch {
                throw new Error('Could not make a pay link.');
            }
            if (!response.ok || !payload.url) {
                throw new Error(payload.error || 'Could not make a pay link.');
            }
            if (typeof payload.amount === 'number' && payload.amount !== plan.amount) {
                throw new Error('The price changed. Refresh and try again.');
            }
            const message = giftAskText(plan.name, plan.amount, payload.url);
            window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
        } catch (askError: unknown) {
            const message = userFacingError(askError, 'Could not make a pay link.');
            setError(message);
            toast.error({ title: 'Could not open WhatsApp', description: message });
        } finally {
            setAsking(false);
        }
    };

    const handleGift = async (recipient: string) => {
        if (!user || gifting || isPaying || !pricingConfig) return;
        const plan = pricingConfig.plans.find((item) => item.id === selectedPlanId);
        if (!plan) return;
        setError('');
        setGifting(true);
        try {
            if (!paystackReady) throw new Error('Payments are being set up. Please try again in a bit.');
            const idToken = await user.getIdToken();
            const initResponse = await fetch('/api/paystack-initialize', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ planId: plan.id, giftSend: true, recipient }),
            });
            const initPayload = await initResponse.json().catch(() => ({})) as { accessCode?: string; error?: string; amount?: number };
            if (!initResponse.ok || !initPayload.accessCode) {
                throw new Error(initPayload.error || 'Could not open checkout.');
            }
            if (typeof initPayload.amount === 'number' && initPayload.amount !== plan.amount) {
                throw new Error('The price changed. Refresh and try again.');
            }
            await resumePaystackTransaction(initPayload.accessCode, {
                onSuccess: async (transaction) => {
                    try {
                        const confirmed = await verifyPayment(transaction.reference, idToken);
                        if (confirmed.giftUrl) openWhatsApp(giftSendText(plan.name, confirmed.giftUrl));
                        setReceipt(null);
                        setGiftPaid(true);
                        setSuccess(true);
                        toast.success({ title: 'Gift paid', description: 'Send them the WhatsApp message.' });
                    } catch (verifyError: unknown) {
                        const message = userFacingError(verifyError, 'Payment went through, but the gift is not ready yet.');
                        setError(message);
                    } finally {
                        setGifting(false);
                    }
                },
                onCancel: () => {
                    setGifting(false);
                    setError('Checkout closed. Nothing was charged.');
                },
                onError: (paystackError) => {
                    setGifting(false);
                    setError(userFacingError(paystackError, 'Checkout could not finish.'));
                },
            });
        } catch (giftError: unknown) {
            setGifting(false);
            setError(userFacingError(giftError, 'Could not start the gift.'));
        }
    };

    const inviteRow = invite ? (
        <InviteFriends
            joined={invite.joined}
            code={invite.code}
            pro={isPremium}
            onWhatsApp={() => openWhatsApp(inviteMessage(invite.url))}
            onShare={typeof navigator.share === 'function' ? () => void nativeShare('PaperStack', inviteMessage(invite.url), invite.url) : null}
        />
    ) : null;

    const giftRow = (
        <div className="mt-3 space-y-2">
            {giftOpen ? (
                <div className="flex gap-2">
                    <input
                        value={giftRecipient}
                        onChange={(event) => setGiftRecipient(event.target.value)}
                        placeholder="Email, phone, or leave blank"
                        className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-background px-3 text-sm"
                    />
                    <button
                        type="button"
                        disabled={gifting || isPaying || !paystackReady}
                        onClick={() => void handleGift(giftRecipient)}
                        className="h-12 shrink-0 rounded-2xl bg-foreground px-4 text-xs font-black uppercase tracking-wider text-background disabled:opacity-50"
                    >
                        {gifting ? '…' : 'Pay'}
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    disabled={gifting || isPaying || !paystackReady}
                    onClick={() => setGiftOpen(true)}
                    className="h-12 w-full rounded-2xl border border-border text-xs font-bold uppercase tracking-[0.15em] text-foreground disabled:opacity-50"
                >
                    Gift this plan
                </button>
            )}
            {inviteRow}
        </div>
    );

    return (
        <>
        <ProPaywall
            pricing={pricingConfig}
            loading={pricingLoading}
            loadError={pricingError || ''}
            reason={reason}
            nextExam={nextExam}
            selectedPlanId={selectedPlanId}
            onSelectPlan={selectPlan}
            autoRenew={autoRenew}
            onAutoRenew={setAutoRenew}
            isPremium={isPremium}
            expiryLabel={expiryDate ? format(expiryDate, 'MMM d, yyyy') : null}
            savedCardLast4={savedCard ? profile?.paystackCardLast4 : undefined}
            payReady={paystackReady && Boolean(user)}
            paying={isPaying}
            success={success}
            receipt={receipt}
            giftPaid={giftPaid}
            onReceiptSettled={() => {
                if (canAskNotificationSoftPrompt()) setAskReminders(true);
            }}
            payError={error}
            onPay={() => void handlePay()}
            onAskSomeone={() => void handleAskSomeone()}
            askingSomeone={asking}
            onDone={() => navigate('/home')}
            onBack={() => navigate(-1)}
            proof={<SocialProof />}
            extra={giftRow}
        />
        <ExamReminderPrompt
            open={askReminders}
            userId={user?.uid || null}
            onClose={() => setAskReminders(false)}
        />
        </>
    );
}
