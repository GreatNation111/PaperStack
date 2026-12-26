import { levelKey } from '../lib/campus.ts';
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
    sourceNames: [
      'fine and applied arts education',
      'fine & applied arts education',
      'fine and applied arts ed',
      'fine and applied arts ed.',
      'fine and applied arts',
      'art education',
      'faa ed',
      'faa ed.',
      'art_ed',
    ],
  },
  {
    id: 'business_ed',
    name: 'Business Education',
    code: 'BUS ED',
    icon: 'Briefcase',
    sourceNames: [
      'business education',
      'business ed',
      'business ed.',
      'bus ed',
      'bus ed.',
      'business_ed',
    ],
  },
  {
    id: 'computer_ed',
    name: 'Computer Education',
    code: 'CSC ED',
    icon: 'Cpu',
    sourceNames: [
      'computer education',
      'computer science education',
      'computer ed',
      'computer ed.',
      'csc ed',
      'csc ed.',
      'computer_ed',
    ],
  },
  {
    id: 'home_economics_ed',
    name: 'Home Economics Education',
    code: 'HEC ED',
    icon: 'Globe',
    sourceNames: [
      'home economics education',
      'home economics and hospitality management education',
      'home economics & hospitality management education',
      'home economics and hospitality management ed',
      'home economics and hospitality management ed.',
      'home economics ed',
      'home economics ed.',
      'hec ed',
      'hec ed.',
      'home economics',
      'home_economics_ed',
    ],
  },
  {
    id: 'industrial_tech',
    name: 'Industrial Technical Education',
    code: 'IND TECH',
    icon: 'Wrench',
    sourceNames: [
      'industrial technical education',
      'industrial tech education',
      'industrial technical ed',
      'industrial technical ed.',
      'ind tech',
      'ind tech ed',
      'ite',
      'technical education',
      'industrial_tech',
      'industrial_technical_education',
    ],
  },
  {
    id: 'biology_ed',
    name: 'Biology Education',
    code: 'BIO ED',
    icon: 'Leaf',
    sourceNames: [
      'biology education',
      'biology ed',
      'biology ed.',
      'bio ed',
      'bio ed.',
      'biology',
      'biology_ed',
    ],
  },
  {
    id: 'chemistry',
    name: 'Chemistry Education',
    code: 'CHM ED',
    icon: 'FlaskConical',
    sourceNames: [
      'chemistry education',
      'chemistry ed',
      'chemistry ed.',
      'chm ed',
      'chm ed.',
      'chemistry',
      'chemistry_ed',
    ],
  },
  {
    id: 'integrated_science_ed',
    name: 'Integrated Science Education',
    code: 'ISC ED',
    icon: 'Microscope',
    sourceNames: [
      'integrated science education',
      'integrated science ed',
      'integrated science ed.',
      'isc ed',
      'isc ed.',
      'integrated science',
      'integrated_science_ed',
    ],
  },
  {
    id: 'mathematics',
    name: 'Mathematics Education',
    code: 'MTH ED',
    icon: 'Calculator',
    sourceNames: [
      'mathematics education',
      'mathematics ed',
      'mathematics ed.',
      'maths education',
      'mth ed',
      'mth ed.',
      'mathematics',
      'mathematics_ed',
    ],
  },
  {
    id: 'physics_ed',
    name: 'Physics Education',
    code: 'PHY ED',
    icon: 'Atom',
    sourceNames: [
      'physics education',
      'physics ed',
      'physics ed.',
      'phy ed',
      'phy ed.',
      'physics',
      'physics_ed',
    ],
  },
];

export function normalizeDepartmentAliasKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bed\.?(?=\s|$)/g, 'education')
    .replace(/\bdept\.?(?=\s|$)/g, 'department')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveDepartmentSpec(rawDepartmentNameOrId?: string | null): CanonicalDepartmentSpec | null {
  const raw = String(rawDepartmentNameOrId || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase().replace(/\.+$/, '').trim();
  const normalizedAlias = normalizeDepartmentAliasKey(raw);

  const exact = CANONICAL_DEPARTMENTS.find(
    dept =>
      dept.id.toLowerCase() === lower ||
      dept.code.toLowerCase() === lower ||
      dept.name.toLowerCase() === lower ||
      dept.sourceNames.includes(lower) ||
      normalizeDepartmentAliasKey(dept.name) === normalizedAlias ||
      dept.sourceNames.some(alias => normalizeDepartmentAliasKey(alias) === normalizedAlias)
  );
  if (exact) return exact;

  // Check well-known department stem phrases without inventing departments
  if (normalizedAlias.includes('home economics')) {
    return CANONICAL_DEPARTMENTS.find(d => d.id === 'home_economics_ed') || null;
  }
  if (normalizedAlias.includes('integrated science')) {
    return CANONICAL_DEPARTMENTS.find(d => d.id === 'integrated_science_ed') || null;
  }
  if (normalizedAlias.includes('fine and applied arts') || normalizedAlias === 'art education') {
    return CANONICAL_DEPARTMENTS.find(d => d.id === 'art_ed') || null;
  }
  if (normalizedAlias.includes('industrial technical')) {
    return CANONICAL_DEPARTMENTS.find(d => d.id === 'industrial_tech') || null;
  }
  return null;
}

export function normalizeOptionKey(option?: string | null): string {
  const raw = String(option || '').trim();
  if (!raw) return '';
  const stripped = raw
    .replace(/^option\s*(?:\d+|[a-z])\s*[:.-]?\s*/i, '')
    .replace(/electricity/gi, 'electrical')
    .replace(/&/g, ' and ')
    .replace(/\//g, ' and ')
    .replace(/\btechnology\b/gi, '')
    .replace(/\beducation\b/gi, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!stripped || stripped === 'general' || stripped === 'all' || stripped === 'none') {
    return '';
  }

  // Canonical option buckets across multi-option departments
  if (stripped.includes('building') || stripped.includes('woodwork')) {
    return 'ite_building_woodwork';
  }
  if (stripped.includes('electrical') || stripped.includes('electronic')) {
    return 'ite_electrical_electronics';
  }
  if (stripped.includes('metalwork') || stripped.includes('automechanic') || stripped.includes('automobile') || stripped.includes('mechanical')) {
    return 'ite_metalwork_automechanics';
  }
  if (stripped.includes('plant science') || stripped.includes('botany') || stripped.includes('biotechnology')) {
    return 'bio_plant_botany';
  }
  if (stripped.includes('zoology') || stripped.includes('environmental biology')) {
    return 'bio_zoology_environmental';
  }
  if (stripped.includes('ceramic')) {
    return 'faa_ceramic_design';
  }
  if (stripped.includes('art history')) {
    return 'faa_art_history';
  }
  if (stripped === 'art' || raw.toLowerCase().includes('art education')) {
    return 'faa_art_education';
  }
  if (stripped.includes('fashion')) {
    return 'faa_fashion_design';
  }
  if (stripped.includes('painting')) {
    return 'faa_painting';
  }
  if (stripped.includes('sculpture')) {
    return 'faa_sculpture';
  }
  if (stripped.includes('textile')) {
    return 'faa_textile_design';
  }
  if (stripped.includes('visual communication') || stripped.includes('graphics')) {
    return 'faa_visual_communication';
  }

  return stripped;
}

export function formatOptionDisplay(option?: string | null): string {
  const raw = String(option || '').trim();
  if (!raw || raw === '—' || raw === '-') return '';
  return raw.replace(/^Option\s*(?:\d+|[A-Z])\s*[:.-]?\s*/i, '').trim();
}

export function optionsMatch(studentOption?: string | null, courseOption?: string | null): boolean {
  if (!courseOption || courseOption === '—' || courseOption === '-') return true;
  if (!studentOption) return false;
  const a = normalizeOptionKey(studentOption);
  const b = normalizeOptionKey(courseOption);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

const KNOWN_SOURCE_NOTES = [
  /listed in 2\+\s*slots/i,
  /level differs from pdf/i,
  /no time printed/i,
  /ced day/i,
];

/**
 * Parses an Option(s) / note cell from a timetable or curriculum table into:
 * - explicit option strings (`options`)
 * - source warnings/notes (`notes`, e.g. "Listed in 2+ slots", "Level differs from PDF")
 */
export function parseOptionAndNotesCell(rawCell?: string | null): {
  options: string[];
  notes: string[];
  scope: 'general' | 'option-specific' | 'unclassified';
} {
  const raw = String(rawCell || '').trim();
  if (!raw || raw === '—' || raw === '-' || raw.toLowerCase() === 'none' || raw.toLowerCase() === 'general') {
    return { options: [], notes: [], scope: 'general' };
  }

  const lines = raw
    .split(/\r?\n|;/)
    .map(l => l.trim())
    .filter(l => l && l !== '—' && l !== '-');

  const options: string[] = [];
  const notes: string[] = [];

  for (const line of lines) {
    if (KNOWN_SOURCE_NOTES.some(rx => rx.test(line))) {
      notes.push(line);
      continue;
    }
    if (/^\?+$|^unknown$/i.test(line)) {
      notes.push('Unclassified option in source');
      return { options: [], notes, scope: 'unclassified' };
    }
    options.push(line);
  }

  // Deduplicate options by normalized key while keeping readable label
  const uniqueByKey = new Map<string, string>();
  for (const opt of options) {
    const key = normalizeOptionKey(opt) || opt.toLowerCase();
    if (!uniqueByKey.has(key)) {
      uniqueByKey.set(key, opt);
    }
  }

  const finalOptions = [...uniqueByKey.values()];
  return {
    options: finalOptions,
    notes,
    scope: finalOptions.length > 0 ? 'option-specific' : 'general',
  };
}

const STOP_WORDS = new Set(['the', 'of', 'in', 'and', 'for', 'to', 'a', 'an', 'ii', 'iii', 'iv', 'i', '1', '2', '3', '4']);

export function normalizeTitleTokens(title?: string | null): string[] {
  return String(title || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(tok => tok.length > 2 && !STOP_WORDS.has(tok));
}

/**
 * Determines whether two course titles with the same course code refer to the same academic subject
 * (accounting for OCR typos or minor wording differences across departments).
 */
export function areCourseTitlesSameSubject(titleA?: string | null, titleB?: string | null): boolean {
  const aClean = String(titleA || '').trim().toLowerCase();
  const bClean = String(titleB || '').trim().toLowerCase();
  if (!aClean || !bClean) return false;
  if (aClean === bClean || aClean.includes(bClean) || bClean.includes(aClean)) return true;

  const tokensA = normalizeTitleTokens(aClean);
  const tokensB = normalizeTitleTokens(bClean);
  if (tokensA.length === 0 || tokensB.length === 0) return aClean === bClean;

  const setB = new Set(tokensB);
  let overlap = 0;
  for (const t of tokensA) {
    if (setB.has(t) || [...setB].some(bt => bt.startsWith(t.slice(0, 5)) || t.startsWith(bt.slice(0, 5)))) {
      overlap++;
    }
  }
  const minLen = Math.min(tokensA.length, tokensB.length);
  return overlap / minLen >= 0.5;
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

function primaryCourseIdentityId(code?: string | null) {
  return `course_${normalizeKey(code).toLowerCase()}`;
}

function distinctCourseIdentityId(code?: string | null, title?: string | null) {
  return `course_${normalizeKey(code).toLowerCase()}_${normalizeKey(title).toLowerCase()}`;
}

function associationId(row: RawCurriculumCourse, courseId: string, deptId?: string) {
  return [
    'assoc',
    courseId,
    normalizeKey(deptId || row.department),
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
  const codeToCourseIds = new Map<string, string[]>();
  const titleToCourseCodes = new Map<string, Set<string>>();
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
    const baseId = primaryCourseIdentityId(cleanCode);

    // 1. Check duplicate rows from repeated scan pages
    if (row.is_duplicate) {
      reviewQueue.push({
        id: `review_dup_${idx}_${baseId}`,
        courseId: baseId,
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
        id: `review_id_${idx}_${baseId}`,
        courseId: baseId,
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
        id: `review_dept_${idx}_${baseId}`,
        courseId: baseId,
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
        id: `review_lvl_${idx}_${baseId}`,
        courseId: baseId,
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

    // 5. Resolve Canonical Course Identity:
    // Consolidate offerings across departments under one canonical course ID when they represent the same subject,
    // while preserving distinct identities if the same code is used for a genuinely different subject.
    const existingCandidateIds = codeToCourseIds.get(cleanCode) || [];
    let resolvedCourseId = '';
    for (const candId of existingCandidateIds) {
      const candCourse = coursesById.get(candId);
      if (candCourse && areCourseTitlesSameSubject(candCourse.title, cleanTitle)) {
        resolvedCourseId = candId;
        break;
      }
    }

    if (!resolvedCourseId) {
      if (existingCandidateIds.length === 0) {
        resolvedCourseId = baseId;
      } else {
        // Same code, genuinely different title/subject -> retain distinct identity and document conflict
        resolvedCourseId = distinctCourseIdentityId(cleanCode, cleanTitle);
        reviewQueue.push({
          id: `review_code_conflict_${idx}_${resolvedCourseId}`,
          courseId: resolvedCourseId,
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
          category: 'duplicate_or_conflict',
          flaggedField: 'course_identity',
          reasons: ['distinct_subject_with_same_code_retained'],
          status: 'imported',
        });
      }
      codeToCourseIds.set(cleanCode, [...existingCandidateIds, resolvedCourseId]);
    }

    // Track matching titles across different course codes (retain distinct identities, do not merge)
    const normTitleKey = normalizeTitleTokens(cleanTitle).join('_');
    if (normTitleKey) {
      const codesForTitle = titleToCourseCodes.get(normTitleKey) || new Set<string>();
      codesForTitle.add(cleanCode);
      titleToCourseCodes.set(normTitleKey, codesForTitle);
    }

    // 6. Evaluate field-level unit certainty without blocking the course itself
    const unitsVerified = isUnitsVerifiedForRow(row);
    const verifiedUnits = unitsVerified ? Number(row.units) : null;
    const status = classifyVerification(row, unitsVerified);

    if (!unitsVerified) {
      const unitReasons = [...(row.flags || []).filter(f => UNIT_UNCERTAINTY_FLAG.test(f))];
      if (row.units === null || row.units === undefined || Number(row.units) <= 0) {
        unitReasons.push('missing_units');
      }
      reviewQueue.push({
        id: `review_units_${idx}_${resolvedCourseId}`,
        courseId: resolvedCourseId,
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

    const existingCourse = coursesById.get(resolvedCourseId);
    if (!existingCourse) {
      coursesById.set(resolvedCourseId, {
        id: resolvedCourseId,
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

    const assocKey = associationId(row, resolvedCourseId, deptSpec.id);
    const existingAssoc = associationsById.get(assocKey);
    if (!existingAssoc || (!existingAssoc.unitsVerified && unitsVerified)) {
      associationsById.set(assocKey, {
        id: assocKey,
        courseId: resolvedCourseId,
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
  key: string;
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
  departmentIdOrName?: string | null;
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
    levels?: string[];
    semester?: string;
    semesters?: string[];
    units?: number | null;
    unitsVerified?: boolean;
    option?: string | null;
    options?: string[];
    programme?: string | null;
    source?: string;
  }>;
}

export function normalizeProgramme(raw?: string | null): '3-year' | '4-year' | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes('3') || clean.includes('direct')) return '3-year';
  if (clean.includes('4') || clean.includes('utme')) return '4-year';
  return null;
}

export function parseLevelAndSemesterLabel(label: string): { level: string; semester: 'First' | 'Second' } | null {
  const match = String(label || '').replace(/^H?ND[12]/,levelKey).match(/(100|200|300|400|500)\s*L?\s*[·•\-–]?\s*(First|Second|1st|2nd)/i);
  if (!match) return null;
  const levelNum = Number(match[1]);
  const semRaw = match[2].toLowerCase();
  const semester: 'First' | 'Second' = semRaw.startsWith('sec') || semRaw.startsWith('2') ? 'Second' : 'First';
  return { level: `${levelNum}L`, semester };
}

export function getCurriculumCoursesForSelection(query: CurriculumSelectionQuery): CurriculumCourseMatch[] {
  const department = query.departmentId || query.departmentIdOrName;
  if (department?.startsWith('campus:')) {
    const level = levelKey(String(query.level || ''));
    const semester = /^sec|^2/i.test(String(query.semester)) ? 'Second' : 'First';
    return (query.savedCourses || []).flatMap((course): CurriculumCourseMatch[] => {
      const levels = course.levels?.length ? course.levels : [course.level || ''];
      const semesters = course.semesters?.length ? course.semesters : [course.semester || ''];
      const options = course.options?.length ? course.options : course.option ? [course.option] : [];
      if (!(course.departmentIds || []).includes(department) && course.departmentId !== department) return [];
      if (!levels.map(levelKey).includes(level) || !semesters.some(s=>s.toLowerCase().startsWith(semester.toLowerCase()))) return [];
      if (options.length && !options.some(o=>optionsMatch(query.option || '',o))) return [];
      const id = course.id || course.code;
      const units = course.unitsVerified !== false && course.units ? course.units : null;
      return [{id,key:id,code:course.code,title:course.title,units,unitsVerified:!!units,
        option:course.option || null,programme:course.programme || null,level,semester}];
    });
  }
  const deptSpec = resolveDepartmentSpec(
    query.departmentId || query.departmentName || query.departmentIdOrName
  );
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

  const normalizedProg = normalizeProgramme(query.programme);
  const preferredProgramme = normalizedProg || '4-year';
  const courseById = new Map(canonicalCurriculum.courses.map(item => [item.id, item]));
  const canonicalCourseCodes = new Set(
    canonicalCurriculum.courses.map(item => item.code.replace(/\s+/g, '').toUpperCase())
  );

  // Filter matching associations for department, level, and semester
  // 100 Level: shared foundational courses load regardless of higher-level specialization option.
  // 200-400 Level: include department-wide/shared courses (scope === 'general') alongside courses matching the student's option,
  // while strictly excluding courses exclusive to unrelated options.
  const baseAssociations = canonicalCurriculum.associations.filter(assoc => {
    if (assoc.departmentId !== deptSpec.id) return false;
    if (assoc.level !== levelNumber) return false;
    if (assoc.semester !== semNormalized) return false;
    if (assoc.scope === 'option-specific' && assoc.option) {
      if (levelNumber === 100) {
        return !query.option || optionsMatch(query.option, assoc.option);
      }
      if (!query.option) return false;
      return optionsMatch(query.option, assoc.option);
    }
    return true;
  });

  // Resolve programme per scope bucket ('general' vs 'option-specific'):
  // Prefer associations tagged with the student's programme (or untagged),
  // but gracefully fall back to the department's associations for that bucket if the curriculum scan
  // only captured that level/semester bucket under the other programme (e.g. 100L under 4-year,
  // Industrial Technical Education 300L Second under 3-year, or Biology Education 300L/400L general courses under 3-year).
  const selectProgrammeBucket = (assocs: CurriculumAssociation[]) => {
    if (!normalizedProg) return assocs;
    const exactProg = assocs.filter(a => !a.programme || a.programme === normalizedProg);
    return exactProg.length > 0 ? exactProg : assocs;
  };

  const generalBucket = selectProgrammeBucket(
    baseAssociations.filter(a => a.scope !== 'option-specific' || !a.option)
  );
  const optionBucket = selectProgrammeBucket(
    baseAssociations.filter(a => a.scope === 'option-specific' && Boolean(a.option))
  );
  const deptAssociations = [...generalBucket, ...optionBucket];

  // Deduplicate by normalized course code, preferring:
  // 1) Student's exact programme (or 4-year by default)
  // 2) Verified units over unverified units
  const byCode = new Map<string, CurriculumCourseMatch>();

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
      key: course.id,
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
      const rawDepts = Array.isArray(saved.departmentIds) && saved.departmentIds.length > 0
        ? saved.departmentIds
        : saved.departmentId
        ? [saved.departmentId]
        : [];
      const matchesDept = rawDepts.some(
        d => d === deptSpec.id || resolveDepartmentSpec(d)?.id === deptSpec.id
      );
      if (!matchesDept) continue;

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
        continue;
      }

      // Do not re-insert consolidated curriculum-seeded courses that were already excluded for this level/semester/option
      const isSeededCatalogCourse =
        saved.source === 'curriculum_seed' ||
        String(saved.id || '').startsWith('curr_') ||
        canonicalCourseCodes.has(codeKey);
      if (isSeededCatalogCourse) continue;

      const savedLevelNum = Number.parseInt(String(saved.level || '').replace(/\D/g, ''), 10);
      if (savedLevelNum !== levelNumber) continue;
      const savedSem =
        String(saved.semester || 'First').toLowerCase().startsWith('sec') || String(saved.semester || '') === '2'
          ? 'Second'
          : 'First';
      if (savedSem !== semNormalized) continue;

      const savedOptions = [
        saved.option,
        ...(Array.isArray(saved.options) ? saved.options : []),
      ]
        .map(opt => String(opt || '').trim())
        .filter(opt => opt && opt !== '—' && opt !== '-' && opt.toLowerCase() !== 'general');

      if (savedOptions.length > 0 && levelNumber >= 200) {
        if (!query.option || !savedOptions.some(opt => optionsMatch(query.option, opt))) {
          continue;
        }
      }

      const resolvedId = saved.id || `course_${codeKey.toLowerCase()}`;
      byCode.set(codeKey, {
        id: resolvedId,
        key: resolvedId,
        code: cleanCode,
        title: saved.title?.trim() || cleanCode,
        units: savedUnitsVerified ? savedUnits : null,
        unitsVerified: savedUnitsVerified,
        option: savedOptions[0] ? formatOptionDisplay(savedOptions[0]) : null,
        programme: saved.programme || null,
        level: levelLabel,
        semester: semNormalized,
        flagReason: !savedUnitsVerified ? 'Confirm credit units from your course registration or result sheet.' : undefined,
      });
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
