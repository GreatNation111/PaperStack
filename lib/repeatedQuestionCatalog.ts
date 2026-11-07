import {
  inferLevelFromText,
  inferSemesterFromText,
  normalizeCode,
  normalizeLevelLabel,
  normalizeSemesterLabel,
  storagePathFromPdfUrl,
  uniqueSorted,
} from './repeatedQuestionExtract.js';

export interface CatalogDepartment {
  id: string;
  name: string;
  code?: string;
}

export interface CatalogCourse {
  id: string;
  code: string;
  title?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  semester?: string;
  option?: string | null;
}

export interface CatalogPaper {
  id: string;
  title?: string;
  code?: string;
  courseId?: string;
  departmentId?: string;
  departmentIds?: string[];
  academicYear?: string;
  academicYearKey?: string;
  year?: string;
  semester?: string;
  type?: string;
  pdfUrl?: string;
  storagePath?: string;
  status?: string;
  pageCount?: number | null;
  richTextContent?: string;
  /** Local sample/pdf-dir filename. Not stored in Firestore. */
  pdfFile?: string;
}

export interface SeedCatalog {
  departments: CatalogDepartment[];
  courses: CatalogCourse[];
  papers: CatalogPaper[];
}

export interface ResolvedPaper {
  paper: CatalogPaper;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  departmentId: string;
  departmentIds: string[];
  departmentName: string;
  level: string;
  option: string | null;
  semester: string;
  academicYear: string;
  academicYearKey: string;
  examType: string;
  storagePath: string;
  mappedFrom: 'course-id' | 'course-code' | 'storage-path' | 'unmapped';
}

export function courseKeyFromStoragePath(storagePath?: string | null): string {
  const parts = String(storagePath || '').split('/').filter(Boolean);
  if (parts[0] !== 'papers' || !parts[1]) return '';
  if (parts[1] === 'thumbnails') return '';
  return parts[1].toLowerCase();
}

export function academicYearKeyFromLabel(label?: string | null): string {
  const match = String(label || '').match(/(20\d{2})\D+(20\d{2})/);
  if (!match) return '';
  return `${match[1]}-${match[2]}`;
}

function departmentIdsOf(record?: { departmentId?: string | null; departmentIds?: string[] | null }): string[] {
  const listed = Array.isArray(record?.departmentIds) ? record.departmentIds.map((value) => String(value || '').trim()).filter(Boolean) : [];
  if (listed.length) return uniqueSorted(listed);
  const primary = String(record?.departmentId || '').trim();
  return primary ? [primary] : [];
}

function belongsToDepartment(record: { departmentId?: string; departmentIds?: string[] } | undefined, departmentId: string) {
  if (!record || !departmentId) return false;
  return departmentIdsOf(record).includes(departmentId);
}

export function findCourse(courses: CatalogCourse[], courseKey: string, departmentId = ''): CatalogCourse | null {
  const key = String(courseKey || '').trim();
  if (!key) return null;
  const exact = courses.find((course) => course.id === key);
  if (exact) return exact;
  const lower = key.toLowerCase();
  const byId = courses.find((course) => course.id.toLowerCase() === lower);
  if (byId) return byId;
  const codeKey = normalizeCode(key);
  if (!codeKey) return null;
  const matches = courses.filter((course) => normalizeCode(course.code) === codeKey || normalizeCode(course.id) === codeKey);
  if (!matches.length) return null;
  const inDepartment = matches.filter((course) => belongsToDepartment(course, departmentId));
  const pool = inDepartment.length ? inDepartment : matches;
  return pool.find((course) => course.id.toLowerCase() === codeKey.toLowerCase())
    || [...pool].sort((a, b) => a.id.length - b.id.length)[0];
}

export function resolvePaperContext(paper: CatalogPaper, courses: CatalogCourse[], departments: CatalogDepartment[]): ResolvedPaper {
  const storagePath = paper.storagePath || storagePathFromPdfUrl(paper.pdfUrl);
  const pathKey = courseKeyFromStoragePath(storagePath);
  const departmentHint = String(paper.departmentId || '').trim();
  const byPaperId = findCourse(courses, paper.courseId || '', departmentHint);
  const byCode = findCourse(courses, paper.code || '', departmentHint);
  const byPath = findCourse(courses, pathKey, departmentHint);
  const course = byPaperId || byCode || byPath;
  let mappedFrom: ResolvedPaper['mappedFrom'] = 'unmapped';
  if (course && byPaperId) mappedFrom = 'course-id';
  else if (course && byCode) mappedFrom = 'course-code';
  else if (course && byPath) mappedFrom = 'storage-path';

  const departmentIds = uniqueSorted([
    ...departmentIdsOf(paper),
    ...departmentIdsOf(course || undefined),
  ]);
  const departmentId = departmentHint || course?.departmentId || departmentIds[0] || '';
  const departmentName = departments.find((department) => department.id === departmentId)?.name || '';
  const academicYear = String(paper.academicYear || paper.year || '').trim();
  const courseCode = String(course?.code || paper.code || pathKey || paper.courseId || '').trim();
  return {
    paper,
    courseId: course?.id || String(paper.courseId || pathKey || '').trim(),
    courseCode,
    courseTitle: String(course?.title || '').trim(),
    departmentId,
    departmentIds: departmentId && !departmentIds.includes(departmentId) ? uniqueSorted([departmentId, ...departmentIds]) : departmentIds,
    departmentName,
    level: normalizeLevelLabel(course?.level),
    option: course?.option ?? null,
    semester: normalizeSemesterLabel(paper.semester || course?.semester || ''),
    academicYear,
    academicYearKey: String(paper.academicYearKey || academicYearKeyFromLabel(academicYear) || '').trim(),
    examType: String(paper.type || '').trim(),
    storagePath,
    mappedFrom,
  };
}

export function applyTextHints(resolved: ResolvedPaper, text: string): ResolvedPaper {
  return {
    ...resolved,
    level: resolved.level || inferLevelFromText(text),
    semester: resolved.semester || inferSemesterFromText(text),
  };
}

export function isDraftPaper(paper: CatalogPaper): boolean {
  return String(paper.status || '').toLowerCase() === 'draft';
}
