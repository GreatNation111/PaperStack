/**
 * Per-student request windows, on top of the daily ai_usage counter.
 * Defaults: 6 chats a minute, and at most 3 inside any 10 second burst.
 */

export interface RateWindow {
  minuteStart: number;
  minuteCount: number;
  burstStart: number;
  burstCount: number;
}

export interface RateDecision {
  allow: boolean;
  reason: 'ok' | 'minute' | 'burst';
  minuteStart: number;
  minuteCount: number;
  burstStart: number;
  burstCount: number;
}

export interface RateLimits {
  perMinute: number;
  burst: number;
  burstWindowMs: number;
}

function readInt(name: string, fallback: number, min: number, max: number): number {
  const parsed = Number(process.env[name]);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

export function stackyRateLimits(): RateLimits {
  return {
    perMinute: readInt('STACKY_RATE_PER_MINUTE', 6, 1, 60),
    burst: readInt('STACKY_BURST_LIMIT', 3, 1, 20),
    burstWindowMs: readInt('STACKY_BURST_WINDOW_MS', 10_000, 1000, 60_000),
  };
}

export function stackyRateDocId(uid: string): string {
  return uid.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128) || 'unknown';
}

export function decideRate(input: {
  now: number;
  state: RateWindow | null;
  perMinute: number;
  burst: number;
  burstWindowMs: number;
}): RateDecision {
  const minuteStart = Math.floor(input.now / 60_000) * 60_000;
  const burstStart = Math.floor(input.now / input.burstWindowMs) * input.burstWindowMs;
  const minuteCount = input.state && input.state.minuteStart === minuteStart ? input.state.minuteCount : 0;
  const burstCount = input.state && input.state.burstStart === burstStart ? input.state.burstCount : 0;
  if (burstCount >= input.burst) {
    return { allow: false, reason: 'burst', minuteStart, minuteCount, burstStart, burstCount };
  }
  if (minuteCount >= input.perMinute) {
    return { allow: false, reason: 'minute', minuteStart, minuteCount, burstStart, burstCount };
  }
  return {
    allow: true,
    reason: 'ok',
    minuteStart,
    minuteCount: minuteCount + 1,
    burstStart,
    burstCount: burstCount + 1,
  };
}

export function rateLimitMessage(reason: 'minute' | 'burst'): string {
  if (reason === 'burst') return 'Slow down a little, then ask again.';
  return 'Give it a minute, then ask again.';
}
