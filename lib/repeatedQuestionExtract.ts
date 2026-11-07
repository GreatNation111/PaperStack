import { createHash } from 'node:crypto';

export type RepeatClassification = 'exact' | 'near';

export interface ExtractedQuestion {
  questionNumber: string;
  pageNumber: number | null;
  questionText: string;
  hasDiagram: boolean;
}

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface PaperQuestion extends ExtractedQuestion {
  paperId: string;
  paperTitle?: string;
  pdfUrl?: string;
  storagePath?: string;
  courseId: string;
  courseCode: string;
  courseTitle?: string;
  departmentId?: string;
  departmentIds: string[];
  level?: string;
  option?: string | null;
  semester?: string;
  examType?: string;
  academicYear?: string;
  academicYearKey?: string;
}

export interface SeedAppearance {
  paperId: string;
  paperTitle?: string;
  pdfUrl?: string;
  storagePath?: string;
  pageNumber?: number | null;
  questionNumber?: string;
  academicYear?: string;
  academicYearKey?: string;
  semester?: string;
  examType?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  questionText?: string;
  hasDiagram?: boolean;
}

export interface SeedGroup {
  id: string;
  seedKey: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  departmentId: string | null;
  departmentIds: string[];
  level: string | null;
  option: string | null;
  classification: RepeatClassification;
  status: 'pending';
  canonicalText: string;
  seedCanonicalText: string;
  appearanceCount: number;
  years: string[];
  semesters: string[];
  examTypes: string[];
  appearances: SeedAppearance[];
  confidence: number;
  source: 'seed';
  sourceFilePaths: string[];
  publishedAt: null;
}

export interface ExistingSeedGroup {
  id: string;
  courseId?: string | null;
  status?: string | null;
  source?: string | null;
  canonicalText?: string | null;
  seedCanonicalText?: string | null;
}

export interface SeedWritePlan {
  action: 'create' | 'update' | 'skip';
  id: string;
  reason?: string;
  group: SeedGroup;
}

const CONTENT_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'been',
  'being', 'into', 'your', 'you', 'its', 'their', 'than', 'then', 'when', 'where',
  'which', 'what', 'how', 'who', 'not', 'does', 'did', 'any', 'out', 'all',
]);

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
};

const DIAGRAM_PATTERN = /\b(diagram|sketch|figure|graph|circuit|draw|construct|illustrat\w*)\b/i;

