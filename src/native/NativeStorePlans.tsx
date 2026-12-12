import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Check, Crown, Loader2 } from 'lucide-react';
import type { PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { useAuth } from '@/app/context/AuthContext';
import { NairaAmount } from '@/app/components/NairaSymbol';
import { getPremiumExpiryDate, useUserProfile } from '@/hooks/useData';
import { STORE_PLANS, type StorePlanId } from '@/lib/storeCatalog';
import { toast } from '@/lib/toast';
import { userFacingError } from '@/utils/userFacingError';
import { loadStoreProducts, purchaseStorePlan, storeBillingEnabled, storeName } from './billing';

export function NativeStorePlans() {
    const { user } = useAuth();
    const { profile } = useUserProfile(user?.uid);
    const navigate = useNavigate();
    const [selected, setSelected] = useState<StorePlanId>('semester');
    const [products, setProducts] = useState<Partial<Record<StorePlanId, PurchasesStoreProduct>>>({});
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState('');
    const enabled = storeBillingEnabled();
    const expiry = getPremiumExpiryDate(profile);
    const isPremium = Boolean(profile?.isPremium);
    const plan = STORE_PLANS.find((item) => item.id === selected) || STORE_PLANS[1];

    useEffect(() => {
        if (!enabled || !user) return;
        let cancelled = false;
        void loadStoreProducts()
            .then((next) => {
                if (!cancelled) setProducts(next);
            })
            .catch(() => {
                if (!cancelled) setError('The store products could not be loaded.');
            });
        return () => {
            cancelled = true;
        };
    }, [enabled, user]);

    const buy = async () => {
        if (!enabled || paying) return;
        const product = products[plan.id];
        if (!product) {
            setError('This plan is not available in the store yet.');
            return;
        }
        setPaying(true);
        setError('');
        try {
            const result = await purchaseStorePlan(product);
            if (result === 'cancelled') {
                toast.info({ title: 'Purchase closed', description: 'Nothing was charged.' });
                return;
            }
            toast.success({
                title: 'Purchase received',
                description: 'Pro turns on for this account when the store confirms it.',
            });
        } catch (purchaseError) {
            const message = userFacingError(purchaseError, 'The purchase did not finish.');
            setError(message);
            toast.error({ title: 'Purchase failed', description: message });
        } finally {
            setPaying(false);
        }
    };

    return (
        <div className="min-h-screen bg-background pb-12">
            <div className="px-6 py-8 flex items-center gap-4 border-b border-border sticky top-0 bg-background/80 backdrop-blur-md z-30">
                <button type="button" onClick={() => navigate(-1)} className="p-2 -ml-2 hover:bg-muted rounded-full" aria-label="Back">
                    <ArrowLeft className="w-6 h-6 text-foreground" strokeWidth={2.5} />
                </button>
                <h1 className="text-xl font-black text-foreground uppercase tracking-widest">PaperStack Pro</h1>
            </div>
            <div className="px-5 py-8 max-w-xl mx-auto">
                <p className="text-[11px] font-black text-primary uppercase tracking-[0.25em] mb-3">One-time plans</p>
                <h2 className="text-3xl font-black text-foreground tracking-tight mb-3">Pro for this account</h2>
                <p className="text-secondary text-sm font-medium leading-relaxed mb-6">
                    {isPremium && expiry
                        ? `Pro is on until ${format(expiry, 'MMM d, yyyy')}. Buying again extends it.`
                        : 'Exam timetable, morning reminders, and extra Stacky help. These plans do not renew.'}
                </p>
                <div className="space-y-3">
                    {STORE_PLANS.map((item) => {
                        const chosen = item.id === plan.id;
                        const storeProduct = products[item.id];
                        return (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={chosen}
                                onClick={() => setSelected(item.id)}
                                className={`w-full text-left rounded-[1.75rem] border p-5 ${chosen ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border'}`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="text-sm font-black uppercase tracking-widest">{item.name}</div>
                                        <p className={`text-xs font-medium mt-2 leading-relaxed ${chosen ? 'text-primary-foreground/80' : 'text-secondary'}`}>{item.detail}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-2xl font-black tracking-tight">
                                            {storeProduct?.priceString || <NairaAmount amount={item.amount} />}
                                        </div>
                                        <div className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${chosen ? 'text-primary-foreground/70' : 'text-secondary'}`}>{item.period}</div>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
                <div className="bg-card border border-border rounded-[1.75rem] p-5 mt-4">
                    {error && <p className="text-red-500 text-xs font-bold mb-4">{error}</p>}
                    {!enabled && (
                        <p className="text-amber-600 text-xs font-bold mb-4">Store billing is not switched on in this build yet.</p>
                    )}
                    <button
                        type="button"
                        disabled={!enabled || paying || !user}
                        onClick={() => void buy()}
                        className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        {paying ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crown className="w-4 h-4" />}
                        <span>{isPremium ? `Extend ${plan.name}` : `Get ${plan.name}`}</span>
                    </button>
                    <p className="text-[11px] text-secondary/80 text-center mt-4 leading-relaxed">
                        {enabled
                            ? `Paid through ${storeName()}. Pro is added to the PaperStack account you are signed in with.`
                            : 'When store billing is on, payment stays inside the app.'}
                    </p>
                </div>
                <ul className="mt-6 space-y-2 text-sm text-secondary">
                    {['Your exam timetable', 'A reminder on the morning of each paper', 'More Stacky explanations'].map((item) => (
                        <li key={item} className="flex items-center gap-2">
                            <Check className="w-4 h-4 text-primary" strokeWidth={3} />
                            {item}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
