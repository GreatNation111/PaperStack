import { useEffect, useState } from 'react';
import { formatCount } from '@/lib/growth';
import { loadSocialProof } from '@/lib/growthClient';

export function SocialProof({ tone = 'app' }: { tone?: 'app' | 'landing' }) {
    const [items, setItems] = useState<{ value: number; label: string }[]>([]);

    useEffect(() => {
        let cancelled = false;
        void loadSocialProof()
            .then((next) => {
                if (!cancelled) setItems(next);
            })
            .catch(() => {
                if (!cancelled) setItems([]);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    if (!items.length) return null;
    const className = tone === 'landing'
        ? "mt-4 font-['JetBrains_Mono',monospace] text-xs font-bold text-[#0A2540]/70"
        : 'text-xs font-semibold text-secondary';
    return (
        <p className={className}>
            {items.map((item) => `${formatCount(item.value)} ${item.label}`).join(' · ')}
        </p>
    );
}
