/** Shared configuration and event schema. No student data is accepted from telemetry clients. */
export const WRAPPED_EVENTS = ['view', 'finish', 'attempt', 'shared', 'downloaded', 'unconfirmed', 'cancelled', 'failed'] as const;
export type WrappedEvent = typeof WRAPPED_EVENTS[number];
// Closed by default; an annual campaign must have both a finished study
// window and an explicit, separate reveal window.
export const WRAPPED_DEFAULTS = {
  enabled: false, sharing: true, rankings: false, invites: true, analytics: true,
  sessionLabel: '', studyStartsOn: '', studyEndsOn: '', campus: '',
  startsOn: '', endsOn: '', campaignId: '', revision: 0,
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
const dateSpan = (a: string, b: string) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000;
export function wrappedCampaignId(config: Pick<WrappedConfig, 'studyStartsOn' | 'studyEndsOn' | 'campus'>): string {
  const { studyStartsOn, studyEndsOn, campus } = config;
  if (!validDateKey(studyStartsOn) || !validDateKey(studyEndsOn) || studyStartsOn > studyEndsOn) return '';
  if (campus && (campus === 'all' || !/^[a-z][a-z0-9-]{1,29}$/.test(campus))) return '';
  return `annual-${studyStartsOn}-${studyEndsOn}-${campus || 'all'}`;
}
export function parseWrappedConfig(raw: unknown): WrappedConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!['enabled','sharing','rankings','invites','analytics'].every(key => typeof r[key] === 'boolean')) return null;
  if (!Number.isSafeInteger(r.revision) || Number(r.revision) < 0) return null;
  // Legacy semester settings lack these fields. Never infer a campaign from
  // their dates or default-true flag. getWrappedConfig preserves revision.
  if (typeof r.sessionLabel !== 'string' || r.sessionLabel.trim().length > 64 ||
      typeof r.campus !== 'string' || (r.campus !== '' && (r.campus === 'all' || !/^[a-z][a-z0-9-]{1,29}$/.test(r.campus)))) return null;
  if (!['startsOn','endsOn','studyStartsOn','studyEndsOn'].every(k => r[k] === '' || validDateKey(r[k]))) return null;
  const config: WrappedConfig = {
    enabled: r.enabled as boolean, sharing: r.sharing as boolean, rankings: r.rankings as boolean,
    invites: r.invites as boolean, analytics: r.analytics as boolean,
    sessionLabel: r.sessionLabel.trim(), campus: r.campus,
    studyStartsOn: r.studyStartsOn as string, studyEndsOn: r.studyEndsOn as string,
    startsOn: r.startsOn as string, endsOn: r.endsOn as string, campaignId: '', revision: r.revision as number,
  };
  if (config.studyStartsOn && config.studyEndsOn && (config.studyStartsOn > config.studyEndsOn ||
    dateSpan(config.studyStartsOn, config.studyEndsOn) > 730)) return null;
  if (config.startsOn && config.endsOn && (config.startsOn > config.endsOn || dateSpan(config.startsOn, config.endsOn) > 90)) return null;
  if (config.studyEndsOn && config.startsOn && config.studyEndsOn >= config.startsOn) return null;
  config.campaignId = wrappedCampaignId(config);
  if (config.enabled && (!config.campaignId || !config.sessionLabel || !config.startsOn || !config.endsOn)) return null;
  return config;
}
export function closedWrappedConfig(raw: unknown): WrappedConfig {
  // Preserve revision so a migrated admin can save safely; old flag/date values
  // are intentionally not promoted to an active annual campaign.
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const revision = Number.isSafeInteger(r.revision) && Number(r.revision) >= 0 ? Number(r.revision) : 0;
  return { ...WRAPPED_DEFAULTS, revision,
    sharing: typeof r.sharing === 'boolean' ? r.sharing : WRAPPED_DEFAULTS.sharing,
    invites: typeof r.invites === 'boolean' ? r.invites : WRAPPED_DEFAULTS.invites,
    analytics: typeof r.analytics === 'boolean' ? r.analytics : WRAPPED_DEFAULTS.analytics,
  };
}
export function wrappedAvailable(config: WrappedConfig, day: string, school?: string): boolean {
  if (!validDateKey(day) || !config.enabled || !config.sessionLabel || !config.campaignId ||
    !validDateKey(config.startsOn) || !validDateKey(config.endsOn) ||
    !validDateKey(config.studyStartsOn) || !validDateKey(config.studyEndsOn) ||
    config.campaignId !== wrappedCampaignId(config) || config.studyEndsOn >= config.startsOn) return false;
  return day >= config.startsOn && day <= config.endsOn &&
    (school === undefined || !config.campus || school === config.campus);
}
export function validWrappedCampaignId(id: unknown): id is string {
  return typeof id === 'string' && /^annual-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}-[a-z][a-z0-9-]{1,29}$/.test(id);
}
export type WrappedTelemetry = { event: WrappedEvent; campaignId: string; session: string; share?: string };
export function parseWrappedTelemetry(raw: unknown): WrappedTelemetry | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !validWrappedCampaignId(r.campaignId) ||
    !WRAPPED_EVENTS.includes(r.event as WrappedEvent) || typeof r.session !== 'string' || !/^[a-f0-9]{32}$/.test(r.session)) return null;
  const event = r.event as WrappedEvent;
  if (event !== 'view' && event !== 'finish' && (typeof r.share !== 'string' || !/^[a-f0-9]{32}$/.test(r.share))) return null;
  if ((event === 'view' || event === 'finish') && r.share !== undefined) return null;
  return { event, campaignId: r.campaignId, session: r.session, ...(r.share ? { share: r.share as string } : {}) };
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
