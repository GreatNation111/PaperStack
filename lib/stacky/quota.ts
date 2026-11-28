import { stackyDailyLimit, stackyDayKey, type ResolvedPricing } from '../../src/lib/pricingPlans.js';

export interface QuotaDecision {
  allow: boolean;
  counted: boolean;
  used: number;
  remaining: number;
  limit: number;
}

export function stackyUsageDocId(uid: string, now = new Date()): string {
  const safe = uid.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128);
  return `${safe}_${stackyDayKey(now)}`;
}

export function limitForStudent(isPro: boolean, pricing: Pick<ResolvedPricing, 'stacky'>): number {
  return stackyDailyLimit(isPro, pricing);
}

/**
 * A shared-cache hit is free, including when the student is already at the
 * daily limit. A fresh answer spends one. `used` in the result is the count
 * after this decision.
 */
export function decideQuota(input: { used: number; limit: number; cacheHit: boolean }): QuotaDecision {
  const limit = Math.max(0, Math.floor(Number(input.limit) || 0));
  const used = Math.max(0, Math.floor(Number(input.used) || 0));
  if (input.cacheHit) {
    return {
      allow: true,
      counted: false,
      used,
      remaining: Math.max(0, limit - used),
      limit,
    };
  }
  if (used >= limit) {
    return { allow: false, counted: false, used, remaining: 0, limit };
  }
  const next = used + 1;
  return {
    allow: true,
    counted: true,
    used: next,
    remaining: Math.max(0, limit - next),
    limit,
  };
}
