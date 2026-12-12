import { useEffect, useState, type ComponentType } from 'react';
import { isNativeApp } from './platform';
import { PremiumPlans as WebPremiumPlans } from '@/app/components/PremiumPlans';

/** Store builds never mount the Paystack checkout. The web screen is unchanged. */
export function PremiumPlans() {
    const native = isNativeApp();
    const [NativePlans, setNativePlans] = useState<ComponentType | null>(null);

    useEffect(() => {
        if (!native) return;
        let cancelled = false;
        void import('./NativeStorePlans').then((mod) => {
            if (!cancelled) setNativePlans(() => mod.NativeStorePlans);
        });
        return () => {
            cancelled = true;
        };
    }, [native]);

    if (native) return NativePlans ? <NativePlans /> : null;
    return <WebPremiumPlans />;
}