export function uniqueSorted(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

export function normalizeCode(value?: string | null): string {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeLevelLabel(value?: string | null): string {
  const match = String(value || '').match(/(100|200|300|400|500)/);
  return match ? `${match[1]}L` : '';
}

export function normalizeSemesterLabel(value?: string | null): string {
  const raw = String(value || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return '';
  if (/(^|[^a-z])(first|1st)([^a-z]|$)|harmattan/.test(lower)) return 'First';
  if (/(^|[^a-z])(second|2nd)([^a-z]|$)|rain/.test(lower)) return 'Second';
  if (lower === 'first' || lower === 'second') return raw[0].toUpperCase() + raw.slice(1).toLowerCase();
  return raw;
}

export function storagePathFromPdfUrl(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const match = parsed.pathname.match(/\/o\/(.+)$/);
    return match ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function normalizeQuestionText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\(\s*\d+\s*(?:mks|marks|mark)\s*\)/g, ' ')
    .replace(/\b\d+\s*(?:mks|marks|mark)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function contentTokens(value: string): string[] {
  return normalizeQuestionText(value)
    .split(' ')
    .filter((token) => token.length > 2 && !CONTENT_STOPWORDS.has(token) && !/^\d+$/.test(token));
}

function multisetDice(left: string[], right: string[]): number {
  if (!left.length || !right.length) return 0;
  const counts = new Map<string, number>();
  for (const token of left) counts.set(token, (counts.get(token) || 0) + 1);
  let overlap = 0;
  const seen = new Map<string, number>();
  for (const token of right) {
    const available = counts.get(token) || 0;
    const used = seen.get(token) || 0;
    if (used < available) {
      overlap += 1;
      seen.set(token, used + 1);
    }
  }
  return (2 * overlap) / (left.length + right.length);
}

function trigrams(value: string): string[] {
  const compact = value.replace(/\s+/g, '');
  if (compact.length < 3) return compact ? [compact] : [];
  const grams: string[] = [];
  for (let index = 0; index < compact.length - 2; index += 1) grams.push(compact.slice(index, index + 3));
  return grams;
}

export function questionSimilarity(left: string, right: string): number {
  const a = normalizeQuestionText(left);
  const b = normalizeQuestionText(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const tokenScore = multisetDice(contentTokens(a), contentTokens(b));
  const gramScore = multisetDice(trigrams(a), trigrams(b));
  return Math.round((tokenScore * 0.72 + gramScore * 0.28) * 1000) / 1000;
}

export function textsRepeat(left: string, right: string): { score: number; classification: RepeatClassification } | null {
  const score = questionSimilarity(left, right);
  const shared = sharedTokenCount(left, right);
  if (score >= 0.93) return { score, classification: 'exact' };
  if (score >= 0.84 && shared >= 4) return { score, classification: 'near' };
  if (score >= 0.8 && shared >= 6) return { score, classification: 'near' };
  return null;
}

function sharedTokenCount(left: string, right: string): number {
  const rightCounts = new Map<string, number>();
  for (const token of contentTokens(right)) rightCounts.set(token, (rightCounts.get(token) || 0) + 1);
  let shared = 0;
  for (const token of contentTokens(left)) {
    const count = rightCounts.get(token) || 0;
    if (count > 0) {
      shared += 1;
      rightCounts.set(token, count - 1);
    }
  }
  return shared;
}

function hasDiagram(text: string): boolean {
  return DIAGRAM_PATTERN.test(text);
}

function cleanLine(value: string): string {
  return String(value || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

interface QuestionStart {
  number: string;
  rest: string;
}

function matchQuestionStart(line: string): QuestionStart | null {
  const text = cleanLine(line).replace(/^[•·\-–—]+\s*/, '');
  if (!text) return null;
  const ocrOne = text.match(/^[lI]\s*\(\s*a\s*\)\s*(.*)$/);
  if (ocrOne) return { number: '1', rest: ocrOne[1] || '' };

  const worded = text.match(/^(?:question|q)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b[:.)\-]?\s*(.*)$/i);
  if (worded) return { number: NUMBER_WORDS[worded[1].toLowerCase()], rest: worded[2] || '' };

  const labelled = text.match(/^(?:question|q)\s*(?:no\.?|number)?\s*(\d{1,2})\b[:.)\-]*\s*(.*)$/i);
  if (labelled) {
    const number = Number(labelled[1]);
    if (number >= 1 && number <= 60) return { number: String(number), rest: labelled[2] || '' };
  }

  const numbered = text.match(/^(\d{1,2})\s*(?:[\.)]|:)\s*(.*)$/);
  if (numbered) {
    const number = Number(numbered[1]);
    const rest = numbered[2] || '';
    if (number >= 1 && number <= 60 && (/^[A-Za-z(]/.test(rest) || rest === '')) {
      return { number: String(number), rest };
    }
  }

  const glued = text.match(/^(\d{1,2})\s*([a-z])\s*[\.)]\s+(.*)$/i);
  if (glued) {
    const number = Number(glued[1]);
    if (number >= 1 && number <= 60) return { number: String(number), rest: `(${glued[2].toLowerCase()}) ${glued[3] || ''}`.trim() };
  }

  const paren = text.match(/^(\d{1,2})\s*\(\s*[a-z]\s*\)\s*(.*)$/i);
  if (paren) {
    const number = Number(paren[1]);
    if (number >= 1 && number <= 60) return { number: String(number), rest: text.replace(/^(\d{1,2})\s*/, '') };
  }
  return null;
}

function isSubpartLine(line: string): boolean {
  return /^(?:\(?\s*[b-h]\s*\)?\s*[\.)]|[ivx]{1,4}\s*[\.)]|\(\s*[ivx]{1,4}\s*\))/i.test(cleanLine(line));
}

function isFooterLine(line: string): boolean {
  const text = cleanLine(line);
  if (!text) return false;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(text)) return true;
  if (/\bpage\s+\d+\s*$/i.test(text) && text.length < 80) return true;
  return false;
}

function acceptNextNumber(previous: number | null, next: number): boolean {
  if (!previous) return next <= 15;
  if (next === 1 && previous >= 3) return true;
  if (next + 1 < previous) return false;
  if (next > previous + 8) return false;
  return true;
}

export function extractQuestionsFromPages(pages: PageText[]): ExtractedQuestion[] {
  const lines: Array<{ pageNumber: number; text: string }> = [];
  for (const page of pages) {
    const pageNumber = page.pageNumber || lines.length + 1;
    for (const rawLine of String(page.text || '').split(/\r?\n/)) {
      lines.push({ pageNumber, text: cleanLine(rawLine) });
    }
  }

  const chunks: Array<{ number: string; pageNumber: number; lines: string[] }> = [];
  let previousNumber: number | null = null;
  for (const line of lines) {
    if (!line.text || isFooterLine(line.text)) continue;
    const start = matchQuestionStart(line.text);
    const startNumber = start ? Number(start.number) : 0;
    const opensQuestion = Boolean(start && acceptNextNumber(previousNumber, startNumber) && !isSubpartLine(line.text));
    if (opensQuestion && start) {
      previousNumber = startNumber;
      const first = cleanLine(`${start.number}. ${start.rest}`.replace(/\s+/g, ' '));
      chunks.push({ number: start.number, pageNumber: line.pageNumber, lines: first ? [first] : [] });
      continue;
    }
    if (chunks.length) chunks[chunks.length - 1].lines.push(line.text);
  }

  const questions: ExtractedQuestion[] = [];
  for (const chunk of chunks) {
    const questionText = chunk.lines
      .filter((line) => line && !isFooterLine(line))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const letters = (questionText.match(/[A-Za-z]/g) || []).length;
    if (letters < 20) continue;
    questions.push({
      questionNumber: chunk.number,
      pageNumber: chunk.pageNumber,
      questionText,
      hasDiagram: hasDiagram(questionText),
    });
  }
  return questions;
}

export function extractQuestionsFromText(text: string, pageNumber = 1): ExtractedQuestion[] {
  return extractQuestionsFromPages([{ pageNumber, text }]);
}

export function inferLevelFromText(text: string): string {
  const labelled = text.match(/\b(100|200|300|400|500)\s*(?:l|level)\b/i);
  if (labelled) return `${labelled[1]}L`;
  const year = text.match(/\b(?:year|class)\s*(?:[:\-]\s*)?([1-5])\b/i);
  if (year) return `${year[1]}00L`;
  return '';
}

export function inferSemesterFromText(text: string): string {
  if (/\b(1st|first)\s+semester\b/i.test(text)) return 'First';
  if (/\b(2nd|second)\s+semester\b/i.test(text)) return 'Second';
  return '';
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

function hashKey(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export function seedDocumentId(courseId: string, anchorText: string): string {
  const course = String(courseId || 'course').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  return `seed_${course}_${hashKey(`${course}|${normalizeQuestionText(anchorText)}`)}`;
}

export function clusterRepeatedQuestions(questions: PaperQuestion[]): SeedGroup[] {
  const byCourse = new Map<string, PaperQuestion[]>();
  for (const question of questions) {
    if (!question.courseId || !question.paperId || !question.questionText) continue;
    const list = byCourse.get(question.courseId) || [];
    list.push(question);
    byCourse.set(question.courseId, list);
  }

  const groups: SeedGroup[] = [];
  for (const courseQuestions of byCourse.values()) {
    const used = new Set<number>();
    const ordered = courseQuestions
      .map((question, index) => ({ question, index }))
      .sort((a, b) => b.question.questionText.length - a.question.questionText.length);

    for (const leader of ordered) {
      if (used.has(leader.index)) continue;
      const members = [leader.question];
      const memberIndexes = [leader.index];
      const papers = new Set<string>([leader.question.paperId]);
      for (const candidate of ordered) {
        if (used.has(candidate.index) || candidate.index === leader.index) continue;
        if (papers.has(candidate.question.paperId)) continue;
        const paths = [leader.question.storagePath, candidate.question.storagePath].filter(Boolean);
        if (paths.length === 2 && paths[0] === paths[1]) continue;
        if (!textsRepeat(leader.question.questionText, candidate.question.questionText)) continue;
        members.push(candidate.question);
        memberIndexes.push(candidate.index);
        papers.add(candidate.question.paperId);
      }
      if (papers.size < 2) continue;
      memberIndexes.forEach((index) => used.add(index));
      groups.push(buildSeedGroup(members));
    }
  }

  return groups.sort((a, b) => a.courseCode.localeCompare(b.courseCode) || b.appearanceCount - a.appearanceCount);
}

function buildSeedGroup(members: PaperQuestion[]): SeedGroup {
  const scored = members.map((member) => {
    const others = members.filter((item) => item !== member);
    const average = others.reduce((sum, item) => sum + questionSimilarity(member.questionText, item.questionText), 0) / Math.max(1, others.length);
    return { member, average };
  });
  scored.sort((a, b) => b.average - a.average || b.member.questionText.length - a.member.questionText.length);
  const canonical = scored[0].member;
  const pairwise: number[] = [];
  for (let i = 0; i < members.length; i += 1) {
    for (let j = i + 1; j < members.length; j += 1) {
      pairwise.push(questionSimilarity(members[i].questionText, members[j].questionText));
    }
  }
  const minScore = pairwise.length ? Math.min(...pairwise) : 1;
  const meanScore = pairwise.length ? pairwise.reduce((sum, score) => sum + score, 0) / pairwise.length : 1;
  const classification: RepeatClassification = minScore >= 0.93 ? 'exact' : 'near';
  const appearances: SeedAppearance[] = members
    .map((member) => ({
      paperId: member.paperId,
      paperTitle: member.paperTitle || '',
      pdfUrl: member.pdfUrl || '',
      storagePath: member.storagePath || '',
      pageNumber: member.pageNumber,
      questionNumber: member.questionNumber,
      academicYear: member.academicYear || '',
      academicYearKey: member.academicYearKey || '',
      semester: member.semester || '',
      examType: member.examType || '',
      departmentId: member.departmentId || '',
      departmentIds: member.departmentIds || [],
      level: member.level || '',
      questionText: member.questionText,
      hasDiagram: member.hasDiagram,
    }))
    .sort((a, b) => String(a.academicYear || '').localeCompare(String(b.academicYear || '')) || String(a.questionNumber || '').localeCompare(String(b.questionNumber || '')));

  const anchor = [...members].sort((a, b) => normalizeQuestionText(a.questionText).localeCompare(normalizeQuestionText(b.questionText)))[0];
  const id = seedDocumentId(canonical.courseId, anchor.questionText);
  return {
    id,
    seedKey: id,
    courseId: canonical.courseId,
    courseCode: canonical.courseCode,
    courseTitle: canonical.courseTitle || '',
    departmentId: canonical.departmentId || null,
    departmentIds: uniqueSorted(members.flatMap((member) => member.departmentIds.length ? member.departmentIds : [member.departmentId])),
    level: canonical.level || null,
    option: canonical.option ?? null,
    classification,
    status: 'pending',
    canonicalText: canonical.questionText,
    seedCanonicalText: canonical.questionText,
    appearanceCount: appearances.length,
    years: uniqueSorted(members.map((member) => member.academicYear)),
    semesters: uniqueSorted(members.map((member) => member.semester)),
    examTypes: uniqueSorted(members.map((member) => member.examType)),
    appearances,
    confidence: roundScore(meanScore),
    source: 'seed',
    sourceFilePaths: uniqueSorted(members.map((member) => member.storagePath)),
    publishedAt: null,
  };
}

const LOCKED_STATUSES = new Set(['published', 'approved', 'rejected']);

export function planSeedWrites(existing: ExistingSeedGroup[], incoming: SeedGroup[]): SeedWritePlan[] {
  const used = new Set<string>();
  const plans: SeedWritePlan[] = [];
  for (const group of incoming) {
    const byId = existing.find((item) => item.id === group.id && !used.has(item.id));
    const bySimilarity = existing
      .filter((item) => !used.has(item.id) && item.source === 'seed' && item.courseId === group.courseId)
      .map((item) => ({ item, score: questionSimilarity(item.canonicalText || '', group.canonicalText) }))
      .filter((item) => item.score >= 0.86)
      .sort((a, b) => b.score - a.score)[0];
    const match = byId || bySimilarity?.item;
    if (!match) {
      plans.push({ action: 'create', id: group.id, group });
      continue;
    }
    used.add(match.id);
    const status = String(match.status || 'pending');
    if (LOCKED_STATUSES.has(status)) {
      plans.push({
        action: 'skip',
        id: match.id,
        reason: `left unchanged because its status is ${status}`,
        group: { ...group, id: match.id },
      });
      continue;
    }
    const edited = Boolean(
      match.seedCanonicalText
      && match.canonicalText
      && normalizeQuestionText(match.seedCanonicalText) !== normalizeQuestionText(match.canonicalText)
    );
    if (edited) {
      plans.push({
        action: 'skip',
        id: match.id,
        reason: 'left unchanged because an admin edited the pending text',
        group: { ...group, id: match.id },
      });
      continue;
    }
    plans.push({ action: 'update', id: match.id, group: { ...group, id: match.id, seedKey: match.id } });
  }
  return plans;
}
