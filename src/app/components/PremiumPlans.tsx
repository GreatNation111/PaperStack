import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Crown, Check, Loader2, Minus } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { formatNaira, getPremiumExpiryDate, hasSavedCard, usePricingConfig, useUserProfile } from '@/hooks/useData';
import { useNavigate } from 'react-router-dom';
import { resumePaystackTransaction } from '@/lib/paystack';
import { format } from 'date-fns';
import { userFacingError } from '@/utils/userFacingError';
import { toast } from '@/lib/toast';

type PlanValue = { kind: 'yes' } | { kind: 'no' } | { kind: 'text'; text: string };

const comparisonRows: { feature: string; description: string; free: PlanValue; pro: PlanValue }[] = [
    {
        feature: 'Past questions',
        description: 'The organized question library',
        free: { kind: 'yes' },
        pro: { kind: 'yes' },
    },
    {
        feature: 'Your exam schedule',
        description: 'Tell PaperStack your dept & level — it organizes your exam days',
        free: { kind: 'no' },
        pro: { kind: 'text', text: 'Personalized' },
    },
    {
        feature: 'Exam-morning reminder',
        description: "You don't have to remember to check. PaperStack reminds you",
        free: { kind: 'no' },
        pro: { kind: 'yes' },
    },
    {
        feature: 'Repeated questions',
        description: 'Questions that keep appearing across past papers, with source history',
        free: { kind: 'text', text: 'Preview' },
        pro: { kind: 'text', text: 'Full groups' },
    },
    {
        feature: 'Saved courses',
        description: 'Keep every course you need close by all semester',
        free: { kind: 'text', text: '3' },
        pro: { kind: 'text', text: 'Unlimited' },
    },
    {
        feature: 'Offline papers',
        description: 'Save papers for when your connection is unreliable',
        free: { kind: 'text', text: '3' },
        pro: { kind: 'text', text: 'Unlimited' },
    },
    {
        feature: 'CGPA & GPA calculator',
        description: 'Calculate your CGPA from semester GPAs or course grades',
        free: { kind: 'yes' },
        pro: { kind: 'yes' },
    },
    {
        feature: 'Saved academic records',
        description: 'Save semester results, track GPA progress, and monitor carryover courses',
        free: { kind: 'no' },
        pro: { kind: 'yes' },
    },
    {
        feature: 'Target GPA & score planner',
        description: 'Plan the semester GPA, course grades, and exam scores you need',
        free: { kind: 'text', text: '3 / month' },
        pro: { kind: 'text', text: 'Unlimited' },
    },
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
    const { pricingConfig, loading: pricingLoading, error: pricingError } = usePricingConfig();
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
            let initPayload: { accessCode?: string; reference?: string; error?: string } = {};
            try {
                initPayload = initText ? JSON.parse(initText) : {};
            } catch {
                throw new Error('Could not open checkout. Restart the app with npm run dev and try again.');
            }
            if (!initResponse.ok || !initPayload?.accessCode) {
                throw new Error(initPayload?.error || 'Could not open checkout.');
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
                    } catch (verifyError: any) {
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
        } catch (payError: any) {
            console.error('Paystack checkout error:', payError);
            const message = userFacingError(payError, 'Could not start payment.');
            setError(message);
            toast.error({ title: 'Payment failed', description: message });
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
                {/* Hero */}
                <div className="mb-8">
                    <p className="text-[11px] font-black text-primary uppercase tracking-[0.25em] mb-3">Semester Pass</p>
                    <h2 className="text-3xl font-black text-foreground tracking-tight mb-4 leading-tight">
                        Free gives you the papers.<br />Pro helps you prepare around them.
                    </h2>
                    <p className="text-secondary text-sm font-medium leading-relaxed">
                        PaperStack already puts every past question in one organized place. Pro goes one step further — it keeps track of your exam days, reminds you when they arrive, and surfaces the questions most worth revising.
                    </p>
                </div>

                {/* What Pro actually feels like — three value anchors */}
                <div className="grid grid-cols-1 gap-3 mb-8">
                    {[
                        {
                            icon: '🗓',
                            title: 'Your exams, organized',
                            body: 'Tell PaperStack your department and level. It pulls up your relevant timetable and shows exactly what you have coming up.',
                        },
                        {
                            icon: '⏰',
                            title: 'No surprises on exam day',
                            body: 'PaperStack sends you a reminder the morning of each exam. You don\'t have to remember to check.',
                        },
                        {
                            icon: '🔁',
                            title: 'Questions worth revising',
                            body: 'See which topics and questions have appeared repeatedly across past papers. Pattern recognition, not prediction.',
                        },
                        {
                            icon: '🎓',
                            title: 'Your 100L–400L transcript & CGPA standing',
                            body: 'Save every semester permanently, track how close you are to First Class or 2:1, monitor carryovers, and run unlimited CGPA target plans.',
                        },
                    ].map((card) => (
                        <div key={card.title} className="flex items-start gap-4 bg-card border border-border rounded-2xl p-4">
                            <span className="text-2xl flex-shrink-0 mt-0.5">{card.icon}</span>
                            <div>
                                <p className="text-sm font-bold text-foreground mb-1">{card.title}</p>
                                <p className="text-xs text-secondary leading-relaxed">{card.body}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Comparison Table */}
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
                                <div className="pr-2">
                                    <div className="text-sm font-semibold text-foreground leading-snug">{row.feature}</div>
                                    <div className="text-[10px] text-secondary/70 mt-0.5 leading-snug hidden sm:block">{row.description}</div>
                                </div>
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

                {/* Payment Card */}
                <div className="bg-card border border-border rounded-[1.75rem] p-6 shadow-sm">
                    <AnimatePresence mode="wait">
                        {pricingLoading ? (
                            <motion.div key="loading" className="py-8 flex justify-center">
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            </motion.div>
                        ) : pricingError || !pricingConfig ? (
                            <motion.div key="unavailable" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 text-center">
                                <h4 className="text-lg font-black text-foreground">Pro is temporarily unavailable</h4>
                                <p className="mt-2 text-sm font-medium leading-relaxed text-secondary">{pricingError || 'Please try again shortly.'}</p>
                            </motion.div>
                        ) : success ? (
                            <motion.div key="thanks" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                                <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Check className="w-8 h-8" strokeWidth={3} />
                                </div>
                                <h4 className="text-xl font-black text-foreground mb-2">Pro is on</h4>
                                <p className="text-secondary text-sm font-medium px-4 mb-6">
                                    Your timetable, exam reminders, repeated questions, and unlimited saves are ready.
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
                                <div className="text-center mb-2">
                                    <div className="text-4xl font-black text-foreground">{formatNaira(pricingConfig.amount)}</div>
                                    <div className="text-xs font-bold text-secondary uppercase tracking-widest mt-1">for the full semester · 3 months</div>
                                </div>

                                <p className="text-secondary text-sm font-medium leading-relaxed mb-5 text-center">
                                    {isPremium && expiryDate
                                        ? `Pro is active until ${format(expiryDate, 'MMM d, yyyy')}. Pay now to extend by another semester.`
                                        : 'One payment. Your exam schedule, reminders, and extra saves stay active for the entire semester.'}
                                </p>

                                <label className="flex items-start gap-3 mb-5 bg-muted/30 border border-border rounded-2xl p-4">
                                    <input
                                        type="checkbox"
                                        checked={autoRenew}
                                        onChange={(e) => setAutoRenew(e.target.checked)}
                                        className="mt-1"
                                    />
                                    <span className="text-xs text-secondary font-medium leading-relaxed">
                                        Renew automatically each semester. You can turn this off anytime from Profile. Requires a saved card.
                                    </span>
                                </label>

                                {savedCard && (
                                    <p className="text-xs text-secondary font-medium mb-4">
                                        A card ending in {profile?.paystackCardLast4} is saved for renewals.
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
                                    {isPremium ? `Extend Pro · ${formatNaira(pricingConfig.amount)}` : `Get Pro · ${formatNaira(pricingConfig.amount)}`}
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <p className="text-xs text-secondary/70 text-center mt-8 leading-relaxed px-4">
                    Paid securely through Paystack. Pro covers 3 months from the day you pay — a full semester. Manage or renew anytime from Profile.
                </p>
            </div>
        </div>
    );
}
