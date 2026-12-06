export const RATE_STORAGE_KEY = 'paperstack_rate_prompt_v1';
export const RATE_SESSION_KEY = 'paperstack_rate_session_v1';
export const RATE_PROMPT_EVENT = 'paperstack:rate-prompt';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const MIN_AGE_MS = 3 * DAY_MS;
export const COOLDOWN_MS = 60 * DAY_MS;
export const PAPERS_BEFORE_PROMPT = 5;
export const STACKY_ANSWERS_BEFORE_PROMPT = 3;

export type PositiveMoment = 'paper' | 'stacky' | 'payment';

export type RatePromptState = {
  firstSeenAt: number;
  launchCount: number;
  papersOpened: number;
  paperIds: string[];
  stackyAnswers: number;
  lastPromptAt: number | null;
  rated: boolean;
};

let pendingAuto = false;
let memorySession = false;

function whole(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function freshRateState(now: number): RatePromptState {
  return {
    firstSeenAt: now,
    launchCount: 1,
    papersOpened: 0,
    paperIds: [],
    stackyAnswers: 0,
    lastPromptAt: null,
    rated: false,
  };
}

export function normalizeRateState(value: unknown, now: number): RatePromptState {
  if (!value || typeof value !== 'object') return freshRateState(now);
  const raw = value as Partial<RatePromptState>;
  const paperIds = Array.isArray(raw.paperIds)
    ? raw.paperIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()).slice(-80)
    : [];
  const firstSeenAt = typeof raw.firstSeenAt === 'number' && Number.isFinite(raw.firstSeenAt) ? raw.firstSeenAt : now;
  return {
    firstSeenAt,
    launchCount: Math.max(1, whole(raw.launchCount, 1)),
    papersOpened: whole(raw.papersOpened, paperIds.length),
    paperIds,
    stackyAnswers: whole(raw.stackyAnswers, 0),
    lastPromptAt: typeof raw.lastPromptAt === 'number' && Number.isFinite(raw.lastPromptAt) ? raw.lastPromptAt : null,
    rated: raw.rated === true,
  };
}

export function noteLaunch(state: RatePromptState | null, sessionAlreadyOpen: boolean, now: number): { state: RatePromptState; changed: boolean } {
  if (!state) return { state: freshRateState(now), changed: true };
  if (sessionAlreadyOpen) return { state, changed: false };
  return { state: { ...state, launchCount: state.launchCount + 1 }, changed: true };
}

export function canAutoPrompt(state: RatePromptState, moment: PositiveMoment, now: number): boolean {
  if (state.rated) return false;
  if (state.launchCount < 2) return false;
  if (now - state.firstSeenAt < MIN_AGE_MS) return false;
  if (state.lastPromptAt != null && now - state.lastPromptAt < COOLDOWN_MS) return false;
  if (moment === 'paper') return state.papersOpened >= PAPERS_BEFORE_PROMPT;
  if (moment === 'stacky') return state.stackyAnswers >= STACKY_ANSWERS_BEFORE_PROMPT;
  return true;
}

export function recordMoment(
  state: RatePromptState,
  moment: PositiveMoment,
  now: number,
  paperId?: string,
): { state: RatePromptState; show: boolean } {
  let next = state;
  if (moment === 'paper') {
    const id = paperId?.trim();
    if (id && state.paperIds.includes(id)) return { state, show: false };
    const paperIds = id ? [...state.paperIds, id].slice(-80) : state.paperIds;
    next = { ...state, papersOpened: state.papersOpened + 1, paperIds };
  } else if (moment === 'stacky') {
    next = { ...state, stackyAnswers: state.stackyAnswers + 1 };
  }
  return { state: next, show: canAutoPrompt(next, moment, now) };
}

export function loadRateState(now = Date.now()): RatePromptState | null {
  try {
    const raw = localStorage.getItem(RATE_STORAGE_KEY);
    if (!raw) return null;
    return normalizeRateState(JSON.parse(raw), now);
  } catch {
    return null;
  }
}

export function saveRateState(state: RatePromptState): void {
  try {
    localStorage.setItem(RATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode can block storage. The prompt can wait.
  }
}

function sessionAlreadyOpen(): boolean {
  if (memorySession) return true;
  try {
    return sessionStorage.getItem(RATE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSession(): void {
  memorySession = true;
  try {
    sessionStorage.setItem(RATE_SESSION_KEY, '1');
  } catch {
    // The in-memory flag still covers this page.
  }
}

/** Starts the 3-day clock on the first launch and counts later sessions. */
export function bootRatePrompt(now = Date.now()): RatePromptState {
  const open = sessionAlreadyOpen();
  const result = noteLaunch(loadRateState(now), open, now);
  if (result.changed) saveRateState(result.state);
  markSession();
  return result.state;
}

export function hasPendingAutoPrompt(): boolean {
  return pendingAuto;
}

export function acknowledgeAutoPrompt(now = Date.now()): void {
  pendingAuto = false;
  const current = loadRateState(now);
  if (!current) return;
  if (current.lastPromptAt != null && now - current.lastPromptAt < COOLDOWN_MS) return;
  saveRateState({ ...current, lastPromptAt: now });
}

export function rememberRated(now = Date.now()): void {
  const current = loadRateState(now) ?? freshRateState(now);
  saveRateState({ ...current, rated: true });
}

export function trackPositiveMoment(moment: PositiveMoment, paperId?: string, now = Date.now()): void {
  bootRatePrompt(now);
  const current = loadRateState(now) ?? freshRateState(now);
  const result = recordMoment(current, moment, now, paperId);
  saveRateState(result.state);
  if (!result.show || typeof window === 'undefined') return;
  pendingAuto = true;
  window.dispatchEvent(new CustomEvent(RATE_PROMPT_EVENT, { detail: { auto: true } }));
}

/** Profile's Rate us row. Skips the automatic gates. */
export function openRatePrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RATE_PROMPT_EVENT, { detail: { auto: false } }));
}
