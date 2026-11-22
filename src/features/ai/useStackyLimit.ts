import { useCallback, useEffect, useState } from 'react';
import {
  explanationsLeft,
  limitLabel,
  readUsage,
  savedAnswer,
  spendExplanation,
  writeUsage,
  type StackyUsage,
} from './stackyLimit';

export function useStackyLimit(isPro: boolean) {
  const [usage, setUsage] = useState<StackyUsage>(() => readUsage());
  const remaining = explanationsLeft(usage, isPro);
  const label = limitLabel(remaining, isPro);

  useEffect(() => {
    const refresh = () => setUsage(readUsage());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const saved = useCallback((cacheKey: string) => savedAnswer(usage, cacheKey), [usage]);

  const spend = useCallback((cacheKey: string, text: string) => {
    const next = spendExplanation(usage, cacheKey, text, isPro);
    if (next.usage !== usage) {
      writeUsage(next.usage);
      setUsage(next.usage);
    }
    return { counted: next.counted, blocked: next.blocked };
  }, [isPro, usage]);

  return { remaining, label, saved, spend, isPro };
}
