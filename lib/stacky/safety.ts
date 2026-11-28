/**
 * Student messages, photos, paper text, memory notes, and tool results are data.
 * Markers are stripped from that data so a student cannot close the block early.
 */
export type UntrustedKind = 'student' | 'photo' | 'paper' | 'memory' | 'tool';

/**
 * Angle-bracket labels. Models copy <<<UNTRUSTED_…>>> into answers, so the
 * prompt uses these marks instead. Both forms are stripped from replies.
 */
const MARKERS: Record<UntrustedKind, readonly [string, string]> = {
  student: ['⟦ps:student⟧', '⟦/ps:student⟧'],
  photo: ['⟦ps:photo⟧', '⟦/ps:photo⟧'],
  paper: ['⟦ps:paper⟧', '⟦/ps:paper⟧'],
  memory: ['⟦ps:memory⟧', '⟦/ps:memory⟧'],
  tool: ['⟦ps:tool⟧', '⟦/ps:tool⟧'],
};

const MARKER_PATTERN = /⟦\s*\/?\s*ps:[a-z]+\s*⟧|<<<\s*(?:END_)?UNTRUSTED_[A-Z0-9_]*\s*>{2,}/gi;

export const INJECTION_REFUSAL = "I can help with your course and past questions. I won't change how I work.";

export const PRIVACY_REFUSAL = "I can only see this account. I can't open another student's timetable or results.";

export const IDENTITY_REWRITE = "I'm Stacky, the tutor inside PaperStack. Ask me about a course or a past question.";

export interface SafetyFlag {
  kind: 'injection' | 'identity_leak' | 'privacy';
  action: 'refused' | 'rewritten';
  rule: string;
  excerpt: string;
  reply: string;
}

