import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { apiHeaders } from '@/lib/apiHeaders';
import { parseWrappedConfig, wrappedAvailable, type WrappedEvent } from '@/lib/wrappedAnalytics';
import { lagosDayKey } from '@/lib/studyCard';
import { createWrappedResultCache, profileEntryState, WRAPPED_ENTRY_TTL_MS, type WrappedResult } from './wrappedEntryCache';

const wrappedResults = createWrappedResultCache<User>();

type ScopedResult = { owner: User; result: WrappedResult | null; failed: boolean };

function initialResult(user: User | null | undefined, profileHint: boolean): ScopedResult | null {
  return user ? { owner: user, result: profileHint ? wrappedResults.read(user) : null, failed: false } : null;
}

function useWrappedRequest(user: User | null | undefined, profileHint: boolean) {
  const [snapshot, setSnapshot] = useState<ScopedResult | null>(() => initialResult(user, profileHint));
  const [, refreshAge] = useState(0);
  const [retry, setRetry] = useState(0);
  // A previous user's state must not flash before effect cleanup/initialization.
  const scoped = snapshot?.owner === user ? snapshot : initialResult(user, profileHint);
  const result = scoped?.result ?? null;

  useEffect(() => {
    if (!profileHint || !result) return;
    const remaining = result.resolvedAt + WRAPPED_ENTRY_TTL_MS - Date.now();
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => refreshAge(n => n + 1), remaining + 1);
    return () => window.clearTimeout(timer);
  }, [profileHint, result]);

  useEffect(() => {
    if (!user) { setSnapshot(null); return; }
    setSnapshot(previous => previous?.owner === user ? previous : initialResult(user, profileHint));
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      const request = wrappedResults.begin();
      let superseded = false;
      try {
        const response = await fetch('/api/growth', {
          method: 'POST', cache: 'no-store', headers: await apiHeaders(await user.getIdToken(), true),
          body: JSON.stringify({ action: 'wrapped-config', wrappedVersion: 2 }),
        });
        if (!response.ok) throw new Error('Could not load Wrapped settings.');
        const payload = await response.json();
        const config = parseWrappedConfig(payload.config);
        if (!config || typeof payload.available !== 'boolean') throw new Error('Invalid Wrapped settings.');
        const next = { state: { config, available: payload.available }, resolvedAt: Date.now() };
        superseded = !wrappedResults.resolve(user, request, next);
        if (active && !superseded) setSnapshot({ owner: user, result: next, failed: false });
      } catch {
        // Fail closed on denied/failed config requests. Don't allow an old
        // response to restore a hint after a more recent denial.
        superseded = !wrappedResults.invalidate(user, request);
        if (active && !superseded) setSnapshot({ owner: user, result: null, failed: true });
      } finally {
        pending = false;
        if (active && superseded) void refresh();
      }
    };
    // Always revalidate on every route mount, even if the Profile hint is fresh.
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => { refreshAge(n=>n+1); onVisible(); }, profileHint ? 60000 : 15000);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); clearInterval(timer); };
  }, [user, retry, profileHint]);

  const active = result?.state;
  return {
    state: profileHint ? profileEntryState(result) : active ? {...active,available: active.available && wrappedAvailable(active.config,lagosDayKey())} : null,
    failed: scoped?.failed ?? false,
    retry: () => setRetry(n => n + 1),
  };
}

// The actual Study Card always waits for a fresh authenticated configuration
// response on entry. Its permissions and telemetry never use the Profile hint.
export function useWrappedConfig(user: User | null | undefined) {
  return useWrappedRequest(user, false);
}

export function useWrappedProfileEntry(user: User | null | undefined) {
  const { state } = useWrappedRequest(user, true);
  return state?.available ? { sharing: state.config.sharing } : null;
}

const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
export function createWrappedTracker(user: User, campaignId: string, enabled: () => boolean) {
  const session = id();
  let queue = Promise.resolve();
  const record = (event: WrappedEvent, share?: string) => {
    if (!enabled()) return;
    // Serialize fire-and-forget events so view/finish/attempt arrive before their
    // outcomes, without delaying a share click and losing browser user activation.
    queue = queue.then(async () => {
      if (!enabled()) return;
      const headers = await apiHeaders(await user.getIdToken(), true);
      const body = JSON.stringify({ action: 'wrapped-event', event: { event, session, campaignId, ...(share ? { share } : {}) } });
      const response = await fetch('/api/growth', { method: 'POST', headers, body, keepalive: true });
      if (!response.ok && response.status >= 500) {
        await fetch('/api/growth', { method: 'POST', headers, body, keepalive: true });
      }
    }).catch(() => { /* Analytics must never stop a student from sharing. */ });
  };
  return { record, shareId: id };
}
