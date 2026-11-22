export const FREE_DAILY_EXPLANATIONS = 3;
export const PRO_DAILY_EXPLANATIONS = 30;

const STORAGE_KEY = 'paperstack_stacky_usage_v1';

export interface StackyUsage {
  day: string;
  used: number;
  saved: Record<string, string>;
}

export function lagosDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function dailyLimit(isPro: boolean): number {
  return isPro ? PRO_DAILY_EXPLANATIONS : FREE_DAILY_EXPLANATIONS;
}

export function emptyUsage(now = new Date()): StackyUsage {
  return { day: lagosDay(now), used: 0, saved: {} };
}

export function normalizeUsage(value: unknown, now = new Date()): StackyUsage {
  const today = lagosDay(now);
  if (!value || typeof value !== 'object') return emptyUsage(now);
  const record = value as Partial<StackyUsage>;
  const saved = record.saved && typeof record.saved === 'object' ? record.saved : {};
  const cleanSaved: Record<string, string> = {};
  for (const [key, text] of Object.entries(saved)) {
    if (typeof text === 'string' && text) cleanSaved[key] = text;
  }
  if (record.day !== today) return { day: today, used: 0, saved: cleanSaved };
  return { day: today, used: Math.max(0, Number(record.used) || 0), saved: cleanSaved };
}

export function readUsage(now = new Date()): StackyUsage {
  if (typeof localStorage === 'undefined') return emptyUsage(now);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeUsage(raw ? JSON.parse(raw) : null, now);
  } catch {
    return emptyUsage(now);
  }
}

export function writeUsage(usage: StackyUsage) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(usage));
}

export function savedAnswer(usage: StackyUsage, cacheKey: string): string | null {
  return usage.saved[cacheKey] || null;
}

export function explanationsLeft(usage: StackyUsage, isPro: boolean): number {
  return Math.max(0, dailyLimit(isPro) - usage.used);
}

/** A saved answer is free. A new one spends one explanation for today. */
export function spendExplanation(usage: StackyUsage, cacheKey: string, text: string, isPro: boolean, now = new Date()): {
  usage: StackyUsage;
  counted: boolean;
  blocked: boolean;
} {
  const current = normalizeUsage(usage, now);
  if (current.saved[cacheKey]) {
    return { usage: current, counted: false, blocked: false };
  }
  if (current.used >= dailyLimit(isPro)) {
    return { usage: current, counted: false, blocked: true };
  }
  const next: StackyUsage = {
    day: current.day,
    used: current.used + 1,
    saved: { ...current.saved, [cacheKey]: text },
  };
  return { usage: next, counted: true, blocked: false };
}

export function limitLabel(remaining: number, isPro: boolean): string {
  if (remaining <= 0) return isPro ? 'None left today' : 'No free ones left today';
  if (isPro) return remaining === 1 ? '1 left today' : `${remaining} left today`;
  return remaining === 1 ? '1 free left today' : `${remaining} free left today`;
}
