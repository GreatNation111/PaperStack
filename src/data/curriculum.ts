import rawCurriculum from '../../YABATECH UNN courses.json' with { type: 'json' };

export type VerificationStatus = 'verified' | 'derived' | 'unverified_units' | 'review';
export type CurriculumScope = 'general' | 'option-specific';
export type ReviewCategory =
  | 'units_unverified'
  | 'duplicate_or_conflict'
  | 'unresolved_department'
  | 'unresolved_level_or_semester'
  | 'missing_identity';

export type SeedRecordStatus =
  | 'imported'
  | 'updated'
  | 'imported_without_units'
  | 'staged'
  | 'skipped';

export interface CanonicalDepartmentSpec {
  id: string;
  name: string;
  code: string;
  icon: string;
  sourceNames: string[];
}

export const CANONICAL_DEPARTMENTS: CanonicalDepartmentSpec[] = [
  {
    id: 'art_ed',
    name: 'Fine and Applied Arts Education',
    code: 'FAA ED',
    icon: 'Palette',
    sourceNames: ['fine and applied arts education', 'art education', 'art_ed'],
  },
  {
    id: 'business_ed',
    name: 'Business Education',
    code: 'BUS ED',
    icon: 'Briefcase',
    sourceNames: ['business education', 'business_ed'],
  },
  {
    id: 'computer_ed',
    name: 'Computer Education',
    code: 'CSC ED',
    icon: 'Cpu',
    sourceNames: ['computer education', 'computer_ed'],
  },
  {
    id: 'home_economics_ed',
    name: 'Home Economics Education',
    code: 'HEC ED',
    icon: 'Globe',
    sourceNames: [
      'home economics education',
      'home economics and hospitality management education',
      'home_economics_ed',
    ],
  },
  {
    id: 'industrial_tech',
    name: 'Industrial Technical Education',
    code: 'IND TECH',
    icon: 'Wrench',
    sourceNames: ['industrial technical education', 'industrial tech education', 'industrial_tech'],
  },
  {
    id: 'biology_ed',
    name: 'Biology Education',
    code: 'BIO ED',
    icon: 'Leaf',
    sourceNames: ['biology education', 'biology_ed'],
  },
  {
    id: 'chemistry',
    name: 'Chemistry Education',
    code: 'CHM ED',
    icon: 'FlaskConical',
    sourceNames: ['chemistry education', 'chemistry', 'chemistry_ed'],
  },
  {
    id: 'integrated_science_ed',
    name: 'Integrated Science Education',
    code: 'ISC ED',
    icon: 'Microscope',
    sourceNames: ['integrated science education', 'integrated_science_ed'],
  },
  {
    id: 'mathematics',
    name: 'Mathematics Education',
    code: 'MTH ED',
    icon: 'Calculator',
    sourceNames: ['mathematics education', 'mathematics', 'mathematics_ed'],
  },
  {
    id: 'physics_ed',
    name: 'Physics Education',
    code: 'PHY ED',
    icon: 'Atom',
    sourceNames: ['physics education', 'physics', 'physics_ed'],
  },
];

export function resolveDepartmentSpec(rawDepartmentNameOrId?: string | null): CanonicalDepartmentSpec | null {
  const lower = String(rawDepartmentNameOrId || '').trim().toLowerCase();
  if (!lower) return null;
  const matched = CANONICAL_DEPARTMENTS.find(
    dept => dept.id.toLowerCase() === lower || dept.sourceNames.includes(lower) || dept.name.toLowerCase() === lower
  );
  if (matched) return matched;
  return null;
}

