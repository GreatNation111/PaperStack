import { useEffect, useState } from 'react';
import { stableMathSlice } from './mathParts';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export function useStreamingText(source: string, active: boolean): { text: string; done: boolean } {
  const reduced = usePrefersReducedMotion();
  const [count, setCount] = useState(() => (!active || reduced ? source.length : 0));

  useEffect(() => {
    if (!active || reduced) {
      setCount(source.length);
      return;
    }
    setCount(0);
    const id = window.setInterval(() => {
      setCount((current) => {
        const next = Math.min(source.length, current + 2);
        if (next >= source.length) window.clearInterval(id);
        return next;
      });
    }, 22);
    return () => window.clearInterval(id);
  }, [active, reduced, source]);

  return {
    text: stableMathSlice(source, count),
    done: count >= source.length,
  };
}
