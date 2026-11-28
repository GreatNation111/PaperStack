import { detectQuestionNumber } from './cache.js';

/**
 * Keyed paper lookup. A later vector index can return the same bundle;
 * prompt building does not care where the rows came from.
 */
export interface GroundingQuery {
  paperId?: string;
  courseId?: string;
  courseCode?: string;
  departmentId?: string;
  message?: string;
}

export interface GroundedQuestion {
  id: string;
  paperId: string;
  questionNumber: string;
  questionText: string;
  courseCode: string;
  year: string;
  semester: string;
  repeats: boolean;
  repeatYears: string[];
  hasDiagram: boolean;
}

export interface GroundingBundle {
  paperId: string | null;
  courseId: string | null;
  courseCode: string;
  extractionStatus: string | null;
  questions: GroundedQuestion[];
  repeatedNotes: string[];
}

export interface RawExtractedQuestion {
  id: string;
  paperId?: string;
  courseCode?: string;
  academicYear?: string;
  year?: string;
  semester?: string;
  questionNumber?: string;
  questionText?: string;
  hasDiagram?: boolean;
}

export interface RawRepeatAppearance {
  paperId?: string;
  questionNumber?: string;
  questionText?: string;
  academicYear?: string;
}

export interface RawRepeatGroup {
  status?: string;
  canonicalText?: string;
  courseCode?: string;
  years?: string[];
  appearances?: RawRepeatAppearance[];
}

export interface RawGroundingRows {
  paperId?: string | null;
  courseId?: string | null;
  courseCode?: string;
  extraction?: { status?: string | null; questionCount?: number | null } | null;
  questions?: RawExtractedQuestion[];
  groups?: RawRepeatGroup[];
  legacyNotes?: string[];
}

const QUESTION_LIMIT = 12;
const TEXT_LIMIT = 900;
const NOTE_LIMIT = 6;

export function emptyGrounding(query?: GroundingQuery): GroundingBundle {
  return {
    paperId: query?.paperId || null,
    courseId: query?.courseId || null,
    courseCode: query?.courseCode || '',
    extractionStatus: null,
    questions: [],
    repeatedNotes: [],
  };
}

function clean(value: unknown, max = 200): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function norm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function sameNumber(left: string, right: string): boolean {
  const a = left.toLowerCase().replace(/\s+/g, '');
  const b = right.toLowerCase().replace(/\s+/g, '');
  return Boolean(a) && a === b;
}