export function normalizeOptionKey(option?: string | null): string {
  const raw = String(option || '').trim();
  if (!raw) return '';
  return raw
    .replace(/^option\s*\d+\s*[:.-]?\s*/i, '')
    .replace(/electricity/gi, 'electrical')
    .replace(/&/g, ' and ')
    .replace(/\//g, ' and ')
    .replace(/\btechnology\b/gi, '')
    .replace(/\beducation\b/gi, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

export function formatOptionDisplay(option?: string | null): string {
  const raw = String(option || '').trim();
  if (!raw) return '';
  return raw.replace(/^Option\s*\d+\s*[:.-]?\s*/i, '').trim();
}

export function optionsMatch(studentOption?: string | null, courseOption?: string | null): boolean {
  if (!courseOption) return true;
  if (!studentOption) return false;
  const a = normalizeOptionKey(studentOption);
  const b = normalizeOptionKey(courseOption);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

export interface CurriculumCourseIdentity {
  id: string;
  code: string;
  title: string;
  verifiedUnits: number | null;
  unitsVerified: boolean;
  verificationStatus: VerificationStatus;
  source: string;
}

export interface CurriculumAssociation {
  id: string;
  courseId: string;
  departmentId: string;
  departmentName: string;
  programme: string | null;
  level: number | null;
  semester: 'First' | 'Second' | null;
  option: string | null;
  units: number | null;
  unitsVerified: boolean;
  scope: CurriculumScope;
  verificationStatus: VerificationStatus;
  sourcePage: number | string | null;
  flags: string[];
  source: string;
}

export interface CurriculumReviewItem {
  id: string;
  courseId: string;
  code: string;
  title: string;
  departmentId: string;
  department: string;
  programme: string | null;
  level: number | null;
  semester: 'First' | 'Second' | null;
  option: string | null;
  extractedUnits: number | null;
  conflictingUnits?: number[];
  page: number | string | null;
  category: ReviewCategory;
  flaggedField: 'units' | 'department' | 'level_or_semester' | 'course_identity' | 'duplicate';
  reasons: string[];
  status: SeedRecordStatus;
}

type RawCurriculumCourse = {
  department?: string;
  section?: string;
  programme_years?: number | null;
  year?: number | null;
  level?: number | null;
  semester?: number | null;
  option?: string | null;
  category?: string | null;
  code?: string;
  title?: string;
  units?: number | null;
  elective_rule?: string | null;
  level_stated?: number | null;
  printed_total?: number | null;
  page?: number | string | null;
  is_duplicate?: boolean;
  flags?: string[];
};

const UNIT_UNCERTAINTY_FLAG = /(review|unreadable|doubtful|assumed|inferred|partly_cut|not_printed)/i;

function normalizeKey(value: unknown) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function normalizeCurriculumCode(code?: string | null): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function semesterLabel(semester: number | null | undefined): 'First' | 'Second' | null {
  if (semester === 1) return 'First';
  if (semester === 2) return 'Second';
  return null;
}

function programmeLabel(programmeYears: number | null | undefined): string | null {
  return programmeYears ? `${programmeYears}-year` : null;
}

function isUnitsVerifiedForRow(row: RawCurriculumCourse): boolean {
  const units = Number(row.units);
  if (!Number.isFinite(units) || units <= 0) return false;
  const flags = row.flags || [];
  if (flags.some(flag => UNIT_UNCERTAINTY_FLAG.test(flag))) return false;
  return true;
}

function classifyVerification(row: RawCurriculumCourse, unitsVerified: boolean): VerificationStatus {
  const flags = row.flags || [];
  if (!unitsVerified) return 'unverified_units';
  if (flags.includes('verified_against_scan_image')) return 'verified';
  return 'derived';
}

function courseIdentityId(row: RawCurriculumCourse) {
  return `course_${normalizeKey(row.code).toLowerCase()}_${normalizeKey(row.title).toLowerCase()}`;
}

function associationId(row: RawCurriculumCourse, courseId: string) {
  return [
    'assoc',
    courseId,
    normalizeKey(row.department),
    normalizeKey(programmeLabel(row.programme_years) || 'general'),
    normalizeKey(row.level),
    normalizeKey(row.semester),
    normalizeKey(row.option || 'general'),
  ]
    .join('_')
    .toLowerCase();
}

export function buildCanonicalCurriculumData() {
  const coursesById = new Map<string, CurriculumCourseIdentity>();
  const associationsById = new Map<string, CurriculumAssociation>();
  const reviewQueue: CurriculumReviewItem[] = [];
  const rawRows = (rawCurriculum as { source: string; courses: RawCurriculumCourse[] }).courses || [];
  const source = (rawCurriculum as { source: string }).source || 'curriculum_json';

  for (let idx = 0; idx < rawRows.length; idx++) {
    const row = rawRows[idx];
    const cleanCode = normalizeCurriculumCode(row.code);
    const cleanTitle = String(row.title || '').trim();
    const deptSpec = resolveDepartmentSpec(row.department);
    const sem = semesterLabel(row.semester);
    const prog = programmeLabel(row.programme_years);
    const validLevel = typeof row.level === 'number' && [100, 200, 300, 400, 500].includes(row.level) ? row.level : null;
    const id = courseIdentityId(row);

    // 1. Check duplicate rows from repeated scan pages
    if (row.is_duplicate) {
      reviewQueue.push({
        id: `review_dup_${idx}_${id}`,
        courseId: id,
        code: cleanCode || 'UNKNOWN',
        title: cleanTitle || 'Untitled course',
        departmentId: deptSpec?.id || '',
        department: row.department || 'Unassigned',
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'duplicate_or_conflict',
        flaggedField: 'duplicate',
        reasons: [...(row.flags || []), 'duplicate_scan_row'],
        status: 'skipped',
      });
      continue;
    }

    // 2. Check missing course identity (code or title)
    if (!cleanCode || !cleanTitle) {
      reviewQueue.push({
        id: `review_id_${idx}_${id}`,
        courseId: id,
        code: cleanCode || 'MISSING_CODE',
        title: cleanTitle || 'MISSING_TITLE',
        departmentId: deptSpec?.id || '',
        department: row.department || 'Unassigned',
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'missing_identity',
        flaggedField: 'course_identity',
        reasons: [...(row.flags || []), 'missing_code_or_title'],
        status: 'staged',
      });
      continue;
    }

    // 3. Check missing or unresolved department
    if (!deptSpec) {
      reviewQueue.push({
        id: `review_dept_${idx}_${id}`,
        courseId: id,
        code: cleanCode,
        title: cleanTitle,
        departmentId: '',
        department: row.department || 'Unassigned',
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'unresolved_department',
        flaggedField: 'department',
        reasons: [...(row.flags || []), 'unresolved_department'],
        status: 'staged',
      });
      continue;
    }

    // 4. Check missing or invalid level/semester
    if (!validLevel || !sem) {
      reviewQueue.push({
        id: `review_lvl_${idx}_${id}`,
        courseId: id,
        code: cleanCode,
        title: cleanTitle,
        departmentId: deptSpec.id,
        department: deptSpec.name,
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'unresolved_level_or_semester',
        flaggedField: 'level_or_semester',
        reasons: [...(row.flags || []), 'unresolved_level_or_semester'],
        status: 'staged',
      });
      continue;
    }

    // 5. Course identity + department + level + semester are VALID!
    // Now evaluate field-level unit certainty without blocking the course itself.
    const unitsVerified = isUnitsVerifiedForRow(row);
    const verifiedUnits = unitsVerified ? Number(row.units) : null;
    const status = classifyVerification(row, unitsVerified);

    if (!unitsVerified) {
      const unitReasons = [...(row.flags || []).filter(f => UNIT_UNCERTAINTY_FLAG.test(f))];
      if (row.units === null || row.units === undefined || Number(row.units) <= 0) {
        unitReasons.push('missing_units');
      }
      reviewQueue.push({
        id: `review_units_${idx}_${id}`,
        courseId: id,
        code: cleanCode,
        title: cleanTitle,
        departmentId: deptSpec.id,
        department: deptSpec.name,
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'units_unverified',
        flaggedField: 'units',
        reasons: unitReasons.length ? unitReasons : ['units_unverified'],
        status: 'imported_without_units',
      });
    }

    const existingCourse = coursesById.get(id);
    if (!existingCourse) {
      coursesById.set(id, {
        id,
        code: cleanCode,
        title: cleanTitle,
        verifiedUnits,
        unitsVerified,
        verificationStatus: status,
        source,
      });
    } else if (!existingCourse.unitsVerified && unitsVerified && verifiedUnits !== null) {
      existingCourse.verifiedUnits = verifiedUnits;
      existingCourse.unitsVerified = true;
      existingCourse.verificationStatus = status;
    }

    const assocKey = associationId(row, id);
    const existingAssoc = associationsById.get(assocKey);
    if (!existingAssoc || (!existingAssoc.unitsVerified && unitsVerified)) {
      associationsById.set(assocKey, {
        id: assocKey,
        courseId: id,
        departmentId: deptSpec.id,
        departmentName: deptSpec.name,
        programme: prog,
        level: validLevel,
        semester: sem,
        option: row.option?.trim() || null,
        units: verifiedUnits,
        unitsVerified,
        scope: row.option ? 'option-specific' : 'general',
        verificationStatus: status,
        sourcePage: row.page ?? null,
        flags: row.flags || [],
        source,
      });
    }
  }

  return {
    source,
    courses: [...coursesById.values()],
    associations: [...associationsById.values()],
    reviewQueue,
  };
}

export const canonicalCurriculum = buildCanonicalCurriculumData();

export interface CurriculumCourseMatch {
  id: string;
  code: string;
  title: string;
  units: number | null;
  unitsVerified: boolean;
  option: string | null;
  programme: string | null;
  level: string;
  semester: 'First' | 'Second';
  flagReason?: string;
}

export interface CurriculumSelectionQuery {
  departmentId?: string | null;
  departmentName?: string | null;
  programme?: string | null;
  option?: string | null;
  level?: string | number | null;
  semester?: string | null;
  savedCourses?: Array<{
    id?: string;
    code: string;
    title: string;
    departmentId?: string;
    departmentIds?: string[];
    level?: string;
    semester?: string;
    units?: number | null;
    unitsVerified?: boolean;
    option?: string | null;
    programme?: string | null;
  }>;
}

export function parseLevelAndSemesterLabel(label: string): { level: string; semester: 'First' | 'Second' } | null {
  const match = String(label || '').match(/(100|200|300|400|500)\s*L?\s*[·•\-–]?\s*(First|Second|1st|2nd)/i);
  if (!match) return null;
  const levelNum = Number(match[1]);
  const semRaw = match[2].toLowerCase();
  const semester: 'First' | 'Second' = semRaw.startsWith('sec') || semRaw.startsWith('2') ? 'Second' : 'First';
  return { level: `${levelNum}L`, semester };
}

export function getCurriculumCoursesForSelection(query: CurriculumSelectionQuery): CurriculumCourseMatch[] {
  const deptSpec = resolveDepartmentSpec(query.departmentId || query.departmentName);
  if (!deptSpec) return [];

  const levelNumber = typeof query.level === 'number'
    ? query.level
    : Number.parseInt(String(query.level || '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(levelNumber)) return [];
  const levelLabel = `${levelNumber}L`;

  const semNormalized: 'First' | 'Second' =
    String(query.semester || 'First').toLowerCase().startsWith('sec') || String(query.semester || '') === '2'
      ? 'Second'
      : 'First';

  const courseById = new Map(canonicalCurriculum.courses.map(item => [item.id, item]));

  // Filter matching associations for department, level, and semester
  const deptAssociations = canonicalCurriculum.associations.filter(assoc => {
    if (assoc.departmentId !== deptSpec.id) return false;
    if (assoc.level !== levelNumber) return false;
    if (assoc.semester !== semNormalized) return false;
    if (query.programme && assoc.programme && assoc.programme !== query.programme) return false;
    if (assoc.scope === 'option-specific') {
      // Include option-specific courses if student's option matches
      if (!query.option) return false;
      return optionsMatch(query.option, assoc.option);
    }
    return true;
  });

  // Deduplicate by normalized course code, preferring:
  // 1) Student's exact programme (or 4-year by default)
  // 2) Verified units over unverified units
  const byCode = new Map<string, CurriculumCourseMatch>();
  const preferredProgramme = query.programme || '4-year';

  for (const assoc of deptAssociations) {
    const course = courseById.get(assoc.courseId);
    if (!course) continue;
    const codeKey = course.code.replace(/\s+/g, '').toUpperCase();
    const existing = byCode.get(codeKey);
    const candidateUnits = assoc.unitsVerified && typeof assoc.units === 'number' && assoc.units > 0
      ? assoc.units
      : (course.unitsVerified && typeof course.verifiedUnits === 'number' && course.verifiedUnits > 0 ? course.verifiedUnits : null);
    const candidateVerified = candidateUnits !== null;
    const candidate: CurriculumCourseMatch = {
      id: course.id,
      code: course.code,
      title: course.title,
      units: candidateUnits,
      unitsVerified: candidateVerified,
      option: assoc.option ? formatOptionDisplay(assoc.option) : null,
      programme: assoc.programme,
      level: levelLabel,
      semester: semNormalized,
      flagReason: !candidateVerified ? 'Confirm credit units from your course registration or result sheet.' : undefined,
    };

    if (!existing) {
      byCode.set(codeKey, candidate);
    } else {
      const existingMatchesProg = existing.programme === preferredProgramme;
      const candidateMatchesProg = candidate.programme === preferredProgramme;
      if (
        (!existing.unitsVerified && candidate.unitsVerified) ||
        (!existingMatchesProg && candidateMatchesProg && (candidate.unitsVerified || !existing.unitsVerified))
      ) {
        byCode.set(codeKey, candidate);
      }
    }
  }

  // Overlay any saved/admin-corrected courses from Firestore `courses`
  if (Array.isArray(query.savedCourses)) {
    for (const saved of query.savedCourses) {
      const savedDepts = Array.isArray(saved.departmentIds) && saved.departmentIds.length > 0
        ? saved.departmentIds
        : saved.departmentId
        ? [saved.departmentId]
        : [];
      if (!savedDepts.includes(deptSpec.id)) continue;
      if (saved.level !== levelLabel) continue;
      const savedSem = String(saved.semester || 'First').toLowerCase().startsWith('sec') ? 'Second' : 'First';
      if (savedSem !== semNormalized) continue;
      if (saved.option && query.option && !optionsMatch(query.option, saved.option)) continue;

      const cleanCode = normalizeCurriculumCode(saved.code);
      if (!cleanCode) continue;
      const codeKey = cleanCode.replace(/\s+/g, '').toUpperCase();
      const existing = byCode.get(codeKey);
      const savedUnits = typeof saved.units === 'number' && saved.units > 0 ? saved.units : null;
      const savedUnitsVerified = saved.unitsVerified !== false && savedUnits !== null;

      if (existing) {
        // Admin corrections to title or verified units enrich/override the static seed
        byCode.set(codeKey, {
          ...existing,
          code: cleanCode,
          title: saved.title?.trim() || existing.title,
          units: savedUnitsVerified ? savedUnits : existing.units,
          unitsVerified: savedUnitsVerified || existing.unitsVerified,
          flagReason: (savedUnitsVerified || existing.unitsVerified) ? undefined : existing.flagReason,
        });
      } else {
        byCode.set(codeKey, {
          id: saved.id || `course_${codeKey.toLowerCase()}`,
          code: cleanCode,
          title: saved.title?.trim() || cleanCode,
          units: savedUnitsVerified ? savedUnits : null,
          unitsVerified: savedUnitsVerified,
          option: saved.option ? formatOptionDisplay(saved.option) : null,
          programme: saved.programme || null,
          level: levelLabel,
          semester: semNormalized,
          flagReason: !savedUnitsVerified ? 'Confirm credit units from your course registration or result sheet.' : undefined,
        });
      }
    }
  }

  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export function getSemesterCurriculumCourses(
  profile: {
    departmentId?: string | null;
    departmentName?: string | null;
    programme?: string | null;
    level?: string | null;
    option?: string | null;
  },
  semester: string | null | undefined,
  savedCourses?: CurriculumSelectionQuery['savedCourses']
) {
  return getCurriculumCoursesForSelection({
    departmentId: profile.departmentId,
    departmentName: profile.departmentName,
    programme: profile.programme,
    level: profile.level,
    option: profile.option,
    semester,
    savedCourses,
  });
}

export function getDepartmentOptions(departmentNameOrId: string | undefined | null, programme?: string | null) {
  const deptSpec = resolveDepartmentSpec(departmentNameOrId);
  if (!deptSpec) return { programmes: [] as string[], options: [] as string[] };
  const rows = canonicalCurriculum.associations.filter(item => item.departmentId === deptSpec.id);
  const programmes = [...new Set(rows.map(item => item.programme).filter((value): value is string => Boolean(value)))].sort();
  const rawOptions = rows
    .filter(item => !programme || item.programme === programme)
    .map(item => (item.option ? formatOptionDisplay(item.option) : null))
    .filter((value): value is string => Boolean(value));
  const options = [...new Set(rawOptions)].sort();
  return { programmes, options };
}
