import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Crown, Check, Loader2, Minus } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { formatNaira, getPremiumExpiryDate, hasSavedCard, usePricingConfig, useUserProfile } from '@/hooks/useData';
import { useNavigate } from 'react-router-dom';
import { resumePaystackTransaction } from '@/lib/paystack';
import { format } from 'date-fns';

type PlanValue = { kind: 'yes' } | { kind: 'no' } | { kind: 'text'; text: string };

const comparisonRows: { feature: string; free: PlanValue; pro: PlanValue }[] = [
    { feature: 'Past questions', free: { kind: 'yes' }, pro: { kind: 'yes' } },
    { feature: 'Exam timetable', free: { kind: 'no' }, pro: { kind: 'text', text: 'Your exam days' } },
    { feature: 'Exam-morning reminder', free: { kind: 'no' }, pro: { kind: 'yes' } },
    { feature: 'Repeated questions', free: { kind: 'no' }, pro: { kind: 'yes' } },
    { feature: 'Saved courses', free: { kind: 'text', text: '3' }, pro: { kind: 'text', text: 'Unlimited' } },
    { feature: 'Offline paper saves', free: { kind: 'text', text: '3' }, pro: { kind: 'text', text: 'Unlimited' } },
];

function PlanCell({ value, emphasize }: { value: PlanValue; emphasize?: boolean }) {
    if (value.kind === 'yes') {
        return (
            <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${emphasize ? 'bg-primary text-primary-foreground' : 'bg-muted text-secondary'}`}>
                <Check className="w-4 h-4" strokeWidth={3} />
            </span>
        );
    }
    if (value.kind === 'no') {
        return <Minus className="w-5 h-5 text-secondary/35 mx-auto" strokeWidth={2.5} />;
    }
    return (
        <span className={`text-xs font-bold ${emphasize ? 'text-primary' : 'text-secondary'}`}>
            {value.text}
        </span>
    );
}

export function PremiumPlans() {
    const { user } = useAuth();
    const { profile } = useUserProfile(user?.uid);
    const { pricingConfig, loading: pricingLoading } = usePricingConfig();
    const navigate = useNavigate();
    const [autoRenew, setAutoRenew] = useState(false);
    const [isPaying, setIsPaying] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const paystackReady = Boolean(import.meta.env.VITE_PAYSTACK_PUBLIC_KEY);
    const expiryDate = getPremiumExpiryDate(profile);
    const isPremium = !!profile?.isPremium;
    const savedCard = hasSavedCard(profile);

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
        if (!user || isPaying) return;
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
                body: JSON.stringify({ autoRenew }),
            });
            const initText = await initResponse.text();
            let initPayload: { accessCode?: string; error?: string } = {};
            try {
                initPayload = initText ? JSON.parse(initText) : {};
            } catch {
                throw new Error('Could not open checkout. Restart the app with npm run dev and try again.');
            }
            if (!initResponse.ok || !initPayload?.accessCode) {
                throw new Error(initPayload?.error || 'Could not open checkout.');
            }

            await resumePaystackTransaction(initPayload.accessCode, {
                onSuccess: async (transaction) => {
                    try {
                        await verifyPayment(transaction.reference, idToken);
                        setSuccess(true);
                    } catch (verifyError: any) {
                        setError(verifyError?.message || 'Payment went through, but Pro is not on yet. Refresh in a moment.');
                    } finally {
                        setIsPaying(false);
                    }
                },
                onCancel: () => {
                    setIsPaying(false);
                    setError('Checkout closed. Nothing was charged.');
                },
                onError: (paystackError) => {
                    setIsPaying(false);
                    setError(paystackError?.message || 'Checkout could not finish.');
                },
            });
        } catch (payError: any) {
            console.error('Paystack checkout error:', payError);
            setError(payError?.message || 'Could not start payment.');
            setIsPaying(false);
        }
    };

    return (
        <div className="min-h-screen pb-12">
            <div className="px-6 py-8 flex items-center gap-4 border-b border-border sticky top-0 bg-background/80 backdrop-blur-md z-30">
                <button onClick={() => navigate(-1)} className="p-2 -ml-2 hover:bg-muted rounded-full transition-colors">
                    <ArrowLeft className="w-6 h-6 text-foreground" strokeWidth={2.5} />
                </button>
                <h1 className="text-xl font-black text-foreground uppercase tracking-widest">PaperStack Pro</h1>
            </div>

            <div className="px-5 py-8 max-w-xl mx-auto">
                <div className="mb-8">
                    <h2 className="text-3xl font-black text-foreground tracking-tight mb-3">
                        Walk into exams knowing the day, the paper, and what usually repeats.
                    </h2>
                    <p className="text-secondary text-sm font-medium leading-relaxed">
                        Free still has past questions. Pro is the extra that stops you missing a paper or cramming the wrong topics.
                    </p>
                </div>

                <div className="rounded-[1.75rem] border border-border overflow-hidden bg-card mb-8">
                    <div className="grid grid-cols-[minmax(0,1.3fr)_0.85fr_1fr] items-end px-4 pt-5 pb-4 gap-2">
                        <div className="text-[11px] font-bold text-secondary uppercase tracking-widest pb-1">What you get</div>
                        <div className="text-center pb-1">
                            <div className="text-[11px] font-bold text-secondary uppercase tracking-widest">Free</div>
                        </div>
                        <div className="text-center">
                            <div className="rounded-2xl bg-primary text-primary-foreground px-3 py-2 shadow-lg shadow-primary/20">
                                <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-widest">
                                    <Crown className="w-3.5 h-3.5" />
                                    Pro
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="divide-y divide-border/70">
                        {comparisonRows.map((row) => (
                            <div key={row.feature} className="grid grid-cols-[minmax(0,1.3fr)_0.85fr_1fr] items-center px-4 py-3.5 gap-2">
                                <div className="text-sm font-semibold text-foreground leading-snug pr-2">{row.feature}</div>
                                <div className="flex justify-center">
                                    <PlanCell value={row.free} />
                                </div>
                                <div className="flex justify-center bg-primary/5 -my-3.5 py-3.5">
                                    <PlanCell value={row.pro} emphasize />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="bg-card border border-border rounded-[1.75rem] p-6 shadow-sm">
                    <AnimatePresence mode="wait">
                        {pricingLoading ? (
                            <motion.div key="loading" className="py-8 flex justify-center">
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            </motion.div>
                        ) : success ? (
                            <motion.div key="thanks" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                                <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Check className="w-8 h-8" strokeWidth={3} />
                                </div>
                                <h4 className="text-xl font-black text-foreground mb-2">Pro is on</h4>
                                <p className="text-secondary text-sm font-medium px-4 mb-6">
                                    Your timetable, reminders, extra bookmarks, and offline saves are ready.
                                </p>
                                <button
                                    onClick={() => navigate('/timetable')}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]"
                                >
                                    Open my timetable
                                </button>
                            </motion.div>
                        ) : (
                            <motion.div key="pay" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                                <div className="text-center mb-5">
                                    <div className="text-4xl font-black text-foreground">{formatNaira(pricingConfig.amount)}</div>
                                    <div className="text-xs font-bold text-secondary uppercase tracking-widest mt-2">for 3 months</div>
                                    <p className="text-xs text-secondary font-medium mt-3 leading-relaxed px-2">
                                        Paystack may add a small transaction fee at checkout. The amount you confirm there can be a little higher than this price.
                                    </p>
                                </div>
                                <p className="text-secondary text-sm font-medium leading-relaxed mb-5 text-center">
                                    {isPremium && expiryDate
                                        ? `Pro is active until ${format(expiryDate, 'MMM d, yyyy')}. Pay now to add another 3 months.`
                                        : 'One payment. Your exam days, reminders, and extra saves stay on until the next semester.'}
                                </p>

                                <label className="flex items-start gap-3 mb-5 bg-muted/30 border border-border rounded-2xl p-4">
                                    <input
                                        type="checkbox"
                                        checked={autoRenew}
                                        onChange={(e) => setAutoRenew(e.target.checked)}
                                        className="mt-1"
                                    />
                                    <span className="text-xs text-secondary font-medium leading-relaxed">
                                        Renew automatically every 3 months. You can turn this off in Profile. Works when you pay with a card.
                                    </span>
                                </label>

                                {savedCard && (
                                    <p className="text-xs text-secondary font-medium mb-4">
                                        A card ending in {profile?.paystackCardLast4} is already saved for renewals.
                                    </p>
                                )}

                                {error && <p className="text-red-500 text-xs font-bold mb-4">{error}</p>}

                                {!paystackReady && (
                                    <p className="text-amber-600 text-xs font-bold mb-4">
                                        Payments are not live in this environment yet.
                                    </p>
                                )}

                                <button
                                    disabled={isPaying || !user}
                                    onClick={handlePay}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {isPaying ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crown className="w-4 h-4" />}
                                    {isPremium ? `Add 3 months · ${formatNaira(pricingConfig.amount)}` : `Get Pro · ${formatNaira(pricingConfig.amount)}`}
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <p className="text-xs text-secondary/70 text-center mt-8 leading-relaxed px-4">
                    Pay securely with Paystack. Pro lasts 3 months from the day you pay. Manage or renew anytime from Profile. Paystack charges may be included in the final amount.
                </p>
            </div>
        </div>
    );
}
