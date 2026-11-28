import { courseCodeFromMessage } from './cache.js';

export interface StackyPaperHit {
  id: string;
  code: string;
  title?: string;
  year?: string;
  semester?: string;
  courseId?: string;
  departmentId?: string;
}

export type PaperChoice =
  | { kind: 'one'; paper: StackyPaperHit }
  | { kind: 'choose'; papers: StackyPaperHit[] }
  | { kind: 'none' };

export function compactCourseCode(value: string): string {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function codesMatch(left: string, right: string): boolean {
  const a = compactCourseCode(left);
  const b = compactCourseCode(right);
  return Boolean(a) && a === b;
}

export function yearFromMessage(message: string): string | null {
  const match = message.match(/\b((?:19|20)\d{2})\b/);
  return match ? match[1] : null;
}

export function mentionedCourseCode(
  message: string,
  history: Array<{ role: string; text: string }> = [],
): string | null {
  const direct = courseCodeFromMessage(message);
  if (direct) return direct;
  if (!/\b(check again|look again|look it up|it exists|you said|that course|that paper|have it)\b/i.test(message)) return null;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].role !== 'student') continue;
    const code = courseCodeFromMessage(history[index].text);
    if (code) return code;
  }
  return null;
}

function yearLabel(paper: StackyPaperHit): string {
  return String(paper.year || '').replace(/\s+/g, ' ').trim();
}

function semesterRank(value: string): number {
  const text = value.toLowerCase();
  if (/\b(second|2nd|harmattan|rain)\b/.test(text)) return 2;
  if (/\b(first|1st)\b/.test(text)) return 1;
  return 0;
}

function pickOne(papers: StackyPaperHit[], message: string): StackyPaperHit {
  const wanted = message.toLowerCase();
  const semesterHit = papers.find((paper) => {
    const semester = String(paper.semester || '').toLowerCase();
    if (!semester) return false;
    return wanted.includes(semester) || (/\bfirst\b/.test(wanted) && semesterRank(semester) === 1) || (/\bsecond\b/.test(wanted) && semesterRank(semester) === 2);
  });
  if (semesterHit) return semesterHit;
  return [...papers].sort((left, right) => {
    const year = yearLabel(left).localeCompare(yearLabel(right));
    if (year !== 0) return year;
    return semesterRank(String(left.semester || '')) - semesterRank(String(right.semester || ''));
  })[papers.length - 1];
}

/**
 * One paper, or one year, opens that paper. Several years are listed.
 * A year written in the message narrows the list first.
 */
export function choosePapers(papers: StackyPaperHit[], message: string): PaperChoice {
  const rows = papers.filter((paper) => paper.id);
  if (!rows.length) return { kind: 'none' };
  const year = yearFromMessage(message);
  const pool = year
    ? rows.filter((paper) => yearLabel(paper).includes(year))
    : rows;
  if (year && !pool.length) return { kind: 'none' };
  const years = [...new Set(pool.map(yearLabel).filter(Boolean))];
  if (pool.length === 1 || years.length <= 1) return { kind: 'one', paper: pickOne(pool, message) };
  return { kind: 'choose', papers: pool };
}

export function formatPaperChoices(code: string, papers: StackyPaperHit[]): string {
  const years = [...new Set(papers.map(yearLabel).filter(Boolean))];
  const lines = years.map((year) => `- ${year}`);
  return `${code} is on PaperStack. Which year should I open?\n\n${lines.join('\n')}`;
}

export function formatPaperMissing(code: string): string {
  return `We don't have ${code} on PaperStack yet.`;
}
