import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { apiHeaders } from '@/lib/apiHeaders';
import { parseWrappedConfig, type WrappedConfig, type WrappedEvent } from '@/lib/wrappedAnalytics';

interface WrappedState { config: WrappedConfig; available: boolean }
export function useWrappedConfig(user: User | null | undefined) {
  const [state, setState] = useState<WrappedState | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!user) { setState(null); return; }
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const response = await fetch('/api/growth', {
          method: 'POST', cache: 'no-store', headers: await apiHeaders(await user.getIdToken(), true),
          body: JSON.stringify({ action: 'wrapped-config' }),
        });
        if (!response.ok) throw new Error('Could not load Wrapped settings.');
        const payload = await response.json();
        const config = parseWrappedConfig(payload.config);
        if (!config || typeof payload.available !== 'boolean') throw new Error('Invalid Wrapped settings.');
        if (active) { setState({ config, available: payload.available }); setFailed(false); }
      } catch {
        if (active) { setState(null); setFailed(true); }
      } finally { pending = false; }
    };
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(onVisible, 60000);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); clearInterval(timer); };
  }, [user, retry]);
  return { state, failed, retry: () => setRetry(n => n + 1) };
}

const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
export function createWrappedTracker(user: User, enabled: () => boolean) {
  const session = id();
  let queue = Promise.resolve();
  const record = (event: WrappedEvent, share?: string) => {
    if (!enabled()) return;
    // Serialize fire-and-forget events so view/finish/attempt arrive before their
    // outcomes, without delaying a share click and losing browser user activation.
    queue = queue.then(async () => {
      if (!enabled()) return;
      const headers = await apiHeaders(await user.getIdToken(), true);
      const body = JSON.stringify({ action: 'wrapped-event', event: { event, session, ...(share ? { share } : {}) } });
      const response = await fetch('/api/growth', { method: 'POST', headers, body, keepalive: true });
      if (!response.ok && response.status >= 500) {
        await fetch('/api/growth', { method: 'POST', headers, body, keepalive: true });
      }
    }).catch(() => { /* Analytics must never stop a student from sharing. */ });
  };
  return { record, shareId: id };
}
