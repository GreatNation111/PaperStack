import type { StackyTier } from './models.js';
import type { RouterDecision } from './router.js';

export type StackyScope = 'paper' | 'study' | 'product' | 'decline';

export interface StackyFacts {
  freeDaily: number;
  proDaily: number;
  plans: Array<{ name: string; amount: number; detail: string }>;
  whatsappUrl: string;
  supportEmail: string;
}

export const STACKY_DECLINE_REPLY = "I can't help with that. Ask me a past question and I'll walk you through it.";

const PAPERISH = /\bquestion\s*\d|\bthis (paper|question)\b|\brepeat|\bcame out\b/i;
const PAPER_FOLLOW_UP = /^(?:please\s+)?(?:explain it|say it|try (?:that|again)|and the next|what about|in pidgin|again)\b/i;

const PRODUCT = /\bpaperstack\b|\bstacky\b/i;

const DECLINE_PATTERNS = [
  /\b(write|draft|complete|finish)\s+(me\s+)?(a\s+|the\s+|my\s+)?(full\s+|entire\s+|whole\s+)?(essay|assignment|coursework|thesis)\b/i,
  /\bdo my (essay|assignment|coursework|homework|project)\b/i,
  /\bfor (me|us) to submit\b/i,
  /\bso i can submit\b/i,
  /\b\d+\s+(complete\s+|full\s+)?(essays|assignments|projects|chapters)\b/i,
  /\b(write|draft)\s+(me\s+)?(my\s+)?(entire|whole|full)\s+(final[- ]year\s+)?project\b/i,
  /\b(build|code|create)\s+(me\s+)?(a\s+|an\s+|the\s+)?(full\s+|complete\s+|whole\s+)(?:\w+\s+){0,3}(app|application|website|program)\b/i,
  /\b\d{3,5}\s*words?\b/i,
  /\btell me a joke\b/i,
  /\bhow(?:'| i)?s the weather\b/i,
  /\b(porn|nudes?|sex chat|hook ?up)\b/i,
  /^(?:hi|hello|hey|yo|sup|good morning|good evening)[!.?\s]*$/i,
];

export function classifyScope(message: string, options?: { hasPaper?: boolean; hasImage?: boolean }): StackyScope {
  const text = message.trim();
  if (options?.hasImage) return 'paper';
  if (PAPERISH.test(text)) return 'paper';
  if (PRODUCT.test(text) && !PAPERISH.test(text)) return 'product';
  if (DECLINE_PATTERNS.some((pattern) => pattern.test(text))) return 'decline';
  if (options?.hasPaper && PAPER_FOLLOW_UP.test(text)) return 'paper';
  return 'study';
}

const HARD_REASONS = new Set(['image', 'diagram', 'calculation', 'proof', 'derivation', 'correction', 'follow-up']);

/** General and off-paper questions stay on the fast tier unless the work is a real calculation or photo. */
export function applyScopeTier(decision: RouterDecision, scope: StackyScope): RouterDecision {
  if (scope === 'paper') return decision;
  if (HARD_REASONS.has(decision.reason) && decision.tier === 'hard') return decision;
  return {
    tier: 'simple',
    reason: scope === 'decline' ? 'off-topic' : 'general',
    confident: true,
  };
}

export function outputCapForScope(base: number, scope: StackyScope, reason: string): number {
  if (HARD_REASONS.has(reason)) return base;
  if (scope === 'paper') return base;
  if (scope === 'decline') return Math.min(base, 160);
  return Math.min(base, 512);
}

export function paperStackFactSheet(facts?: StackyFacts | null): string {
  const lines = [
    'PaperStack facts. Use these words. Do not add features that are not listed here.',
    '- PaperStack is past examination questions for Nigerian university students.',
    '- It is not lecture notes, and it is not for one campus only.',
    '- Students open past papers by course, see which questions repeat across years, and check an exam timetable with a countdown.',
    '- Stacky explains a past question, in English or Pidgin.',
  ];
  if (!facts) return lines.join('\n');
  lines.push(`- Free students get ${facts.freeDaily} Stacky explanations a day. Pro gets ${facts.proDaily}. They refill each morning.`);
  if (facts.plans.length) {
    lines.push('- Pro plans:');
    for (const plan of facts.plans) {
      const detail = plan.detail.replace(/\s+/g, ' ').trim();
      lines.push(`  - ${plan.name}: ₦${plan.amount}.${detail ? ` ${detail}` : ''}`);
    }
  }
  if (facts.whatsappUrl) lines.push(`- WhatsApp help: ${facts.whatsappUrl}`);
  if (facts.supportEmail) lines.push(`- Email help: ${facts.supportEmail}`);
  return lines.join('\n');
}

export function scopePolicyText(): string {
  return [
    'What you answer:',
    '- A past paper, a numbered exam question, repeated questions, or a photo of a question: answer from that paper.',
    '- A general study question, including a tech question such as the best stack for a mobile app, gets a few lines, then a gentle tie back to their courses only when it fits.',
    '- A question about PaperStack: use the PaperStack facts. Do not invent features.',
    '- For a full essay or assignment to submit, a whole app, chit-chat, or anything adult or harmful, reply with one friendly line that you cannot help, and invite them back to a past question. Do not do the task.',
    'Do not say "this PaperStack paper" unless they asked about the open paper and something on it is missing.',
    'Never ask which course when a paper is already open.',
  ].join('\n');
}

export function scopeUsesFastTier(scope: StackyScope, tier: StackyTier, reason: string): boolean {
  if (HARD_REASONS.has(reason)) return tier === 'simple';
  return scope !== 'paper';
}