function samePassage(left: string, right: string): boolean {
  const a = norm(left);
  const b = norm(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const probe = a.slice(0, 80);
  return probe.length >= 40 && (b.startsWith(probe) || a.startsWith(b.slice(0, 80)));
}

function unique(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const text = clean(value, 40);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result;
}

function repeatMatch(question: RawExtractedQuestion, group: RawRepeatGroup): { hit: boolean; years: string[] } {
  const appearances = Array.isArray(group.appearances) ? group.appearances : [];
  const hit = appearances.some((appearance) => {
    const samePaper = appearance.paperId && question.paperId && appearance.paperId === question.paperId
      && sameNumber(String(appearance.questionNumber || ''), String(question.questionNumber || ''));
    return samePaper || samePassage(String(appearance.questionText || ''), String(question.questionText || ''));
  }) || samePassage(String(group.canonicalText || ''), String(question.questionText || ''));
  if (!hit) return { hit: false, years: [] };
  return {
    hit: true,
    years: unique([
      ...(Array.isArray(group.years) ? group.years : []),
      ...appearances.map((appearance) => appearance.academicYear),
    ]),
  };
}

function questionSort(left: GroundedQuestion, right: GroundedQuestion): number {
  const a = left.questionNumber.match(/\d+/)?.[0];
  const b = right.questionNumber.match(/\d+/)?.[0];
  const an = a ? Number(a) : 999;
  const bn = b ? Number(b) : 999;
  if (an !== bn) return an - bn;
  return left.questionNumber.localeCompare(right.questionNumber);
}

export function assembleGrounding(rows: RawGroundingRows): GroundingBundle {
  const groups = (rows.groups || []).filter((group) => !group.status || group.status === 'published');
  const questions: GroundedQuestion[] = [];

  for (const row of rows.questions || []) {
    const questionText = clean(row.questionText, TEXT_LIMIT);
    if (!questionText) continue;
    let repeats = false;
    let repeatYears: string[] = [];
    for (const group of groups) {
      const match = repeatMatch(row, group);
      if (!match.hit) continue;
      repeats = true;
      repeatYears = unique([...repeatYears, ...match.years]);
    }
    questions.push({
      id: row.id,
      paperId: clean(row.paperId, 200),
      questionNumber: clean(row.questionNumber, 16),
      questionText,
      courseCode: clean(row.courseCode, 24) || clean(rows.courseCode, 24),
      year: clean(row.academicYear || row.year, 24),
      semester: clean(row.semester, 24),
      repeats,
      repeatYears,
      hasDiagram: Boolean(row.hasDiagram),
    });
  }

  questions.sort(questionSort);
  const notes = (rows.legacyNotes || [])
    .map((note) => clean(note, 500))
    .filter(Boolean)
    .slice(0, NOTE_LIMIT);

  for (const group of groups) {
    if (notes.length >= NOTE_LIMIT) break;
    const canonical = clean(group.canonicalText, 240);
    if (!canonical) continue;
    const years = unique(Array.isArray(group.years) ? group.years : []);
    const code = clean(group.courseCode, 24);
    notes.push([code, years.length ? `repeats in ${years.join(', ')}` : 'repeats', canonical].filter(Boolean).join(': '));
  }

  return {
    paperId: rows.paperId || null,
    courseId: rows.courseId || null,
    courseCode: clean(rows.courseCode, 24),
    extractionStatus: rows.extraction?.status ? clean(rows.extraction.status, 40) : null,
    questions: questions.slice(0, 40),
    repeatedNotes: notes.slice(0, NOTE_LIMIT),
  };
}

/** Keep the asked question, then the next lowest numbers, capped for the prompt. */
export function limitGrounding(bundle: GroundingBundle, message: string): GroundingBundle {
  const ordered = prioritizeQuestion(bundle, message);
  const focused = focusQuestion(bundle, message);
  let questions = ordered.questions.slice(0, QUESTION_LIMIT);
  if (focused && !questions.some((question) => question.id === focused.id)) {
    questions = [focused, ...questions.slice(0, QUESTION_LIMIT - 1)];
  }
  return { ...ordered, questions };
}

export function focusQuestion(bundle: GroundingBundle, message: string): GroundedQuestion | null {
  const number = detectQuestionNumber(message);
  if (number) {
    const match = bundle.questions.find((question) => sameNumber(question.questionNumber, number));
    if (match) return match;
  }
  if (bundle.questions.length === 1) return bundle.questions[0];
  return null;
}

export function prioritizeQuestion(bundle: GroundingBundle, message: string): GroundingBundle {
  const focused = focusQuestion(bundle, message);
  if (!focused) return bundle;
  return {
    ...bundle,
    questions: [focused, ...bundle.questions.filter((question) => question.id !== focused.id)],
  };
}

export function formatGrounding(bundle: GroundingBundle, options?: { fileAttached?: boolean }): string {
  if (!bundle.questions.length && !bundle.repeatedNotes.length) {
    if (options?.fileAttached) {
      return 'No stored question text yet. The paper file is attached. Read the questions from that file. Do not ask which course. Do not invent the question.';
    }
    if (bundle.paperId) {
      return 'No stored question text for the open paper. If they asked about a numbered question, say you cannot read it and offer a photo. Do not ask which course. Do not invent the question.';
    }
    return 'No paper notes were loaded. Answer from PaperStack facts. Do not invent a course or a count.';
  }

  const lines: string[] = [];
  if (bundle.courseCode) lines.push(`Course: ${bundle.courseCode}`);
  if (bundle.extractionStatus) lines.push(`Extraction status: ${bundle.extractionStatus}`);
  if (bundle.questions.length) {
    lines.push('Questions loaded from PaperStack:');
    for (const question of bundle.questions) {
      const repeat = question.repeats
        ? `Repeats: yes${question.repeatYears.length ? ` (${question.repeatYears.join(', ')})` : ''}`
        : 'Repeats: no';
      const heading = [
        question.questionNumber ? `Question ${question.questionNumber}` : 'Question',
        question.courseCode,
        question.year,
        question.semester,
        repeat,
        question.hasDiagram ? 'Has a diagram.' : '',
      ].filter(Boolean).join(' · ');
      lines.push(heading);
      lines.push(question.questionText);
      lines.push('');
    }
  }
  if (bundle.repeatedNotes.length) {
    lines.push('Repeated-question notes:');
    for (const note of bundle.repeatedNotes) lines.push(`- ${note}`);
  }
  return lines.join('\n').trim().slice(0, 8000);
}
