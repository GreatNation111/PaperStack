/**
 * Stacky model routing.
 *
 * Defaults stay on Flash. Set STACKY_MODEL_SMART to a Pro or Gemini 4 id
 * without a code change. Deep ids get thinkingLevel "low" (Gemini 2.5 uses a
 * numeric thinkingBudget, because thinkingLevel errors on those models), a
 * 55s stream timeout inside the 60s Hobby function cap, and streaming.
 *
 * Checked 28 Nov 2026 against ai.google.dev models, pricing, and thinking pages.
 * Text Pro ids: gemini-3.1-pro-preview, gemini-3.1-pro-preview-customtools,
 * gemini-2.5-pro (routes to gemini-3.8-flash from 1 Dec 2026).
 * Gemini 4 text ids: gemini-4-carbon, gemini-4-argon, gemini-4-neon, gemini-4-hydrogen.
 * gemini-3-pro-preview is shut down. gemini-3-pro-image is an image model.
 */

export type StackyTier = 'simple' | 'hard';

export type StackyThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface StackyThinking {
  thinkingLevel?: StackyThinkingLevel;
  thinkingBudget?: number;
}

/** Stream budget. The Vercel function maxDuration is 60s, so deep models stop at 55s. */
export const STACKY_STREAM_TIMEOUT_MS = 50_000;
export const STACKY_DEEP_STREAM_TIMEOUT_MS = 55_000;

const DEEP_IDS = new Set([
  'gemini-3.1-pro-preview',
  'gemini-3.1-pro-preview-customtools',
  'gemini-2.5-pro',
  'gemini-3-pro-preview',
  'gemini-4-carbon',
  'gemini-4-argon',
  'gemini-4-neon',
  'gemini-4-hydrogen',
]);

/** thinkingLevel "minimal" is rejected by Gemini 3.8 Flash, Pro, and Gemini 4. */
const MINIMAL_OK = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
]);

const BUDGET_IDS = new Set([
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
]);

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

export function stackyModelId(model: string): string {
  const bare = model.trim().toLowerCase().split('/').pop() || '';
  return bare.split('?')[0];
}

export function isDeepStackyModel(model: string): boolean {
  const id = stackyModelId(model);
  if (DEEP_IDS.has(id)) return true;
  if (/(image|tts|live|transcribe|lyria|embedding)/.test(id)) return false;
  return /^gemini-\d+(?:\.\d+)?-pro(?:-preview)?(?:-customtools)?$/.test(id);
}

function usesThinkingBudget(id: string): boolean {
  return BUDGET_IDS.has(id) || id.startsWith('gemini-2.5-');
}

/** Output caps. Input is trimmed separately (history, paper notes, memory). */
export function stackyMaxOutput(tier: StackyTier, model = ''): number {
  const deep = model ? isDeepStackyModel(model) : false;
  const fallback = tier === 'simple' ? 1024 : deep ? 4096 : 3072;
  const raw = tier === 'simple' ? process.env.STACKY_MAX_OUTPUT_FAST : process.env.STACKY_MAX_OUTPUT_SMART;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 128) return fallback;
  return Math.min(8192, Math.floor(parsed));
}

export function stackyThinkingLevel(tier: StackyTier): StackyThinkingLevel {
  return tier === 'hard' ? 'low' : 'minimal';
}

/**
 * Pro and Gemini 4 default to high thinking, which is slow and bills every
 * thought token. Stacky pins them to low. Gemini 2.5 gets a numeric budget
 * instead of thinkingLevel.
 */
export function stackyThinkingFor(model: string, tier: StackyTier): StackyThinking {
  const id = stackyModelId(model);
  if (usesThinkingBudget(id)) {
    return { thinkingBudget: tier === 'hard' || isDeepStackyModel(id) ? 2048 : 256 };
  }
  if (isDeepStackyModel(id) || !MINIMAL_OK.has(id)) {
    return { thinkingLevel: 'low' };
  }
  return { thinkingLevel: stackyThinkingLevel(tier) };
}

export function stackyTimeoutMs(model: string): number {
  return isDeepStackyModel(model) ? STACKY_DEEP_STREAM_TIMEOUT_MS : STACKY_STREAM_TIMEOUT_MS;
}
