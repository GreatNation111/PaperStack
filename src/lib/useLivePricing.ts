import { useEffect, useState } from 'react';
import { DEFAULT_PRICING_CONFIG, resolvePricingConfig, type ResolvedPricing } from '@/lib/pricingPlans';

/** Live `config/pricing` for public pages. Defaults render first so prerender does not need Firebase. */
export function useLivePricing(): ResolvedPricing {
    const [pricing, setPricing] = useState<ResolvedPricing>(DEFAULT_PRICING_CONFIG);

    useEffect(() => {
        let unsubscribe = () => {};
        let cancelled = false;
        void import('@/lib/firebase')
            .then(async ({ db }) => {
                const { doc, onSnapshot } = await import('firebase/firestore');
                if (cancelled) return;
                unsubscribe = onSnapshot(
                    doc(db, 'config', 'pricing'),
                    (snap) => {
                        setPricing(resolvePricingConfig(snap.exists() ? snap.data() : null));
                    },
                    () => {}
                );
            })
            .catch(() => {});
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, []);

    return pricing;
}
