import { useEffect, useState } from 'react';
import { formatCount } from '@/lib/growth';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';

export function CountUp({ value, className }: { value: number; className?: string }) {
    const reduced = usePrefersReducedMotion();
    const [shown, setShown] = useState(() => (reduced ? value : 0));

    useEffect(() => {
        if (reduced) {
            setShown(value);
            return;
        }
        let frame = 0;
        const start = performance.now();
        const duration = 900;
        const tick = (now: number) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - (1 - t) ** 3;
            setShown(Math.round(value * eased));
            if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [reduced, value]);

    return <span className={className}>{formatCount(shown)}</span>;
}
