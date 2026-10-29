/**
 * Pure helpers for matching batch-uploaded PDF file names to the existing course catalogue.
 * No DOM / Firebase access so it can be unit-tested in Node.
 *
 * Policy: only a SINGLE exact catalogue record with a consistent title is auto-assigned ("matched").
 * Everything else ("needs_review" / "unmatched") must be confirmed by an admin. OCR / text-layer hints
 * are suggestions only and are never auto-assigned.
 */

export interface CatalogCourse {
  id: string;
  code: string;
  title: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  semester?: string;
}

export type MatchStatus = 'matched' | 'needs_review' | 'unmatched';

export interface ParsedFileName {
  /** First course code found, normalised e.g. "IT222". */
  code: string | null;
  /** Display form e.g. "IT 222". */
  displayCode: string | null;
  allCodes: string[];
  titleHint: string;
  academicYear: string | null;
  semester: 'First' | 'Second' | null;
  type: 'Exam' | 'Test' | 'Assignment' | null;
}

export interface MatchCandidate {
  course: CatalogCourse;
  score: number;
  reason: string;
}

export interface CourseMatchResult {
  status: MatchStatus;
  courseId: string | null;
  candidates: MatchCandidate[];
  reason: string;
}

// No lookbehind (unsupported on older Safari): group 1 is the leading boundary.
const CODE_RE = /(^|[^A-Za-z0-9])([A-Za-z]{2,5})[\s_\-.]*(\d{3}[A-Za-z]?)(?![0-9])/g;

export function normalizeCode(value: string): string {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function words(value: string): string[] {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !['and', 'the', 'of', 'to', 'in', 'for', 'pdf'].includes(w));
}

export function titleSimilarity(a: string, b: string): number {
  const wa = new Set(words(a));
  const wb = new Set(words(b));
  if (!wa.size || !wb.size) return 0;
  let shared = 0;
  wa.forEach(w => {
    if (wb.has(w)) shared += 1;
  });
  return shared / (wa.size + wb.size - shared);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = temp;
    }
  }
  return prev[b.length];
}

export function parseBatchFileName(fileName: string): ParsedFileName {
  const base = String(fileName || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').trim();

  const allCodes: string[] = [];
  let firstMatch: RegExpExecArray | null = null;
  CODE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CODE_RE.exec(base)) !== null) {
    const code = normalizeCode(`${m[2]}${m[3]}`);
    if (!allCodes.includes(code)) allCodes.push(code);
    if (!firstMatch) firstMatch = m;
  }

  let titleHint = '';
  if (firstMatch) {
    titleHint = base
      .slice(firstMatch.index + firstMatch[0].length)
      .replace(/^[\s\-–—:.,()]+/, '')
      .replace(/\b(20\d{2}\s*[/-]\s*(20)?\d{2}|exam|test|assignment|quiz|1st|2nd|first|second|semester|sem)\b/gi, ' ')
      .replace(/[\s\-–—:.,()]+/g, ' ')
      .trim();
  }

  const yearMatch = base.match(/(20\d{2})\s*[-/]\s*(20\d{2}|\d{2})\b/);
  let academicYear: string | null = null;
  if (yearMatch) {
    const start = Number(yearMatch[1]);
    const rawEnd = yearMatch[2];
    const end = rawEnd.length === 2 ? Number(`20${rawEnd}`) : Number(rawEnd);
    academicYear = `${start}/${end}`;
  }

  const semMatch = base.match(/\b(1st|first|2nd|second)\b/i);
  const semester = semMatch ? (/^(1st|first)$/i.test(semMatch[1]) ? 'First' : 'Second') : null;

  const typeMatch = base.match(/\b(exam|test|assignment|quiz)\b/i);
  const type = typeMatch
    ? (/^(exam)$/i.test(typeMatch[1]) ? 'Exam' : /^(assignment)$/i.test(typeMatch[1]) ? 'Assignment' : 'Test')
    : null;

  return {
    code: allCodes[0] || null,
    displayCode: firstMatch ? `${firstMatch[2].toUpperCase()} ${firstMatch[3].toUpperCase()}` : null,
    allCodes,
    titleHint,
    academicYear,
    semester,
    type,
  };
}

function describeCourse(course: CatalogCourse) {
  const depts = course.departmentIds?.length ? course.departmentIds : course.departmentId ? [course.departmentId] : [];
  return `${course.code}${course.level ? ` · ${course.level}` : ''}${depts.length ? ` · ${depts.join(', ')}` : ''}`;
}

