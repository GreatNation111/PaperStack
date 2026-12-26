import { lagosDayKey } from '../../lib/studyCard';
import { wrappedAvailable, type WrappedConfig } from '../../lib/wrappedAnalytics';

export interface WrappedState {
  config: WrappedConfig;
  available: boolean;
}

export interface WrappedResult {
  state: WrappedState;
  resolvedAt: number;
}

// The cached result is only a UI hint for the Profile link, never permission to
// open a Study Card, share, display rankings, or record analytics.
export const WRAPPED_ENTRY_TTL_MS = 60_000;

export function profileEntryState(result: WrappedResult | null | undefined, now = Date.now()): WrappedState | null {
  if (!result || now < result.resolvedAt || now - result.resolvedAt >= WRAPPED_ENTRY_TTL_MS) return null;
  const { state } = result;
  return {
    config: state.config,
    // A prior denial is authoritative until a fresh check says otherwise.
    available: state.available && wrappedAvailable(state.config, lagosDayKey(new Date(now))),
  };
}

export function createWrappedResultCache<Owner extends object>() {
  // The Firebase User instance is stable across tab remounts, but a new
  // authenticated session receives a new object (even for the same UID).
  // A WeakMap never persists settings across app reloads or other accounts.
  const results = new WeakMap<Owner, { request: number; result: WrappedResult | null }>();
  let nextRequest = 0;

  function settle(owner: Owner, request: number, result: WrappedResult | null): boolean {
    const previous = results.get(owner);
    // An older request must never overwrite a more recent answer or denial.
    if (previous && previous.request > request) return false;
    results.set(owner, { request, result });
    return true;
  }

  return {
    begin: () => ++nextRequest,
    read(owner: Owner, now = Date.now()): WrappedResult | null {
      const result = results.get(owner)?.result;
      return profileEntryState(result, now) ? result! : null;
    },
    resolve: (owner: Owner, request: number, result: WrappedResult) => settle(owner, request, result),
    invalidate: (owner: Owner, request: number) => settle(owner, request, null),
  };
}
