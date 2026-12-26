/** Shared configuration and event schema. No student data is accepted from telemetry clients. */
export const WRAPPED_EVENTS = ['view', 'finish', 'attempt', 'shared', 'downloaded', 'unconfirmed', 'cancelled', 'failed'] as const;
export type WrappedEvent = typeof WRAPPED_EVENTS[number];
export const WRAPPED_DEFAULTS = {
  enabled: true, sharing: true, rankings: true, invites: true, analytics: true,
  startsOn: '', endsOn: '', revision: 0,
};
export type WrappedConfig = typeof WRAPPED_DEFAULTS;
export type WrappedCounts = Record<WrappedEvent, number> & { uniqueView: number; uniqueFinish: number; uniqueAttempt: number; uniqueShared: number; uniqueDownloaded: number };
export const UNIQUE_KEYS = { view: 'uniqueView', finish: 'uniqueFinish', attempt: 'uniqueAttempt', shared: 'uniqueShared', downloaded: 'uniqueDownloaded' } as const;
export const COUNT_KEYS = [...WRAPPED_EVENTS, ...Object.values(UNIQUE_KEYS)] as const;
export const emptyWrappedCounts = () => Object.fromEntries(COUNT_KEYS.map(key => [key, 0])) as WrappedCounts;
export function readWrappedCounts(raw: Record<string, unknown> = {}): WrappedCounts {
  return Object.fromEntries(COUNT_KEYS.map(key => [key, Math.max(0, Math.floor(Number(raw[key]) || 0))])) as WrappedCounts;
}
export function addWrappedCounts(a: WrappedCounts, b: WrappedCounts): WrappedCounts {
  return Object.fromEntries(COUNT_KEYS.map(key => [key, a[key] + b[key]])) as WrappedCounts;
}
export function validDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function parseWrappedConfig(raw: unknown): WrappedConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!['enabled','sharing','rankings','invites','analytics'].every(key => typeof r[key] === 'boolean')) return null;
  if (!(r.startsOn === '' || validDateKey(r.startsOn)) || !(r.endsOn === '' || validDateKey(r.endsOn))) return null;
  if (r.startsOn && r.endsOn && r.startsOn > r.endsOn) return null;
  if (!Number.isSafeInteger(r.revision) || Number(r.revision) < 0) return null;
  return { enabled: r.enabled as boolean, sharing: r.sharing as boolean, rankings: r.rankings as boolean, invites: r.invites as boolean, analytics: r.analytics as boolean, startsOn: r.startsOn as string, endsOn: r.endsOn as string, revision: r.revision as number };
}
export function wrappedAvailable(config: WrappedConfig, day: string): boolean {
  return config.enabled && (!config.startsOn || day >= config.startsOn) && (!config.endsOn || day <= config.endsOn);
}
export type WrappedTelemetry = { event: WrappedEvent; session: string; share?: string };
export function parseWrappedTelemetry(raw: unknown): WrappedTelemetry | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !WRAPPED_EVENTS.includes(r.event as WrappedEvent) || typeof r.session !== 'string' || !/^[a-f0-9]{32}$/.test(r.session)) return null;
  const event = r.event as WrappedEvent;
  if (event !== 'view' && event !== 'finish' && (typeof r.share !== 'string' || !/^[a-f0-9]{32}$/.test(r.share))) return null;
  if ((event === 'view' || event === 'finish') && r.share !== undefined) return null;
  return { event, session: r.session, ...(r.share ? { share: r.share as string } : {}) };
}
export type WrappedSession = { viewed: boolean; finished: boolean; attempts: Record<string, 'pending' | WrappedEvent> };
export function applyWrappedEvent(previous: WrappedSession | undefined, event: WrappedTelemetry): WrappedSession | null {
  if (event.event === 'view') return previous ? null : { viewed: true, finished: false, attempts: {} };
  if (!previous?.viewed) return null;
  if (event.event === 'finish') return previous.finished ? null : { ...previous, finished: true };
  if (!event.share || !previous.finished) return null;
  const state = previous.attempts[event.share];
  if (event.event === 'attempt') {
    if (state || Object.keys(previous.attempts).length >= 12) return null;
    return { ...previous, attempts: { ...previous.attempts, [event.share]: 'pending' } };
  }
  if (state !== 'pending') return null;
  return { ...previous, attempts: { ...previous.attempts, [event.share]: event.event } };
}