/** Find catalogue candidates for a file name. Never auto-assigns anything but a single, consistent exact match. */
export function matchFileToCourse(parsed: ParsedFileName, catalog: CatalogCourse[]): CourseMatchResult {
  if (!parsed.code) {
    return {
      status: 'unmatched',
      courseId: null,
      candidates: [],
      reason: 'No course code found in the file name. Search for the course manually.',
    };
  }

  const exact = catalog.filter(c => normalizeCode(c.code) === parsed.code);

  if (exact.length === 1) {
    const course = exact[0];
    const similarity = parsed.titleHint ? titleSimilarity(course.title, parsed.titleHint) : 1;
    const multipleCodes = parsed.allCodes.length > 1;
    if (multipleCodes) {
      return {
        status: 'needs_review',
        courseId: null,
        candidates: [{ course, score: 0.6, reason: 'File name contains more than one course code' }],
        reason: `File name contains several course codes (${parsed.allCodes.join(', ')}). Confirm which course this paper belongs to.`,
      };
    }
    if (parsed.titleHint && similarity < 0.3) {
      return {
        status: 'needs_review',
        courseId: null,
        candidates: [{ course, score: 0.5, reason: `Title in file name ("${parsed.titleHint}") differs from catalogue title` }],
        reason: `Code matches ${course.code}, but the title in the file name does not match "${course.title}". Please confirm.`,
      };
    }
    return {
      status: 'matched',
      courseId: course.id,
      candidates: [{ course, score: 1, reason: 'Exact course code match' }],
      reason: `Exact code match: ${describeCourse(course)}`,
    };
  }

  if (exact.length > 1) {
    const ranked = exact
      .map(course => ({
        course,
        score: parsed.titleHint ? 0.6 + 0.4 * titleSimilarity(course.title, parsed.titleHint) : 0.6,
        reason: 'Same course code, different catalogue record',
      }))
      .sort((a, b) => b.score - a.score);
    return {
      status: 'needs_review',
      courseId: null,
      candidates: ranked,
      reason: `${exact.length} catalogue records share code ${parsed.displayCode}: ${exact.map(describeCourse).join(' | ')}. Choose the correct one.`,
    };
  }

  // No exact record: offer near-misses as suggestions only.
  const digits = parsed.code.replace(/^[A-Z]+/, '');
  const near = catalog
    .map(course => {
      const code = normalizeCode(course.code);
      const distance = levenshtein(code, parsed.code!);
      const sameNumber = code.replace(/^[A-Z]+/, '') === digits;
      let score = 0;
      if (distance === 1) score = 0.7;
      else if (sameNumber && distance <= 2) score = 0.55;
      else if (code.startsWith(parsed.code!) || parsed.code!.startsWith(code)) score = 0.5;
      if (score > 0 && parsed.titleHint) score += 0.3 * titleSimilarity(course.title, parsed.titleHint);
      return { course, score, reason: `Similar code to ${parsed.displayCode}` };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  if (near.length) {
    return {
      status: 'needs_review',
      courseId: null,
      candidates: near,
      reason: `No course with code ${parsed.displayCode}. Similar: ${near.map(n => n.course.code).join(', ')}. Pick one or search.`,
    };
  }
  return {
    status: 'unmatched',
    courseId: null,
    candidates: [],
    reason: `No course with code ${parsed.displayCode} exists in the catalogue. Search manually or add the course first.`,
  };
}

/** Pull a course-code suggestion out of text (e.g. the PDF text layer of page 1). Suggestion only. */
export function suggestCodeFromText(text: string): string | null {
  const sample = String(text || '').slice(0, 1500);
  CODE_RE.lastIndex = 0;
  const m = CODE_RE.exec(sample);
  return m ? `${m[2].toUpperCase()} ${m[3].toUpperCase()}` : null;
}

export function searchCatalog(catalog: CatalogCourse[], query: string, limit = 8): CatalogCourse[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const qCode = normalizeCode(q);
  return catalog
    .map(course => {
      const code = normalizeCode(course.code);
      let score = 0;
      if (code === qCode) score = 100;
      else if (code.startsWith(qCode) && qCode.length >= 2) score = 80;
      else if (code.includes(qCode) && qCode.length >= 2) score = 60;
      else if (course.title.toLowerCase().includes(q)) score = 40;
      return { course, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.course.code.localeCompare(b.course.code))
    .slice(0, limit)
    .map(item => item.course);
}
