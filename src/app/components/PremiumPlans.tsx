import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Crown, Check, Bell, Sparkles, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { getPremiumExpiryDate, usePricingConfig, useUserProfile } from '@/hooks/useData';
import { useNavigate } from 'react-router-dom';
import { resumePaystackTransaction } from '@/lib/paystack';
import { format } from 'date-fns';

export function PremiumPlans() {
    const { user } = useAuth();
    const { profile } = useUserProfile(user?.uid);
    const { pricingConfig, loading: pricingLoading } = usePricingConfig();
    const navigate = useNavigate();
    const [selectedPrice, setSelectedPrice] = useState<number | null>(null);
    const [isPaying, setIsPaying] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const paystackReady = Boolean(import.meta.env.VITE_PAYSTACK_PUBLIC_KEY);
    const expiryDate = getPremiumExpiryDate(profile);
    const isPremium = !!profile?.isPremium;

    const benefits = [
        { title: 'Full Department Timetables', description: 'See only the exam days for your department and level.', icon: Sparkles },
        { title: 'Exam-day reminders', description: 'Get a push notification on the morning of each exam.', icon: Bell },
        { title: 'Unlimited Bookmarks', description: 'Save as many courses as you need.', icon: Check },
        { title: 'Priority Feature Access', description: 'Get new features before anyone else.', icon: Crown },
    ];

    const selectedOption = pricingConfig.options.find(option => option.amount === selectedPrice) || pricingConfig.options[0];

    useEffect(() => {
        if (selectedPrice == null && pricingConfig.options[0]) {
            setSelectedPrice(pricingConfig.options[0].amount);
        }
    }, [pricingConfig.options, selectedPrice]);

    const verifyPayment = async (reference: string, idToken: string) => {
        const response = await fetch('/api/paystack-verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ reference }),
        });
        const payload = await response.json();
        if (!response.ok || !payload?.success) {
            throw new Error(payload?.error || 'Payment could not be confirmed.');
        }
    };

    const handlePay = async () => {
        if (!user || !selectedOption || isPaying) return;
        setError('');
        setIsPaying(true);

        try {
            if (!paystackReady) {
                throw new Error('Paystack keys have not been added yet.');
            }

            const idToken = await user.getIdToken();
            const initResponse = await fetch('/api/paystack-initialize', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ amount: selectedOption.amount }),
            });
            const initPayload = await initResponse.json();
            if (!initResponse.ok || !initPayload?.accessCode) {
                throw new Error(initPayload?.error || 'Could not start Paystack checkout.');
            }

            await resumePaystackTransaction(initPayload.accessCode, {
                onSuccess: async (transaction) => {
                    try {
                        await verifyPayment(transaction.reference, idToken);
                        setSuccess(true);
                    } catch (verifyError: any) {
                        setError(verifyError?.message || 'Payment succeeded but could not unlock Pro yet. Refresh shortly.');
                    } finally {
                        setIsPaying(false);
                    }
                },
                onCancel: () => {
                    setIsPaying(false);
                    setError('Payment was cancelled.');
                },
                onError: (paystackError) => {
                    setIsPaying(false);
                    setError(paystackError?.message || 'Paystack could not complete checkout.');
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
                <h1 className="text-xl font-black text-foreground uppercase tracking-widest">Premium</h1>
            </div>

            <div className="px-6 py-8 max-w-lg mx-auto">
                <div className="bg-primary/5 border border-primary/20 rounded-[2.5rem] p-8 mb-12 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-10">
                        <Crown className="w-20 h-20 text-primary rotate-12" />
                    </div>

                    <div className="relative z-10">
                        <h2 className="text-3xl font-black text-foreground mb-4">PaperStack <span className="text-primary italic">Pro</span></h2>
                        <p className="text-secondary text-sm font-medium leading-relaxed mb-8">
                            Personalized exam days for your department, reminder notifications, and the rest of the Pro toolkit.
                        </p>

                        <div className="space-y-6">
                            {benefits.map((benefit, i) => (
                                <div key={i} className="flex gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex-shrink-0 flex items-center justify-center">
                                        <benefit.icon className="w-5 h-5 text-primary" />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-foreground mb-0.5">{benefit.title}</h4>
                                        <p className="text-xs text-secondary font-medium">{benefit.description}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="bg-card border border-border rounded-[2.5rem] p-8 shadow-sm">
                    <div className="flex items-center gap-3 mb-6">
                        <ShieldCheck className="w-5 h-5 text-primary" />
                        <h3 className="text-lg font-black text-foreground uppercase tracking-tight">
                            {isPremium ? 'Your Pro access' : 'Pay with Paystack'}
                        </h3>
                    </div>

                    {isPremium && (
                        <p className="text-secondary text-xs font-medium leading-relaxed mb-8">
                            You already have Pro{expiryDate ? ` until ${format(expiryDate, 'MMM d, yyyy')}` : ''}. You can renew now to add another semester.
                        </p>
                    )}

                    {!isPremium && (
                        <p className="text-secondary text-xs font-medium leading-relaxed mb-8">
                            {pricingConfig.description || 'Unlock Pro for the semester. Payments are processed securely by Paystack in Naira.'}
                        </p>
                    )}

                    <AnimatePresence mode="wait">
                        {pricingLoading ? (
                            <motion.div
                                key="loading"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="py-8 flex justify-center"
                            >
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            </motion.div>
                        ) : success ? (
                            <motion.div
                                key="thanks"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="text-center py-8"
                            >
                                <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Check className="w-8 h-8" strokeWidth={3} />
                                </div>
                                <h4 className="text-xl font-black text-foreground mb-2">Pro is unlocked</h4>
                                <p className="text-secondary text-xs font-medium px-4 mb-6">
                                    Your department timetable and exam reminders are ready.
                                </p>
                                <button
                                    onClick={() => navigate('/timetable')}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]"
                                >
                                    Open Timetable
                                </button>
                            </motion.div>
                        ) : (
                            <motion.div
                                key="form"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className="space-y-3"
                            >
                                {pricingConfig.options.map((opt) => (
                                    <button
                                        key={opt.amount}
                                        onClick={() => setSelectedPrice(opt.amount)}
                                        className={`w-full h-14 rounded-2xl border transition-all flex items-center px-6 gap-4 ${
                                            (selectedPrice ?? selectedOption?.amount) === opt.amount
                                                ? 'border-primary bg-primary/5 text-primary shadow-lg shadow-primary/5'
                                                : 'border-border bg-muted/20 text-foreground hover:bg-muted/40'
                                        }`}
                                    >
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                            (selectedPrice ?? selectedOption?.amount) === opt.amount ? 'border-primary' : 'border-border'
                                        }`}>
                                            {(selectedPrice ?? selectedOption?.amount) === opt.amount && (
                                                <div className="w-2.5 h-2.5 bg-primary rounded-full" />
                                            )}
                                        </div>
                                        <span className="font-black text-sm">{opt.label}</span>
                                    </button>
                                ))}

                                {error && (
                                    <p className="text-red-500 text-xs font-bold pt-2">{error}</p>
                                )}

                                {!paystackReady && (
                                    <p className="text-amber-600 text-xs font-bold pt-2">
                                        Paystack keys are not in this environment yet. Checkout is ready once they are added.
                                    </p>
                                )}

                                <button
                                    disabled={!selectedOption || isPaying || !user}
                                    onClick={handlePay}
                                    className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em] mt-8 flex items-center justify-center gap-2 disabled:opacity-50 transition-all hover:scale-[1.02]"
                                >
                                    {isPaying ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crown className="w-4 h-4" />}
                                    {isPremium ? 'Renew with Paystack' : 'Pay with Paystack'}
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <p className="text-[10px] text-secondary/40 font-bold text-center mt-8 uppercase tracking-widest leading-loose px-8">
                    Secure Naira checkout via Paystack. Access lasts one semester (6 months) from the payment date.
                </p>
            </div>
        </div>
    );
}
