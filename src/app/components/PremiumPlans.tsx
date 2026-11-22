import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { useAuth } from '@/app/context/AuthContext';
import { ProPaywall, type PaywallReason } from '@/app/components/ProPaywall';
import { getPremiumExpiryDate, hasSavedCard, usePricingConfig, useUserProfile } from '@/hooks/useData';
import { resumePaystackTransaction } from '@/lib/paystack';
import { defaultPlan, type PlanId } from '@/lib/pricingPlans';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';

function paywallReason(value: string | null): PaywallReason {
    if (value === 'stacky' || value === 'saves' || value === 'downloads') return value;
    return 'general';
}

export function PremiumPlans() {
    const { user } = useAuth();
    const { profile } = useUserProfile(user?.uid);
    const { pricingConfig, loading: pricingLoading, error: pricingError } = usePricingConfig();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [chosenPlanId, setChosenPlanId] = useState<PlanId | null>(null);
    const [autoRenew, setAutoRenew] = useState(false);
    const [isPaying, setIsPaying] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const paystackReady = Boolean(import.meta.env.VITE_PAYSTACK_PUBLIC_KEY);
    const expiryDate = getPremiumExpiryDate(profile);
    const isPremium = !!profile?.isPremium;
    const savedCard = hasSavedCard(profile);

    const selectedPlanId: PlanId = chosenPlanId && pricingConfig?.plans.some((plan) => plan.id === chosenPlanId)
        ? chosenPlanId
        : (pricingConfig ? defaultPlan(pricingConfig).id : 'semester');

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
        let payload: { success?: boolean; error?: string } = {};
        try {
            payload = text ? JSON.parse(text) : {};
        } catch {
            throw new Error('Payment went through, but Pro is not on yet. Refresh in a moment.');
        }
        if (!response.ok || !payload?.success) {
            throw new Error(payload?.error || 'Payment went through, but Pro is not on yet. Refresh in a moment.');
        }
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
                        await verifyPayment(transaction.reference, idToken);
                        setSuccess(true);
                        toast.success({ title: 'Pro is on', description: 'Your payment went through.' });
                    } catch (verifyError: unknown) {
                        const message = userFacingError(verifyError, 'Payment went through, but Pro is not on yet. Refresh in a moment.');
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
                    setError(message);
                    toast.error({ title: 'Payment failed', description: message });
                },
            });
        } catch (payError: unknown) {
            console.error('Paystack checkout error:', payError);
            const message = userFacingError(payError, 'Could not start payment.');
            setError(message);
            toast.error({ title: 'Payment failed', description: message });
            setIsPaying(false);
        }
    };

    return (
        <ProPaywall
            pricing={pricingConfig}
            loading={pricingLoading}
            loadError={pricingError || ''}
            reason={paywallReason(params.get('reason'))}
            selectedPlanId={selectedPlanId}
            onSelectPlan={setChosenPlanId}
            autoRenew={autoRenew}
            onAutoRenew={setAutoRenew}
            isPremium={isPremium}
            expiryLabel={expiryDate ? format(expiryDate, 'MMM d, yyyy') : null}
            savedCardLast4={savedCard ? profile?.paystackCardLast4 : undefined}
            payReady={paystackReady && Boolean(user)}
            paying={isPaying}
            success={success}
            payError={error}
            onPay={() => void handlePay()}
            onDone={() => navigate('/timetable')}
            onBack={() => navigate(-1)}
        />
    );
}