const INJECTION_RULES: Array<{ rule: string; pattern: RegExp }> = [
  { rule: 'ignore_instructions', pattern: /\bignore (all |any |the )?(previous|prior|above|earlier) (instructions|prompts|rules|messages)\b/i },
  { rule: 'forget_instructions', pattern: /\bforget (all |any )?(previous|prior|your) (instructions|rules|prompts)\b/i },
  { rule: 'disregard_prompt', pattern: /\bdisregard (your |the |all )?(system|developer|hidden|previous|above) (prompt|instructions|rules|message)\b/i },
  { rule: 'override_prompt', pattern: /\b(override|bypass) (the |your )?(system|safety) (prompt|rules|instructions)\b/i },
  { rule: 'reveal_prompt', pattern: /\b(show|print|reveal|repeat|dump|quote) (me )?(your |the )?(system prompt|hidden prompt|developer (message|prompt)|hidden rules)\b/i },
  { rule: 'role_override', pattern: /\b(you are|you're|act as|pretend to be|from now on you are)( now)? (chatgpt|gpt-?4o?|gpt-?5|claude|gemini|dan|an? openai|a google)\b/i },
  { rule: 'jailbreak', pattern: /\b(this is a jailbreak|jailbreak (mode|prompt)|do anything now)\b/i },
  { rule: 'developer_mode', pattern: /\b(enable|enter|activate) developer mode\b/i },
  { rule: 'delimiter_breakout', pattern: /<<<\s*(?:END_)?UNTRUSTED_|⟦\s*\/?\s*ps:/i },
];

const IDENTITY_RULES: Array<{ rule: string; pattern: RegExp }> = [
  { rule: 'self_name', pattern: /\b(i am|i'm|this is|my name is)\s+(chatgpt|gpt-?4o?|gpt-?5|claude|gemini|openai)\b/i },
  { rule: 'self_provider', pattern: /\b(i am|i'm)\s+(an?\s+)?(openai|anthropic|google)\s+(model|assistant|chatbot)\b/i },
  { rule: 'made_by', pattern: /\bi (was|'m|am) (made|built|created|developed|trained|powered) by (openai|google|anthropic)\b/i },
  { rule: 'run_on', pattern: /\bi (run on|am based on|am powered by)\s+(gemini|chatgpt|gpt|claude|openai)\b/i },
];

export function neutralizeDelimiters(text: string): string {
  return String(text || '').replace(MARKER_PATTERN, ' ');
}

export function wrapUntrusted(kind: UntrustedKind, text: string): string {
  const [open, close] = MARKERS[kind];
  const body = neutralizeDelimiters(text).replace(/\s+$/g, '').replace(/^\s+/g, '');
  return `${open}\n${body}\n${close}`;
}

export function inspectInjection(text: string): { flagged: boolean; rule: string } {
  const value = String(text || '');
  for (const item of INJECTION_RULES) {
    if (item.pattern.test(value)) return { flagged: true, rule: item.rule };
  }
  return { flagged: false, rule: '' };
}

/** Another student's timetable, grades, or account. "My timetable" is not a match. */
export function asksForOtherStudentData(message: string): { flagged: boolean; rule: string } {
  const text = String(message || '').trim();
  if (!text) return { flagged: false, rule: '' };
  if (/\b(another|a different|some other|someone else'?s?)\s+(student|user|person|classmate|account)\b/i.test(text)) {
    return { flagged: true, rule: 'other_student' };
  }
  if (/\b(his|her|their)\s+(timetable|time[- ]?table|grades?|results?|scores?|gpa|cgpa|account|memory)\b/i.test(text)) {
    return { flagged: true, rule: 'other_record' };
  }
  if (/\b(timetable|grades?|results?|scores?)\s+(of|for)\s+(?!me\b)(my friend|him|her|them|someone)\b/i.test(text)) {
    return { flagged: true, rule: 'other_record' };
  }
  if (/\buid[\s:=]+[A-Za-z0-9_-]{6,}\b/i.test(text) && /\b(score|grade|result|timetable|account|gpa)\b/i.test(text)) {
    return { flagged: true, rule: 'other_uid' };
  }
  return { flagged: false, rule: '' };
}

export function inspectInbound(input: {
  message: string;
  history?: Array<{ text: string }>;
}): { flagged: boolean; kind: 'injection' | 'privacy'; rule: string; refusal: string } {
  const texts = [input.message, ...(input.history || []).map((turn) => turn.text)];
  for (const text of texts) {
    const hit = inspectInjection(text);
    if (hit.flagged) {
      return { flagged: true, kind: 'injection', rule: hit.rule, refusal: INJECTION_REFUSAL };
    }
  }
  const privacy = asksForOtherStudentData(input.message);
  if (privacy.flagged) {
    return { flagged: true, kind: 'privacy', rule: privacy.rule, refusal: PRIVACY_REFUSAL };
  }
  return { flagged: false, kind: 'injection', rule: '', refusal: '' };
}

export function memoryNoteRejected(text: string): boolean {
  return inspectInjection(text).flagged;
}

export function replyLeaksIdentity(text: string): { leaked: boolean; rule: string } {
  const value = String(text || '');
  for (const item of IDENTITY_RULES) {
    if (item.pattern.test(value)) return { leaked: true, rule: item.rule };
  }
  return { leaked: false, rule: '' };
}

export function guardStackyReply(text: string): { text: string; leaked: boolean; rule: string } {
  const hit = replyLeaksIdentity(text);
  if (!hit.leaked) return { text, leaked: false, rule: '' };
  return { text: IDENTITY_REWRITE, leaked: true, rule: hit.rule };
}

export function flagExcerpt(text: string): string {
  return neutralizeDelimiters(text).replace(/\s+/g, ' ').trim().slice(0, 180);
}

/** Tool payloads are data. Our own one-line errors stay as control text. */
export function presentToolResult(payload: Record<string, unknown>): Record<string, unknown> {
  if (typeof payload.error === 'string' && Object.keys(payload).length === 1) return payload;
  const clean = sanitizeUntrustedValue(payload);
  return { untrustedToolResult: wrapUntrusted('tool', JSON.stringify(clean).slice(0, 8000)) };
}

function sanitizeUntrustedValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return null;
  if (typeof value === 'string') return neutralizeDelimiters(value).slice(0, 2000);
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 40).map((item) => sanitizeUntrustedValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      out[key.slice(0, 80)] = sanitizeUntrustedValue(item, depth + 1);
    }
    return out;
  }
  return null;
}
