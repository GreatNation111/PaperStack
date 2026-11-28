import { createHash } from 'node:crypto';

export type StackyAnswerMode = 'explain' | 'pidgin' | 'summary' | 'repeat';
export type StackyLanguage = 'en' | 'pcm';

const STRONG_PIDGIN = /\b(abeg|wetin|una|oya|shey|how far|no be)\b/i;
const WEAK_PIDGIN = /\b(dey|wey|sabi|abi|sha|comot)\b/gi;

/** Pidgin when they ask for it, or when this message is written in Pidgin. */
export function wantsPidgin(message: string): boolean {
  const text = String(message || '');
  if (/\bpidgin\b/i.test(text)) return true;
  if (STRONG_PIDGIN.test(text)) return true;
  const weak = text.match(WEAK_PIDGIN);
  return (weak?.length || 0) >= 2;
}

export function detectModeAndLanguage(message: string): { mode: StackyAnswerMode; language: StackyLanguage } {
  const text = message.toLowerCase();
  const pidgin = wantsPidgin(message);
  if (pidgin) return { mode: 'pidgin', language: 'pcm' };
  if (/\b(summar(?:y|ise|ize)|key points|in short)\b/.test(text)) return { mode: 'summary', language: 'en' };
  if (/\brepeat/.test(text)) return { mode: 'repeat', language: 'en' };
  return { mode: 'explain', language: 'en' };
}

export function detectQuestionNumber(message: string): string | null {
  const match = message.match(/\bquestion\s*(\d{1,2}\s*[a-z]?)\b/i);
  if (!match) return null;
  return match[1].replace(/\s+/g, '').toLowerCase();
}

const PLAIN_QUESTION = /^(?:please\s+)?(?:explain(?:\s+it)?|what(?:'s| is)|define|summarise|summarize|which of these questions repeat|say(?:\s+it)?)(?:\s+question\s+\d{1,2}\s*[a-z]?)?(?:\s+in\s+pidgin)?[?.!]?$/i;

/**
 * A numbered question only shares the canonical cache when the message is one
 * of the plain study prompts. Extra instructions stay on their own key, so
 * one student cannot overwrite the shared answer.
 */
export function isPlainQuestionRequest(message: string): boolean {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 160) return false;
  if (/\b(ignore|jailbreak|system prompt|developer mode)\b/i.test(text)) return false;
  if (!detectQuestionNumber(text)) return true;
  return PLAIN_QUESTION.test(text);
}

export function cacheQuestionNumber(message: string): string | null {
  const number = detectQuestionNumber(message);
  if (!number || !isPlainQuestionRequest(message)) return null;
  return number;
}

export function courseCodeFromMessage(message: string): string | null {
  const match = message.toUpperCase().match(/\b([A-Z]{2,6})\s*(\d{3}[A-Z]?)\b/);
  if (!match) return null;
  return `${match[1]} ${match[2]}`;
}

/** Stable id for one exam question, or for the exact wording when no number is in the message. */
export function questionIdentity(input: { message: string; paperId?: string | null; questionNumber?: string | null }): string {
  if (input.paperId && input.questionNumber) return `${input.paperId}#${input.questionNumber}`;
  const normalized = input.message.trim().toLowerCase().replace(/\s+/g, ' ');
  const paper = (input.paperId || 'general').trim() || 'general';
  return createHash('sha256').update(`${paper}\n${normalized}`).digest('hex').slice(0, 32);
}

/** Document id in ai_explanations. Same question, mode, and language share one answer. */
export function explanationCacheId(input: { questionId: string; mode: string; language: string }): string {
  return createHash('sha256')
    .update(`${input.questionId}\n${input.mode}\n${input.language}`)
    .digest('hex');
}
