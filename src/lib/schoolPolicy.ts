import { resolvePricingConfig, validatePricingDraft, type ResolvedPricing } from './pricingPlans.js';
export type SchoolPolicy = {
  currentSession?: string;
  currentSemester?: '1st' | '2nd';
  repeated?: boolean;
  contributions?: boolean;
  scale?: 4 | 5;
  semester?: number;
  exam_week?: number;
  full_session?: number;
  freeDailyLimit?: number;
  proDailyLimit?: number;
};
export function effectivePricing(pricing: ResolvedPricing, policy: SchoolPolicy = {}): ResolvedPricing {
  const plans = pricing.plans.map((plan) => ({ ...plan, amount: policy[plan.id] ?? plan.amount }));
  const stacky = {
    ...pricing.stacky,
    freeDailyLimit: policy.freeDailyLimit ?? pricing.stacky.freeDailyLimit,
    proDailyLimit: policy.proDailyLimit ?? pricing.stacky.proDailyLimit,
  };
  const next = resolvePricingConfig({ ...pricing, plans, stacky });
  return { ...next, legacyAmount: pricing.legacyAmount, plansPersisted: pricing.plansPersisted };
}
export function validatePolicy(raw: unknown, base: ResolvedPricing): SchoolPolicy {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid school settings.');
  const patch = raw as SchoolPolicy;
  for (const [key, value] of Object.entries(patch)) {
    if (
      key === 'currentSession' &&
      typeof value === 'string' &&
      /^\d{4}\/\d{4}$/.test(value) &&
      Number(value.slice(5)) === Number(value.slice(0, 4)) + 1
    )
      continue;
    if (key === 'currentSemester' && (value === '1st' || value === '2nd')) continue;
    if (['contributions', 'repeated'].includes(key) && typeof value === 'boolean') continue;
    if (key === 'scale' && (value === 4 || value === 5)) continue;
    if (
      ['exam_week', 'semester', 'full_session', 'freeDailyLimit', 'proDailyLimit'].includes(key) &&
      Number.isSafeInteger(value)
    )
      continue;
    throw Error('Check ' + key + ' in school settings.');
  }
  const candidate = {
    ...base,
    plans: base.plans.map((p) => ({ ...p, amount: patch[p.id] ?? p.amount })),
    stacky: {
      ...base.stacky,
      freeDailyLimit: patch.freeDailyLimit ?? base.stacky.freeDailyLimit,
      proDailyLimit: patch.proDailyLimit ?? base.stacky.proDailyLimit,
    },
  };
  const problem = validatePricingDraft(candidate);
  if (problem) throw Error(problem);
  return patch;
}
