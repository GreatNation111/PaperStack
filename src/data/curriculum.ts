import source from '../../YABATECH UNN courses.json';

export type CurriculumVerificationStatus = 'verified' | 'derived' | 'review';

export interface CurriculumSourceRow {
  department: string;
  section: string;
  programme_years: number | null;
  year: number | null;
  level: number | null;
  semester: number | null;
  option: string | null;
  category: string | null;
  code: string;
  title: string;
  units: number | null;
  elective_rule: string | null;
  level_stated: number | null;
  printed_total: number | null;
  page: number | string | null;
  is_duplicate: boolean;
  flags: string[];
}

export interface CanonicalCourse {
  id: string;
  code: string;
  title: string;
  verificationStatus: CurriculumVerificationStatus;
  verifiedUnits: number | null;
}

export interface CurriculumAssociation {
  id: string;
  courseId: string;
  departmentName: string;
  programme: string | null;
  level: number | null;
  semester: 'First' | 'Second' | null;
  option: string | null;
  units: number | null;
  scope: 'general' | 'option-specific';
  verificationStatus: CurriculumVerificationStatus;
  sourcePage: number | string | null;
  reviewReasons: string[];
}

const rows = (source.courses || []) as CurriculumSourceRow[];

const unsafeFlag = /(review|unreadable|doubtful|assumed|inferred|partly_cut|not_printed)/i;
const derivedFlag = /year_relabelled/i;
const imageVerifiedFlag = /verified_against_scan_image/i;

function normalized(value: string | null | undefined) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function keyPart(value: unknown) {
  return normalized(String(value ?? 'general')) || 'GENERAL';
}

export function normalizeCurriculumCode(value: string) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function courseCatalogId(code: string, title: string) {
  return `course_${keyPart(code).toLowerCase()}_${keyPart(title).toLowerCase()}`;
}

export function getRowVerificationStatus(row: CurriculumSourceRow): CurriculumVerificationStatus {
  const flags = row.flags || [];
  if (
    row.is_duplicate ||
    !row.code?.trim() ||
    !row.title?.trim() ||
    !row.department?.trim() ||
    !row.units ||
    flags.some(flag => unsafeFlag.test(flag))
  ) {
    return 'review';
  }
  // The handbook is a scan. An OCR-clean row is useful for review, but it is not
  // a verified academic fact until its source image has actually been checked.
  if (flags.some(flag => imageVerifiedFlag.test(flag))) return 'verified';
  return 'derived';
}

function associationId(row: CurriculumSourceRow, courseId: string) {
  return [
    'assoc',
    courseId,
    keyPart(row.department),
    keyPart(row.programme_years ? `${row.programme_years}-year` : null),
    keyPart(row.level),
    keyPart(row.semester),
    keyPart(row.option),
  ].join('_').toLowerCase();
}

export function buildCurriculumCatalog() {
  const courseByKey = new Map<string, CanonicalCourse>();
  const associations: CurriculumAssociation[] = [];
  const reviewRows: CurriculumAssociation[] = [];

  for (const row of rows) {
    const verificationStatus = getRowVerificationStatus(row);
    const courseId = courseCatalogId(row.code, row.title);
    const courseKey = `${normalizeCurriculumCode(row.code)}|${normalized(row.title)}`;
    const existing = courseByKey.get(courseKey);
    const course: CanonicalCourse = existing || {
      id: courseId,
      code: String(row.code || '').trim().toUpperCase(),
      title: String(row.title || '').trim(),
      verificationStatus,
      verifiedUnits: verificationStatus === 'verified' ? row.units : null,
    };

    if (existing && existing.verificationStatus !== 'verified' && verificationStatus === 'verified') {
      course.verificationStatus = 'verified';
      course.verifiedUnits = row.units;
    }
    courseByKey.set(courseKey, course);

    const association: CurriculumAssociation = {
      id: associationId(row, courseId),
      courseId,
      departmentName: String(row.department || '').trim(),
      programme: row.programme_years ? `${row.programme_years}-year` : null,
      level: row.level ?? null,
      semester: row.semester === 1 ? 'First' : row.semester === 2 ? 'Second' : null,
      option: row.option?.trim() || null,
      units: row.units ?? null,
      scope: row.option ? 'option-specific' : 'general',
      verificationStatus,
      sourcePage: row.page ?? null,
      reviewReasons: (row.flags || []).filter(flag => unsafeFlag.test(flag) || derivedFlag.test(flag)),
    };

    if (verificationStatus === 'review') reviewRows.push(association);
    else associations.push(association);
  }

  const knownAssociationIds = new Set<string>();
  const uniqueAssociations = associations.filter(association => {
    if (knownAssociationIds.has(association.id)) return false;
    knownAssociationIds.add(association.id);
    return true;
  });

  return {
    source: source.source,
    sourceRows: rows.length,
    courses: [...courseByKey.values()].filter(course => course.verificationStatus === 'verified'),
    associations: uniqueAssociations,
    reviewRows,
  };
}

export const curriculumCatalog = buildCurriculumCatalog();

const departmentAliases: Record<string, string> = {
  'industrial tech education': 'Industrial Technical Education',
  'industrial technical education': 'Industrial Technical Education',
  'computer education': 'Computer Education',
  'physics education': 'Physics Education',
  chemistry: 'Chemistry Education',
  'chemistry education': 'Chemistry Education',
  mathematics: 'Mathematics Education',
  'mathematics education': 'Mathematics Education',
  'biology education': 'Biology Education',
  'art education': 'Fine and Applied Arts Education',
  'fine and applied arts education': 'Fine and Applied Arts Education',
};

export function resolveCurriculumDepartment(name: string | null | undefined) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const direct = curriculumCatalog.associations.find(item => item.departmentName.toLowerCase() === key)?.departmentName;
  return direct || departmentAliases[key] || null;
}

export function getDepartmentOptions(departmentName: string | null | undefined, programme?: string | null) {
  const resolved = resolveCurriculumDepartment(departmentName);
  if (!resolved) return { programmes: [] as string[], options: [] as string[] };
  const rowsForDepartment = curriculumCatalog.associations.filter(item => item.departmentName === resolved && (!programme || item.programme === programme));
  return {
    programmes: [...new Set(rowsForDepartment.map(item => item.programme).filter((value): value is string => Boolean(value)))].sort(),
    options: [...new Set(rowsForDepartment.map(item => item.option).filter((value): value is string => Boolean(value)))].sort(),
  };
}

export function getStudentCurriculumCourses(context: {
  departmentName?: string | null;
  programme?: string | null;
  level?: string | null;
  option?: string | null;
  semester?: string | null;
}) {
  const department = resolveCurriculumDepartment(context.departmentName);
  const level = Number(String(context.level || '').replace(/\D/g, '')) || null;
  const semester = context.semester === 'Second' ? 'Second' : context.semester === 'First' ? 'First' : null;
  if (!department || !level || !semester) return [];
  const courseMap = new Map(curriculumCatalog.courses.map(course => [course.id, course]));
  return curriculumCatalog.associations
    .filter(association => (
      association.departmentName === department &&
      association.level === level &&
      association.semester === semester &&
      (!context.programme || association.programme === context.programme) &&
      (!association.option || association.option === context.option)
    ))
    .map(association => ({ association, course: courseMap.get(association.courseId) }))
    .filter((item): item is { association: CurriculumAssociation; course: CanonicalCourse } => Boolean(item.course));
}
