export const STACKY_REPORT_REASONS = ['wrong_answer', 'wrong_question', 'not_helpful', 'other'] as const;

export type StackyReportReason = (typeof STACKY_REPORT_REASONS)[number];

const LABELS: Record<StackyReportReason, string> = {
  wrong_answer: 'That answer was wrong',
  wrong_question: 'That was the wrong question',
  not_helpful: 'That answer was not helpful',
  other: 'Something was off with that answer',
};

export function isReportReason(value: string): value is StackyReportReason {
  return (STACKY_REPORT_REASONS as readonly string[]).includes(value);
}

export function reportMemoryText(reason: StackyReportReason, note: string): string {
  const extra = note.replace(/\s+/g, ' ').trim();
  const text = extra ? `${LABELS[reason]}. ${extra}` : `${LABELS[reason]}.`;
  return text.slice(0, 180);
}
