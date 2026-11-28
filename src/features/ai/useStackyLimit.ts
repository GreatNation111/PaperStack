import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import {
  fetchStackyStatus,
  type StackyMemoryNote,
  type StackyStatus,
} from './stackyApi';
import {
  PRO_DAILY_EXPLANATIONS,
  dailyLimit,
  limitLabel,
} from './stackyLimit';

export function useStackyLimit(isProFallback: boolean) {
  const { user } = useAuth();
  const [status, setStatus] = useState<StackyStatus | null>(null);
  const [statusError, setStatusError] = useState('');

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const next = await fetchStackyStatus(token);
      setStatus(next);
      setStatusError('');
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Could not check today\'s explanations.');
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const isPro = status?.isPro ?? isProFallback;
  const limit = status?.limit ?? dailyLimit(isPro);
  const remaining = status?.remaining ?? limit;

  const apply = useCallback((patch: Partial<StackyStatus>) => {
    setStatus((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const setMemory = useCallback((memory: StackyMemoryNote[]) => {
    setStatus((current) => (current ? { ...current, memory } : current));
  }, []);

  return {
    user,
    loaded: Boolean(status),
    statusError,
    label: limitLabel(remaining, isPro),
    remaining,
    limit,
    isPro,
    proLimit: status?.proLimit ?? PRO_DAILY_EXPLANATIONS,
    enabled: status?.enabled ?? true,
    consent: Boolean(status?.consent),
    memory: status?.memory ?? [],
    refresh,
    apply,
    setMemory,
  };
}
