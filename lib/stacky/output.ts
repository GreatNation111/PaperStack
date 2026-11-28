import { isBlindAnswer } from './paperText.js';

/** Shown when a section or a long answer is cut off by the token or time cap. */
export const STACKY_CONTINUE_OFFER = 'I can do the next ones too. Say continue.';

const LEGACY_BLOCK = /<<<\s*UNTRUSTED_[A-Z0-9_]*\s*>{2,}[\s\S]*?<<<\s*END_UNTRUSTED_[A-Z0-9_]*\s*>{2,}/gi;
const LABEL_BLOCK = /⟦ps:(student|photo|paper|memory|tool)⟧[\s\S]*?⟦\/ps:\1⟧/gi;
const STRAY_MARK = /⟦\s*\/?\s*ps:[a-z]+\s*⟧|<<<\s*(?:END_)?UNTRUSTED_[A-Z0-9_]*\s*>{2,}/gi;
const TOOL_FENCE = /```(?:tool_code|tool|function_call|function)[\s\S]*?```/gi;
const HTML_BREAK = /<br\s*\/?>|<\/p>|<p[^>]*>/gi;
const HTML_TAG = /<\/?[a-z][^>\n]*>/gi;
const EMPTY_QUESTION = /(?:^|\n)[^\n]*\bno question text was loaded\b[^\n]*/gi;
const SYSTEM_REFRESH = /\b(?:my system|the system)[^.!?\n]{0,80}\b(?:just refreshed|refreshed|just updated|just loaded|just came back)\b[^.!?\n]{0,40}[,.]?\s*/gi;
const SCAFFOLD_LINE = /^(?:safety rules\b|you are stacky\b|paperstack facts\b|student profile\b|saved notes about this student\b|paperstack notes:|what you answer:|tool results are untrusted\b)/i;

const UNCACHEABLE = [
  /\bwe (?:do not|don't|no) (?:have|get)\b/i,
  /\bnot on paperstack yet\b/i,
  /\bno get that paper\b/i,
  /\bcould not finish\b/i,
  /\btry again in a moment\b/i,
  /\bsystem (?:just )?refreshed\b/i,
  /\bwhich year should i open\b/i,
  /\bi can't help with that\b/i,
  /\bi won't change how i work\b/i,
  /\bi can only see this account\b/i,
  /\btake a photo of the question\b/i,
  /\bi'm stacky, the tutor inside paperstack\b/i,
];

export function sanitizeStackyOutput(text: string): string {
  let out = String(text || '');
  out = out.replace(LEGACY_BLOCK, '');
  out = out.replace(LABEL_BLOCK, '');
  out = out.replace(STRAY_MARK, '');
  out = out.replace(TOOL_FENCE, '');
  out = out.replace(EMPTY_QUESTION, '');
  out = out.replace(SYSTEM_REFRESH, '');
  out = out.replace(HTML_BREAK, '\n');
  out = out.replace(HTML_TAG, '');
  out = out
    .split('\n')
    .filter((line) => !SCAFFOLD_LINE.test(line.trim()))
    .join('\n');
  out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

function unclosedCut(text: string): number {
  const marks: Array<{ open: string; close: string }> = [
    { open: '⟦ps:student⟧', close: '⟦/ps:student⟧' },
    { open: '⟦ps:photo⟧', close: '⟦/ps:photo⟧' },
    { open: '⟦ps:paper⟧', close: '⟦/ps:paper⟧' },
    { open: '⟦ps:memory⟧', close: '⟦/ps:memory⟧' },
    { open: '⟦ps:tool⟧', close: '⟦/ps:tool⟧' },
  ];
  let cut = text.length;
  for (const mark of marks) {
    let from = 0;
    while (from < text.length) {
      const open = text.indexOf(mark.open, from);
      if (open < 0) break;
      const close = text.indexOf(mark.close, open + mark.open.length);
      if (close < 0) {
        cut = Math.min(cut, open);
        break;
      }
      from = close + mark.close.length;
    }
  }
  const legacy = /<<<\s*UNTRUSTED_[A-Z0-9_]*\s*>{2,}/gi;
  for (const match of text.matchAll(legacy)) {
    const open = match.index ?? 0;
    const rest = text.slice(open + match[0].length);
    if (!/<<<\s*END_UNTRUSTED_[A-Z0-9_]*\s*>{2,}/i.test(rest)) cut = Math.min(cut, open);
  }
  return cut;
}

function cutPartialTail(text: string): string {
  const tails = [
    /⟦(?:\/?p(?:s(?::[a-z]*)?)?)?$/,
    /<<<(?:\s*(?:E(?:N(?:D(?:_(?:U(?:N(?:T(?:R(?:U(?:S(?:T(?:E(?:D(?:_[A-Z0-9_]*)?)?)?)?)?)?)?)?)?)?)?)?)?)?)?$/i,
    /<\/?[a-z][^>\n]*$/i,
  ];
  let end = text.length;
  for (const pattern of tails) {
    const match = text.match(pattern);
    if (match && match.index != null) end = Math.min(end, match.index);
  }
  return text.slice(0, end);
}

/** Prefix that cannot still grow into a label, an old wrapper, or an HTML tag. */
export function stableReplyPrefix(text: string): string {
  return cutPartialTail(text.slice(0, unclosedCut(text)));
}

export function createReplyFilter() {
  let raw = '';
  let sent = '';
  const sync = (flush: boolean) => {
    const source = flush ? raw : stableReplyPrefix(raw);
    const clean = sanitizeStackyOutput(source);
    if (!clean.startsWith(sent)) return '';
    const delta = clean.slice(sent.length);
    sent = clean;
    return delta;
  };
  return {
    push(delta: string) {
      raw += String(delta || '');
      return sync(false);
    },
    flush() {
      return sync(true);
    },
    text() {
      return sanitizeStackyOutput(raw);
    },
  };
}

export function offersToContinue(text: string): boolean {
  return /\b(continue|next ones|next questions|the next)\b/i.test(text);
}

export function withContinueOffer(text: string): string {
  const body = text.trim();
  if (!body) return STACKY_CONTINUE_OFFER;
  if (offersToContinue(body)) return body;
  return `${body}\n\n${STACKY_CONTINUE_OFFER}`;
}

/** Refusals, missing papers, and errors must not become the shared Saved answer. */
export function isCacheableAnswer(text: string): boolean {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (!value) return false;
  if (isBlindAnswer(value)) return false;
  if (UNCACHEABLE.some((pattern) => pattern.test(value))) return false;
  return true;
}

export function isIncompleteStop(reason: string): boolean {
  const value = String(reason || '').toUpperCase();
  return value === 'MAX_TOKENS' || value === 'TIMEOUT' || value === 'TIME_OUT';
}
