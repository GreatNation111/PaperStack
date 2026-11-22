import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProPaywall, type PaywallReason } from '@/app/components/ProPaywall';
import { DEFAULT_PRICING_CONFIG, type PlanId } from '@/lib/pricingPlans';

function previewReason(value: string | null): PaywallReason {
    if (value === 'stacky' || value === 'saves' || value === 'downloads' || value === 'general') return value;
    return 'stacky';
}

/** Dev-only stand-in so the paywall can be checked without a signed-in student. */
export function PaywallPreview() {
    const [params] = useSearchParams();
    const [selectedPlanId, setSelectedPlanId] = useState<PlanId>(DEFAULT_PRICING_CONFIG.defaultPlanId);
    const [autoRenew, setAutoRenew] = useState(false);

    return (
        <ProPaywall
            pricing={DEFAULT_PRICING_CONFIG}
            reason={previewReason(params.get('reason'))}
            selectedPlanId={selectedPlanId}
            onSelectPlan={setSelectedPlanId}
            autoRenew={autoRenew}
            onAutoRenew={setAutoRenew}
            isPremium={false}
            expiryLabel={null}
            payReady
            paying={false}
            success={false}
            payError=""
            onPay={() => {}}
            onDone={() => { window.location.href = '/'; }}
            onBack={() => { window.location.href = '/'; }}
        />
    );
}
