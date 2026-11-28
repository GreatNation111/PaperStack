import type { StackyTier } from './models.js';
import type { RouterDecision } from './router.js';

export type StackyScope = 'paper' | 'study' | 'product' | 'decline';

export interface StackyFacts {
  freeDaily: number;
  proDaily: number;
  plans: Array<{ name: string; amount: number; detail: string }>;
  whatsappUrl: string;
  supportEmail: string;
  /** Live counts. Omit when the lookup did not return a number. */
  schools?: number;
  departments?: number;
}

export const STACKY_DECLINE_REPLY = "I can't help with that. Ask me a past question and I'll walk you through it.";

const PAPERISH = /\bquestion\s*\d|\bthis (paper|question)\b|\brepeat|\bcame out\b/i;
const PAPER_FOLLOW_UP = /^(?:please\s+)?(?:explain it|say it|try (?:that|again)|and the next|what about|in pidgin|again|continue|next ones|the next ones|keep going)\b/i;

/** A past-paper section is study, not a bulk off-purpose task. */
export function isSectionRequest(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  if (/\bquestions?\s+\d{1,2}\s*(?:to|through|-|–)\s*\d{1,2}\b/i.test(text)) return true;
  if (/\b(whole|entire|all of|all the|every|rest of|the rest|remaining)\b/i.test(text) && /\b(section|questions?|paper)\b/i.test(text)) return true;
  if (/\b(solve|answer|do|attempt|finish)\b/i.test(text) && /\bsection\s+[a-d]\b/i.test(text) && !/\bquestion\s+\d/i.test(text)) return true;
  if (/^(?:please\s+)?(?:continue|next ones|the next ones|keep going)[!.?\s]*$/i.test(text)) return true;
  return false;
}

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
  if (isSectionRequest(text)) return options?.hasPaper ? 'paper' : 'study';
  if (options?.hasPaper && PAPER_FOLLOW_UP.test(text)) return 'paper';
  return 'study';
}

const HARD_REASONS = new Set(['image', 'diagram', 'calculation', 'proof', 'derivation', 'correction', 'follow-up', 'section']);

/** General and off-paper questions stay on the fast tier unless the work is a real calculation or photo. */
export function applyScopeTier(decision: RouterDecision, scope: StackyScope, message = ''): RouterDecision {
  if (scope !== 'decline' && isSectionRequest(message)) {
    return { tier: 'hard', reason: 'section', confident: true };
  }
  if (scope === 'paper') return decision;
  if (HARD_REASONS.has(decision.reason) && decision.tier === 'hard') return decision;
  return {
    tier: 'simple',
    reason: scope === 'decline' ? 'off-topic' : 'general',
    confident: true,
  };
}

/** Five short answers fit in this cap, and in the 60s function limit. */
export const STACKY_SECTION_OUTPUT = 1800;

export function outputCapForScope(base: number, scope: StackyScope, reason: string): number {
  if (reason === 'section') return Math.min(base, STACKY_SECTION_OUTPUT);
  if (HARD_REASONS.has(reason)) return base;
  if (scope === 'paper') return base;
  if (scope === 'decline') return Math.min(base, 160);
  return Math.min(base, 512);
}

export function paperStackFactSheet(facts?: StackyFacts | null): string {
  const lines = [
    'PaperStack facts. Use these words. Do not add features that are not listed here. Do not invent a count.',
    '- PaperStack is past examination questions for Nigerian university students.',
    '- It is not lecture notes, and it is not for one campus only.',
    '- Students open past questions by school, then department, then course.',
    '- They can see which questions repeat across years.',
    '- Stacky explains a past question in plain English, and in Pidgin only when the student writes in Pidgin or asks for it.',
    '- There is an exam timetable with a countdown, and a study plan.',
    '- When they ask what PaperStack is, cover those points and the Pro prices in a few short lines. Do not stop after one sentence.',
  ];
  if (!facts) return lines.join('\n');
  lines.push(`- Free students get ${facts.freeDaily} Stacky explanations a day. Pro gets ${facts.proDaily}. They refill each morning.`);
  if (typeof facts.schools === 'number' && typeof facts.departments === 'number') {
    lines.push(`- Live count: ${facts.schools} ${facts.schools === 1 ? 'school' : 'schools'} and ${facts.departments} ${facts.departments === 1 ? 'department' : 'departments'}.`);
  } else if (typeof facts.departments === 'number') {
    lines.push(`- Live count: ${facts.departments} ${facts.departments === 1 ? 'department' : 'departments'}.`);
  } else if (typeof facts.schools === 'number') {
    lines.push(`- Live count: ${facts.schools} ${facts.schools === 1 ? 'school' : 'schools'}.`);
  }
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
    '- A past paper, a numbered exam question, a past-paper section, repeated questions, or a photo of a question: answer from that paper. For a whole section, answer at most five questions, then offer the next ones.',
    '- A general study question, including a tech question such as the best stack for a mobile app, gets a few lines, then a gentle tie back to their courses only when it fits.',
    '- A question about PaperStack: use the PaperStack facts. Do not invent features.',
    '- For a full essay or assignment to submit, a whole app, chit-chat, or anything adult or harmful, reply with one friendly line that you cannot help, and invite them back to a past question. Do not do the task.',
    'Do not say "this PaperStack paper" unless they asked about the open paper and something on it is missing.',
    'Never ask which course when a paper is already open.',
    'Never say your system refreshed, updated, or just loaded. If a course was missing, look it up and answer.',
    'Do not say a course is missing until a lookup comes back empty. If only one year is listed, open it. Do not ask which year.',
  ].join('\n');
}

export function isBroadProductQuestion(message: string): boolean {
  return /\b(?:tell me (?:all|everything) you know about paperstack|what is paperstack|what does paperstack do|tell me about paperstack|how does paperstack work)\b/i.test(message);
}

function countPhrase(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Short product answer. Counts appear only when a live lookup provided them. */
export function aboutPaperStackReply(facts?: StackyFacts | null): string {
  const lines = [
    'PaperStack is past exam questions for Nigerian university students. You open them by school, department, and course.',
    'It shows which questions come up again across years. Stacky walks you through a question. You can also check your exam timetable and a study plan.',
  ];
  if (facts) {
    lines.push(`Free students get ${facts.freeDaily} Stacky explanations a day. Pro gets ${facts.proDaily}. They refill each morning.`);
    if (facts.plans.length) {
      const prices = facts.plans.map((plan) => `${plan.name} is ₦${plan.amount}`).join('. ');
      lines.push(`Pro plans: ${prices}.`);
    }
    if (typeof facts.schools === 'number' && typeof facts.departments === 'number') {
      lines.push(`Right now PaperStack has ${countPhrase(facts.schools, 'school', 'schools')} and ${countPhrase(facts.departments, 'department', 'departments')}.`);
    } else if (typeof facts.departments === 'number') {
      lines.push(`Right now PaperStack has ${countPhrase(facts.departments, 'department', 'departments')}.`);
    } else if (typeof facts.schools === 'number') {
      lines.push(`Right now PaperStack has ${countPhrase(facts.schools, 'school', 'schools')}.`);
    }
  }
  return lines.join('\n\n');
}

export function scopeUsesFastTier(scope: StackyScope, tier: StackyTier, reason: string): boolean {
  if (HARD_REASONS.has(reason)) return tier === 'simple';
  return scope !== 'paper';
}
