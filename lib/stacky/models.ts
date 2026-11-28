/**
 * Stacky model routing.
 *
 * Fast (simple recall, definitions, Pidgin, summaries): Gemini 3.5 Flash-Lite.
 * Smart (calculations, proofs, photos, corrections): Gemini 3.8 Flash, the
 * current best stable Flash tier and the model this repo already uses for
 * paper extraction. Both ids can be replaced without a code change.
 *
 * Paid-tier list prices checked November 2026, per 1M tokens, input then output:
 * - gemini-3.5-flash-lite: $0.30 / $2.50
 * - gemini-3.8-flash: $0.75 / $3.75 through 31 Dec 2026, then $1.50 / $7.50
 */

export type StackyTier = 'simple' | 'hard';

const ON = new Set(['1', 'true', 'yes', 'on']);

export function stackyEnabled(): boolean {
  return ON.has((process.env.STACKY_ENABLED || '').trim().toLowerCase());
}

export function stackyModels(): { fast: string; smart: string } {
  return {
    fast: (process.env.STACKY_MODEL_FAST || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite',
    smart: (process.env.STACKY_MODEL_SMART || 'gemini-3.8-flash').trim() || 'gemini-3.8-flash',
  };
}

export function stackyModelForTier(tier: StackyTier): string {
  const models = stackyModels();
  return tier === 'hard' ? models.smart : models.fast;
}

/** Output caps. Input is trimmed separately (history, paper notes, memory). */
export function stackyMaxOutput(tier: StackyTier): number {
  const fallback = tier === 'simple' ? 1024 : 3072;
  const raw = tier === 'simple' ? process.env.STACKY_MAX_OUTPUT_FAST : process.env.STACKY_MAX_OUTPUT_SMART;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 128) return fallback;
  return Math.min(8192, Math.floor(parsed));
}

export function stackyThinkingLevel(tier: StackyTier): 'minimal' | 'low' {
  return tier === 'hard' ? 'low' : 'minimal';
}
