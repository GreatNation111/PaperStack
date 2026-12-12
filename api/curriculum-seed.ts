import { FieldValue } from 'firebase-admin/firestore';
import { applyCors, publicErrorMessage } from '../lib/http.js';
import { adminDb, assertAdminRequest } from '../lib/firebaseAdmin.js';
import { writeAdminAudit } from '../lib/adminAudit.js';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

type SourceRow = {
  department?: string;
  programme_years?: number | null;
  level?: number | null;
  semester?: number | null;
  option?: string | null;
  code?: string;
  title?: string;
  units?: number | null;
  page?: number | string | null;
  is_duplicate?: boolean;
  flags?: string[];
};

type CanonicalDepartmentSpec = {
  id: string;
  name: string;
  code: string;
  icon: string;
  sourceNames: string[];
};

const CANONICAL_DEPARTMENTS: CanonicalDepartmentSpec[] = [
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

function normalizeDepartmentAliasKey(raw?: string | null): string {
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

function resolveDepartmentSpec(rawDepartmentName?: string | null): CanonicalDepartmentSpec | null {
  const raw = String(rawDepartmentName || '').trim();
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

const STOP_WORDS = new Set(['the', 'of', 'in', 'and', 'for', 'to', 'a', 'an', 'ii', 'iii', 'iv', 'i', '1', '2', '3', '4']);

function normalizeTitleTokens(title?: string | null): string[] {
  return String(title || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(tok => tok.length > 2 && !STOP_WORDS.has(tok));
}

function areCourseTitlesSameSubject(titleA?: string | null, titleB?: string | null): boolean {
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

function loadRawCurriculumSource(): { source: string; courses: SourceRow[] } {
  const cwdCandidate = path.resolve(process.cwd(), 'YABATECH UNN courses.json');
  if (existsSync(cwdCandidate)) {
    return JSON.parse(readFileSync(cwdCandidate, 'utf8'));
  }
  return JSON.parse(readFileSync(new URL('../YABATECH UNN courses.json', import.meta.url), 'utf8'));
}

const rawSource = loadRawCurriculumSource();
const unitUncertaintyFlag = /(review|unreadable|doubtful|assumed|inferred|partly_cut|not_printed)/i;

function normalize(value: unknown) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeCourseCode(code: string) {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function primaryCourseId(code: string) {
  return `course_${normalize(code).toLowerCase()}`;
}

function distinctCourseId(code: string, title: string) {
  return `course_${normalize(code).toLowerCase()}_${normalize(title).toLowerCase()}`;
}

function associationId(row: SourceRow, id: string, canonicalDeptId: string) {
  return [
    'assoc',
    id,
    normalize(canonicalDeptId),
    normalize(row.programme_years ? `${row.programme_years}-year` : 'general'),
    normalize(row.level),
    normalize(row.semester),
    normalize(row.option || 'general'),
  ]
    .join('_')
    .toLowerCase();
}

function canonicalLiveCourseDocId(courseCatalogId: string) {
  return courseCatalogId.startsWith('course_')
    ? `curr_${courseCatalogId.slice('course_'.length)}`
    : `curr_${normalize(courseCatalogId).toLowerCase()}`;
}

function isRowUnitsVerified(row: SourceRow): boolean {
  const units = Number(row.units);
  if (!Number.isFinite(units) || units <= 0) return false;
  if ((row.flags || []).some(flag => unitUncertaintyFlag.test(flag))) return false;
  return true;
}

type LiveCourseSeedItem = {
  docId: string;
  catalogCourseId: string;
  code: string;
  normalizedCode: string;
  title: string;
  normalizedTitle: string;
  level: string;
  levels: string[];
  semester: 'First' | 'Second';
  semesters: ('First' | 'Second')[];
  units: number | null;
  unitsVerified: boolean;
  options: string[];
  programmes: string[];
  departmentIds: string[];
  departmentNames: string[];
};

export type ReviewReportItem = {
  id: string;
  courseId: string;
  code: string;
  title: string;
  departmentId: string;
  department: string;
  programme: string | null;
  level: string | null;
  semester: string | null;
  option: string | null;
  extractedUnits: number | null;
  conflictingUnits?: number[];
  page: number | string | null;
  category:
    | 'units_unverified'
    | 'duplicate_or_conflict'
    | 'unresolved_department'
    | 'unresolved_level_or_semester'
    | 'missing_identity';
  flaggedField: string;
  reasons: string[];
  status: 'imported' | 'updated' | 'imported_without_units' | 'staged' | 'skipped';
};

function buildCurriculumCatalog() {
  const courses = new Map<
    string,
    { id: string; code: string; title: string; verifiedUnits: number | null; unitsVerified: boolean }
  >();
  const codeToCourseIds = new Map<string, string[]>();
  const associations = new Map<string, Record<string, any>>();
  const liveOfferings = new Map<string, LiveCourseSeedItem>();
  const departmentsNeeded = new Map<string, CanonicalDepartmentSpec>();
  const reviewRows: ReviewReportItem[] = [];
  const stagedRows: ReviewReportItem[] = [];

  for (const dept of CANONICAL_DEPARTMENTS) {
    departmentsNeeded.set(dept.id, dept);
  }

  const rawRows = rawSource.courses || [];
  for (let idx = 0; idx < rawRows.length; idx++) {
    const row = rawRows[idx];
    const cleanCode = normalizeCourseCode(row.code || '');
    const cleanTitle = String(row.title || '').trim();
    const baseId = primaryCourseId(cleanCode || `row_${idx}`);
    const deptSpec = resolveDepartmentSpec(row.department);
    const validLevel = typeof row.level === 'number' && [100, 200, 300, 400, 500].includes(row.level) ? row.level : null;
    const levelLabel = validLevel ? `${validLevel}L` : null;
    const semesterLabel: 'First' | 'Second' | null =
      row.semester === 1 ? 'First' : row.semester === 2 ? 'Second' : null;
    const progLabel = row.programme_years ? `${row.programme_years}-year` : null;

    // 1. Duplicate scan rows -> skipped & logged in review report
    if (row.is_duplicate) {
      reviewRows.push({
        id: `rev_dup_${idx}`,
        courseId: baseId,
        code: cleanCode || 'DUPLICATE',
        title: cleanTitle || 'Duplicate scan entry',
        departmentId: deptSpec?.id || '',
        department: row.department || 'Unassigned',
        programme: progLabel,
        level: levelLabel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'duplicate_or_conflict',
        flaggedField: 'duplicate_row',
        reasons: [...(row.flags || []), 'duplicate_scan_row'],
        status: 'skipped',
      });
      continue;
    }

    // 2. Missing course identity -> staged
    if (!cleanCode || !cleanTitle) {
      const item: ReviewReportItem = {
        id: `rev_id_${idx}`,
        courseId: baseId,
        code: cleanCode || 'MISSING_CODE',
        title: cleanTitle || 'Missing course title',
        departmentId: deptSpec?.id || '',
        department: row.department || 'Unassigned',
        programme: progLabel,
        level: levelLabel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'missing_identity',
        flaggedField: !cleanCode ? 'code' : 'title',
        reasons: [...(row.flags || []), 'missing_code_or_title'],
        status: 'staged',
      };
      reviewRows.push(item);
      stagedRows.push(item);
      continue;
    }

    // 3. Unresolved department -> staged (NEVER invent a new department!)
    if (!deptSpec) {
      const item: ReviewReportItem = {
        id: `rev_dept_${idx}`,
        courseId: baseId,
        code: cleanCode,
        title: cleanTitle,
        departmentId: '',
        department: row.department || 'Unassigned',
        programme: progLabel,
        level: levelLabel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'unresolved_department',
        flaggedField: 'department',
        reasons: [...(row.flags || []), 'unresolved_department'],
        status: 'staged',
      };
      reviewRows.push(item);
      stagedRows.push(item);
      continue;
    }

    // 4. Unresolved level or semester -> staged
    if (!levelLabel || !semesterLabel) {
      const item: ReviewReportItem = {
        id: `rev_lvl_${idx}`,
        courseId: baseId,
        code: cleanCode,
        title: cleanTitle,
        departmentId: deptSpec.id,
        department: deptSpec.name,
        programme: progLabel,
        level: levelLabel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'unresolved_level_or_semester',
        flaggedField: !levelLabel ? 'level' : 'semester',
        reasons: [...(row.flags || []), 'unresolved_level_or_semester'],
        status: 'staged',
      };
      reviewRows.push(item);
      stagedRows.push(item);
      continue;
    }

    // 5. Consolidate Canonical Course Identity across departments:
    // Reuse existing canonical course ID when titles represent the same subject;
    // retain distinct course identity if the same code refers to a genuinely different subject.
    const existingCandidateIds = codeToCourseIds.get(cleanCode) || [];
    let resolvedCourseId = '';
    for (const candId of existingCandidateIds) {
      const cand = courses.get(candId);
      if (cand && areCourseTitlesSameSubject(cand.title, cleanTitle)) {
        resolvedCourseId = candId;
        break;
      }
    }

    if (!resolvedCourseId) {
      if (existingCandidateIds.length === 0) {
        resolvedCourseId = baseId;
      } else {
        resolvedCourseId = distinctCourseId(cleanCode, cleanTitle);
        reviewRows.push({
          id: `rev_conflict_${idx}`,
          courseId: resolvedCourseId,
          code: cleanCode,
          title: cleanTitle,
          departmentId: deptSpec.id,
          department: deptSpec.name,
          programme: progLabel,
          level: levelLabel,
          semester: semesterLabel,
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

    // 6. Check unit certainty separately from course validity:
    const unitsVerified = isRowUnitsVerified(row);
    const verifiedUnits = unitsVerified ? Number(row.units) : null;

    if (!unitsVerified) {
      const unitReasons = [...(row.flags || []).filter(f => unitUncertaintyFlag.test(f))];
      if (row.units === null || row.units === undefined || Number(row.units) <= 0) {
        unitReasons.push('missing_units');
      }
      reviewRows.push({
        id: `rev_unit_${idx}`,
        courseId: resolvedCourseId,
        code: cleanCode,
        title: cleanTitle,
        departmentId: deptSpec.id,
        department: deptSpec.name,
        programme: progLabel,
        level: levelLabel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        extractedUnits: typeof row.units === 'number' ? row.units : null,
        page: row.page ?? null,
        category: 'units_unverified',
        flaggedField: 'units',
        reasons: unitReasons.length ? unitReasons : ['units_unverified'],
        status: 'imported_without_units',
      });
    }

    const existingCourse = courses.get(resolvedCourseId);
    if (!existingCourse) {
      courses.set(resolvedCourseId, {
        id: resolvedCourseId,
        code: cleanCode,
        title: cleanTitle,
        verifiedUnits,
        unitsVerified,
      });
    } else if (!existingCourse.unitsVerified && unitsVerified && verifiedUnits !== null) {
      existingCourse.verifiedUnits = verifiedUnits;
      existingCourse.unitsVerified = true;
    }

    const assocId = associationId(row, resolvedCourseId, deptSpec.id);
    const existingAssoc = associations.get(assocId);
    if (!existingAssoc || (!existingAssoc.unitsVerified && unitsVerified)) {
      associations.set(assocId, {
        courseId: resolvedCourseId,
        code: cleanCode,
        title: cleanTitle,
        departmentId: deptSpec.id,
        departmentName: deptSpec.name,
        programme: progLabel,
        level: validLevel,
        semester: semesterLabel,
        option: row.option?.trim() || null,
        units: verifiedUnits,
        unitsVerified,
        scope: row.option ? 'option-specific' : 'general',
        sourcePage: row.page ?? null,
        flags: row.flags || [],
      });
    }

    // One canonical live course document per canonical course identity (never duplicating per department!)
    const existingOffering = liveOfferings.get(resolvedCourseId);
    if (existingOffering) {
      if (!existingOffering.departmentIds.includes(deptSpec.id)) {
        existingOffering.departmentIds.push(deptSpec.id);
      }
      if (!existingOffering.departmentNames.includes(deptSpec.name)) {
        existingOffering.departmentNames.push(deptSpec.name);
      }
      if (!existingOffering.levels.includes(levelLabel)) {
        existingOffering.levels.push(levelLabel);
      }
      if (!existingOffering.semesters.includes(semesterLabel)) {
        existingOffering.semesters.push(semesterLabel);
      }
      if (row.option?.trim() && !existingOffering.options.includes(row.option.trim())) {
        existingOffering.options.push(row.option.trim());
      }
      if (progLabel && !existingOffering.programmes.includes(progLabel)) {
        existingOffering.programmes.push(progLabel);
      }
      if (!existingOffering.unitsVerified && unitsVerified && verifiedUnits !== null) {
        existingOffering.units = verifiedUnits;
        existingOffering.unitsVerified = true;
      }
    } else {
      liveOfferings.set(resolvedCourseId, {
        docId: canonicalLiveCourseDocId(resolvedCourseId),
        catalogCourseId: resolvedCourseId,
        code: cleanCode,
        normalizedCode: cleanCode.replace(/\s+/g, ''),
        title: cleanTitle,
        normalizedTitle: cleanTitle.toLowerCase(),
        level: levelLabel,
        levels: [levelLabel],
        semester: semesterLabel,
        semesters: [semesterLabel],
        units: verifiedUnits,
        unitsVerified,
        options: row.option?.trim() ? [row.option.trim()] : [],
        programmes: progLabel ? [progLabel] : [],
        departmentIds: [deptSpec.id],
        departmentNames: [deptSpec.name],
      });
    }
  }

  return {
    courses: [...courses.values()],
    associations: [...associations.entries()].map(([id, value]) => ({ id, ...value })) as Array<Record<string, any> & { id: string }>,
    liveOfferings: [...liveOfferings.values()],
    departments: [...departmentsNeeded.values()],
    reviewRows,
    stagedRows,
  };
}

const curriculumCatalog = buildCurriculumCatalog();

async function requireAdmin(req: any) {
  return assertAdminRequest(req);
}

async function analyzeDatabaseState() {
  const db = adminDb();
  const [liveCoursesSnap, liveDeptsSnap, catalogSnap, associationSnap] = await Promise.all([
    db.collection('courses').get(),
    db.collection('departments').get(),
    db.collection('course_catalog').select('source', 'unitsVerified', 'verifiedUnits', 'code', 'title').get(),
    db.collection('curriculum_associations').select('source', 'unitsVerified', 'units').get(),
  ]);

  // Map existing Firestore department documents to canonical departments using ID, name, code, or alias
  // so we NEVER create duplicate departments (e.g. "Home Economics ED." or "Integrated Science ED.")!
  const canonicalToExistingDeptDocId = new Map<string, string>();
  const duplicateDepartmentDocs: Array<{
    canonicalId: string;
    canonicalName: string;
    primaryDocId: string;
    duplicateDocId: string;
    duplicateName: string;
  }> = [];

  for (const docSnap of liveDeptsSnap.docs) {
    const data = docSnap.data() || {};
    const matchedSpec =
      resolveDepartmentSpec(docSnap.id) ||
      resolveDepartmentSpec(data.name) ||
      resolveDepartmentSpec(data.code);
    if (matchedSpec) {
      const existingPrimary = canonicalToExistingDeptDocId.get(matchedSpec.id);
      if (!existingPrimary) {
        canonicalToExistingDeptDocId.set(matchedSpec.id, docSnap.id);
      } else {
        // Prefer the non-abbreviated or originally established department document as primary
        const currentIsSeedId = docSnap.id === matchedSpec.id && String(data.code || '').endsWith('ED');
        if (currentIsSeedId) {
          duplicateDepartmentDocs.push({
            canonicalId: matchedSpec.id,
            canonicalName: matchedSpec.name,
            primaryDocId: existingPrimary,
            duplicateDocId: docSnap.id,
            duplicateName: data.name || docSnap.id,
          });
        } else {
          duplicateDepartmentDocs.push({
            canonicalId: matchedSpec.id,
            canonicalName: matchedSpec.name,
            primaryDocId: docSnap.id,
            duplicateDocId: existingPrimary,
            duplicateName: matchedSpec.name,
          });
          canonicalToExistingDeptDocId.set(matchedSpec.id, docSnap.id);
        }
      }
    }
  }

  // Group existing live courses by normalized code and match by subject title compatibility
  const existingCoursesByCode = new Map<string, Array<{ id: string; data: Record<string, any> }>>();
  const existingCourseByDocId = new Map<string, { id: string; data: Record<string, any> }>();
  const legacySessionCourseIds: string[] = [];
  const duplicateCourseGroups: Array<{
    code: string;
    title: string;
    primaryDocId: string;
    duplicateDocIds: string[];
  }> = [];

  for (const docSnap of liveCoursesSnap.docs) {
    const data = docSnap.data();
    const entry = { id: docSnap.id, data };
    existingCourseByDocId.set(docSnap.id, entry);
    const code = normalizeCourseCode(data.code || '');
    if (code) {
      const list = existingCoursesByCode.get(code) || [];
      list.push(entry);
      existingCoursesByCode.set(code, list);
    }
    const isSeededDoc = data.source === 'curriculum_seed' || docSnap.id.startsWith('curr_');
    if (isSeededDoc && (data.academicYear || data.academicYearKey)) {
      legacySessionCourseIds.push(docSnap.id);
    }
  }

  // Detect duplicate course documents that represent the same subject
  for (const [code, entries] of existingCoursesByCode.entries()) {
    if (entries.length <= 1) continue;
    const visited = new Set<string>();
    for (let i = 0; i < entries.length; i++) {
      const primary = entries[i];
      if (visited.has(primary.id)) continue;
      const dupIds: string[] = [];
      for (let j = i + 1; j < entries.length; j++) {
        const candidate = entries[j];
        if (visited.has(candidate.id)) continue;
        if (areCourseTitlesSameSubject(primary.data.title, candidate.data.title)) {
          dupIds.push(candidate.id);
          visited.add(candidate.id);
        }
      }
      if (dupIds.length > 0) {
        visited.add(primary.id);
        duplicateCourseGroups.push({
          code,
          title: primary.data.title || code,
          primaryDocId: primary.id,
          duplicateDocIds: dupIds,
        });
      }
    }
  }

  const matchedExistingByCatalogId = new Map<string, { id: string; data: Record<string, any> }>();
  let newLiveCourses = 0;
  let updatedLiveCourses = 0;
  let unchangedLiveCourses = 0;
  let coursesImportedWithoutUnits = 0;

  for (const item of curriculumCatalog.liveOfferings) {
    if (!item.unitsVerified) coursesImportedWithoutUnits++;

    // Map canonical department IDs to the authoritative department IDs in Firestore
    const targetDeptIds = item.departmentIds.map(dId => canonicalToExistingDeptDocId.get(dId) || dId);

    // Match by exact docId first, then by normalized course code + subject compatibility
    let match = existingCourseByDocId.get(item.docId);
    if (!match) {
      const candidates = existingCoursesByCode.get(item.code) || [];
      match = candidates.find(c => areCourseTitlesSameSubject(c.data.title, item.title));
    }

    if (!match) {
      newLiveCourses++;
    } else {
      matchedExistingByCatalogId.set(item.catalogCourseId, match);
      const currentDepts: string[] = Array.isArray(match.data.departmentIds)
        ? match.data.departmentIds
        : match.data.departmentId
        ? [match.data.departmentId]
        : [];
      const missingDepts = targetDeptIds.some(deptId => !currentDepts.includes(deptId));
      const currentLevels: string[] = Array.isArray(match.data.levels)
        ? match.data.levels
        : match.data.level
        ? [match.data.level]
        : [];
      const missingLevels = item.levels.some(lvl => !currentLevels.includes(lvl));
      const missingUnits = (!match.data.units || !match.data.unitsVerified) && item.unitsVerified && item.units !== null;
      const hasLegacySession =
        (match.data.source === 'curriculum_seed' || match.id.startsWith('curr_')) &&
        Boolean(match.data.academicYear || match.data.academicYearKey);
      if (missingDepts || missingLevels || missingUnits || hasLegacySession) {
        updatedLiveCourses++;
      } else {
        unchangedLiveCourses++;
      }
    }
  }

  const existingDepartments = canonicalToExistingDeptDocId.size;
  const newDepartments = curriculumCatalog.departments.length - existingDepartments;
  const existingAssociationIds = new Set(associationSnap.docs.map(d => d.id));

  const categoryCounts = {
    units_unverified: curriculumCatalog.reviewRows.filter(r => r.category === 'units_unverified').length,
    duplicate_or_conflict: curriculumCatalog.reviewRows.filter(r => r.category === 'duplicate_or_conflict').length,
    unresolved_department: curriculumCatalog.reviewRows.filter(r => r.category === 'unresolved_department').length,
    unresolved_level_or_semester: curriculumCatalog.reviewRows.filter(r => r.category === 'unresolved_level_or_semester').length,
    missing_identity: curriculumCatalog.reviewRows.filter(r => r.category === 'missing_identity').length,
  };

  return {
    canonicalToExistingDeptDocId,
    duplicateDepartmentDocs,
    duplicateCourseGroups,
    matchedExistingByCatalogId,
    legacySessionCourseIds,
    existingCatalogDocs: new Map(catalogSnap.docs.map(d => [d.id, d.data() as Record<string, any>])),
    existingAssociationDocs: new Map(associationSnap.docs.map(d => [d.id, d.data() as Record<string, any>])),
    summary: {
      source: rawSource.source,
      sourceRows: rawSource.courses.length,
      verifiedCourses: curriculumCatalog.liveOfferings.length,
      coursesWithVerifiedUnits: curriculumCatalog.liveOfferings.filter(c => c.unitsVerified).length,
      coursesImportedWithoutUnits,
      verifiedAssociations: curriculumCatalog.associations.length,
      reviewRows: curriculumCatalog.reviewRows.length,
      stagedRows: curriculumCatalog.stagedRows.length,
      legacySessionCoursesToClean: legacySessionCourseIds.length,
      newCourses: newLiveCourses + updatedLiveCourses,
      newCoursesToCreate: newLiveCourses,
      coursesToEnrich: updatedLiveCourses,
      reusedCourses: unchangedLiveCourses,
      newDepartments,
      existingDepartments,
      duplicateDepartmentsDetected: duplicateDepartmentDocs.length,
      duplicateDepartmentDetails: duplicateDepartmentDocs,
      duplicateCoursesDetected: duplicateCourseGroups.reduce((sum, g) => sum + g.duplicateDocIds.length, 0),
      duplicateCourseSample: duplicateCourseGroups.slice(0, 25),
      newAssociations: curriculumCatalog.associations.filter(item => !existingAssociationIds.has(item.id)).length,
      preservedAssociations: curriculumCatalog.associations.filter(item => existingAssociationIds.has(item.id)).length,
      categoryCounts,
      departmentBreakdown: curriculumCatalog.departments.map(dept => ({
        id: canonicalToExistingDeptDocId.get(dept.id) || dept.id,
        canonicalId: dept.id,
        name: dept.name,
        matchedExistingDocId: canonicalToExistingDeptDocId.get(dept.id) || null,
        courseCount: curriculumCatalog.liveOfferings.filter(item => item.departmentIds.includes(dept.id)).length,
        verifiedUnitsCount: curriculumCatalog.liveOfferings.filter(
          item => item.departmentIds.includes(dept.id) && item.unitsVerified
        ).length,
        unverifiedUnitsCount: curriculumCatalog.liveOfferings.filter(
          item => item.departmentIds.includes(dept.id) && !item.unitsVerified
        ).length,
      })),
      reviewSample: curriculumCatalog.reviewRows.slice(0, 12).map(item => ({
        code: item.code,
        department: item.department,
        page: item.page,
        reasons: item.reasons,
      })),
      reviewReport: curriculumCatalog.reviewRows.slice(0, 350),
    },
  };
}

export default async function handler(req: any, res: any) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const user = await requireAdmin(req);
    const action = req.body?.action || 'preview';

    // Handle inline admin resolution of a review item or course correction (with full audit trail)
    if (action === 'resolve_item') {
      const db = adminDb();
      const now = new Date();
      const code = normalizeCourseCode(req.body?.code || '');
      const title = String(req.body?.title || '').trim();
      const rawDept = String(req.body?.departmentId || '').trim();
      const resolvedSpec = resolveDepartmentSpec(rawDept);
      const level = String(req.body?.level || '100L').trim();
      const semester: 'First' | 'Second' =
        String(req.body?.semester || 'First').trim() === 'Second' ? 'Second' : 'First';
      const unitsNum = Number(req.body?.units);
      const hasValidUnits = Number.isFinite(unitsNum) && unitsNum > 0;
      const option = req.body?.option ? String(req.body.option).trim() : null;

      if (!code || !title || !rawDept || !level) {
        return res.status(400).json({ error: 'Course code, title, department, and level are required.' });
      }

      const stateBefore = await analyzeDatabaseState();
      const authoritativeDeptId = resolvedSpec
        ? stateBefore.canonicalToExistingDeptDocId.get(resolvedSpec.id) || resolvedSpec.id
        : rawDept;

      const catId = primaryCourseId(code);
      const existingMatch = stateBefore.matchedExistingByCatalogId.get(catId);
      const docId = existingMatch?.id || canonicalLiveCourseDocId(catId);
      const courseRef = db.doc(`courses/${docId}`);
      const existingSnap = await courseRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() || {} : {};
      const existingDepts: string[] = Array.isArray(existingData.departmentIds)
        ? existingData.departmentIds
        : existingData.departmentId
        ? [existingData.departmentId]
        : [];
      const mergedDepts = [...new Set([...existingDepts, authoritativeDeptId])];
      const existingLevels: string[] = Array.isArray(existingData.levels)
        ? existingData.levels
        : existingData.level
        ? [existingData.level]
        : [];
      const mergedLevels = [...new Set([...existingLevels, level])];

      await courseRef.set(
        {
          id: docId,
          code,
          normalizedCode: code.replace(/\s+/g, ''),
          title,
          normalizedTitle: title.toLowerCase(),
          departmentId: mergedDepts[0],
          departmentIds: mergedDepts,
          level: existingData.level || level,
          levels: mergedLevels,
          semester: existingData.semester || semester,
          ...(option ? { option, options: [...new Set([...(existingData.options || []), option])] } : {}),
          ...(hasValidUnits ? { units: unitsNum, unitsVerified: true } : {}),
          source: 'admin_correction',
          correctedBy: user.uid,
          correctedAt: now,
          lastUpdated: now,
          ...(!existingSnap.exists ? { papers: 0, lecturer: '', driveFolderUrl: '', createdAt: now } : {}),
        },
        { merge: true }
      );

      await db.doc(`course_catalog/${catId}`).set(
        {
          code,
          title,
          ...(hasValidUnits ? { verifiedUnits: unitsNum, unitsVerified: true, verificationStatus: 'verified' } : {}),
          source: 'admin_correction',
          correctedBy: user.uid,
          correctedAt: now,
        },
        { merge: true }
      );

      // Persist reusable admin correction record for future imports and prefill workflows
      await db.collection('admin_corrections').add({
        correctionType: 'canonical_course_correction',
        courseId: catId,
        liveCourseDocId: docId,
        code,
        title,
        departmentId: authoritativeDeptId,
        level,
        semester,
        option,
        units: hasValidUnits ? unitsNum : null,
        previousValues: existingSnap.exists
          ? {
              title: existingData.title || null,
              units: existingData.units ?? null,
              departmentIds: existingData.departmentIds || [],
              levels: existingData.levels || [],
            }
          : null,
        correctedBy: user.uid,
        correctedByEmail: user.email || null,
        reason: req.body?.reason || 'Admin review verification',
        createdAt: now,
      });

      await db.collection('admin_logs').add({
        type: 'curriculum.resolve_item',
        adminId: user.uid,
        createdAt: now,
        code,
        title,
        departmentId: authoritativeDeptId,
        level,
        semester,
        units: hasValidUnits ? unitsNum : null,
      });
      await writeAdminAudit({
        uid: user.uid,
        email: user.email,
        action: 'settings',
        target: code || docId,
        before: existingSnap.exists ? { title: existingData.title || '', units: existingData.units ?? '' } : null,
        after: { title, units: hasValidUnits ? unitsNum : '' },
        req,
      });

      const updatedState = await analyzeDatabaseState();
      return res.status(200).json({
        resolved: { docId, code, title, units: hasValidUnits ? unitsNum : null },
        preview: updatedState.summary,
      });
    }

    const state = await analyzeDatabaseState();

    if (action !== 'seed') {
      return res.status(200).json({ preview: state.summary });
    }

    const db = adminDb();
    const now = new Date();
    const operationId = `curriculum_${Date.now()}_${user.uid.slice(0, 8)}`;

    type BatchOp = {
      type: 'set' | 'merge';
      path: string;
      value: Record<string, unknown>;
    };
    const ops: BatchOp[] = [];

    let createdDepartments = 0;
    let createdLiveCourses = 0;
    let enrichedLiveCourses = 0;
    let preservedLiveCourses = 0;
    let createdCatalogCourses = 0;
    let createdAssociations = 0;
    let migratedLegacySessionCourses = 0;
    let stagedCount = 0;

    // 1. NEVER create a duplicate department if an alias/name match already exists in Firestore!
    for (const dept of curriculumCatalog.departments) {
      if (!state.canonicalToExistingDeptDocId.has(dept.id)) {
        ops.push({
          type: 'set',
          path: `departments/${dept.id}`,
          value: {
            id: dept.id,
            name: dept.name,
            code: dept.code,
            icon: dept.icon,
          },
        });
        state.canonicalToExistingDeptDocId.set(dept.id, dept.id);
        createdDepartments++;
      }
    }

    // 2. Seed or enrich canonical `courses` without duplicating across departments or adding session fields
    const handledCourseDocIds = new Set<string>();

    for (const item of curriculumCatalog.liveOfferings) {
      const authoritativeDeptIds = [
        ...new Set(item.departmentIds.map(dId => state.canonicalToExistingDeptDocId.get(dId) || dId)),
      ];
      const existing = state.matchedExistingByCatalogId.get(item.catalogCourseId);

      if (!existing) {
        handledCourseDocIds.add(item.docId);
        ops.push({
          type: 'set',
          path: `courses/${item.docId}`,
          value: {
            id: item.docId,
            catalogCourseId: item.catalogCourseId,
            code: item.code,
            normalizedCode: item.normalizedCode,
            title: item.title,
            normalizedTitle: item.normalizedTitle,
            departmentId: authoritativeDeptIds[0],
            departmentIds: authoritativeDeptIds,
            level: item.level,
            levels: item.levels,
            semester: item.semester,
            semesters: item.semesters,
            units: item.units,
            unitsVerified: item.unitsVerified,
            options: item.options,
            programmes: item.programmes,
            papers: 0,
            lecturer: '',
            driveFolderUrl: '',
            source: 'curriculum_seed',
            createdAt: now,
            lastUpdated: now,
            createdByOperation: operationId,
          },
        });
        createdLiveCourses++;
      } else {
        handledCourseDocIds.add(existing.id);
        const isAdminCorrected = existing.data.source === 'admin_correction';
        const currentDepts: string[] = Array.isArray(existing.data.departmentIds)
          ? existing.data.departmentIds
          : existing.data.departmentId
          ? [existing.data.departmentId]
          : [];
        const mergedDepts = [...new Set([...currentDepts, ...authoritativeDeptIds])];
        const needsDeptMerge = mergedDepts.length > currentDepts.length;

        const currentLevels: string[] = Array.isArray(existing.data.levels)
          ? existing.data.levels
          : existing.data.level
          ? [existing.data.level]
          : [];
        const mergedLevels = [...new Set([...currentLevels, ...item.levels])];
        const needsLevelMerge = mergedLevels.length > currentLevels.length;

        const currentOptions: string[] = Array.isArray(existing.data.options)
          ? existing.data.options
          : existing.data.option
          ? [existing.data.option]
          : [];
        const mergedOptions = [...new Set([...currentOptions, ...item.options])];

        const needsUnits =
          !isAdminCorrected &&
          (!existing.data.units || !existing.data.unitsVerified) &&
          item.unitsVerified &&
          item.units !== null;
        const isSeededCourse = existing.data.source === 'curriculum_seed' || existing.id.startsWith('curr_');
        const hasLegacySession = isSeededCourse && Boolean(existing.data.academicYear || existing.data.academicYearKey);

        if (needsDeptMerge || needsLevelMerge || needsUnits || hasLegacySession) {
          if (hasLegacySession) migratedLegacySessionCourses++;
          ops.push({
            type: 'merge',
            path: `courses/${existing.id}`,
            value: {
              catalogCourseId: item.catalogCourseId,
              departmentId: existing.data.departmentId || mergedDepts[0],
              departmentIds: mergedDepts,
              levels: mergedLevels,
              ...(mergedOptions.length ? { options: mergedOptions } : {}),
              ...(item.programmes.length ? { programmes: item.programmes } : {}),
              ...(needsUnits ? { units: item.units, unitsVerified: true } : {}),
              ...(existing.data.unitsVerified === undefined && !needsUnits
                ? { unitsVerified: Boolean(existing.data.units && Number(existing.data.units) > 0) }
                : {}),
              ...(hasLegacySession
                ? {
                    academicYear: FieldValue.delete(),
                    academicYearKey: FieldValue.delete(),
                  }
                : {}),
              lastUpdated: now,
            },
          });
          enrichedLiveCourses++;
        } else {
          preservedLiveCourses++;
        }
      }
    }

    // Clean any remaining legacy seeded courses that had `academicYear` / `academicYearKey`
    for (const docId of state.legacySessionCourseIds) {
      if (handledCourseDocIds.has(docId)) continue;
      ops.push({
        type: 'merge',
        path: `courses/${docId}`,
        value: {
          academicYear: FieldValue.delete(),
          academicYearKey: FieldValue.delete(),
          lastUpdated: now,
        },
      });
      migratedLegacySessionCourses++;
    }

    // 3. Keep `course_catalog` and `curriculum_associations` in sync (never overwriting admin_correction)
    for (const course of curriculumCatalog.courses) {
      const existingCat = state.existingCatalogDocs.get(course.id);
      if (existingCat?.source === 'admin_correction') continue;
      if (existingCat && (existingCat.unitsVerified || !course.unitsVerified)) continue;
      ops.push({
        type: 'set',
        path: `course_catalog/${course.id}`,
        value: {
          code: course.code,
          title: course.title,
          verifiedUnits: course.verifiedUnits,
          unitsVerified: course.unitsVerified,
          verificationStatus: course.unitsVerified ? 'verified' : 'unverified_units',
          source: rawSource.source,
          createdAt: now,
          createdByOperation: operationId,
        },
      });
      createdCatalogCourses++;
    }

    for (const association of curriculumCatalog.associations) {
      const existingAssoc = state.existingAssociationDocs.get(association.id);
      if (existingAssoc?.source === 'admin_correction') continue;
      if (existingAssoc && (existingAssoc.unitsVerified || !association.unitsVerified)) continue;
      const authoritativeDeptId =
        state.canonicalToExistingDeptDocId.get(String(association.departmentId || '')) || association.departmentId;
      ops.push({
        type: 'set',
        path: `curriculum_associations/${association.id}`,
        value: {
          ...association,
          departmentId: authoritativeDeptId,
          canonicalDepartmentId: association.departmentId,
          verificationStatus: association.unitsVerified ? 'verified' : 'unverified_units',
          source: rawSource.source,
          createdAt: now,
          createdByOperation: operationId,
        },
      });
      createdAssociations++;
    }

    // 4. Write genuinely unresolved records to `curriculum_staging` for admin review
    for (const staged of curriculumCatalog.stagedRows) {
      ops.push({
        type: 'set',
        path: `curriculum_staging/${staged.id}`,
        value: {
          ...staged,
          source: rawSource.source,
          updatedAt: now,
          operationId,
        },
      });
      stagedCount++;
    }

    // Commit in batches of 400
    for (let index = 0; index < ops.length; index += 400) {
      const batch = db.batch();
      for (const op of ops.slice(index, index + 400)) {
        const ref = db.doc(op.path);
        if (op.type === 'merge') {
          batch.set(ref, op.value, { merge: true });
        } else {
          batch.set(ref, op.value);
        }
      }
      await batch.commit();
    }

    const result = {
      operationId,
      createdCourses: createdLiveCourses,
      enrichedCourses: enrichedLiveCourses,
      reusedCourses: preservedLiveCourses,
      coursesImportedWithoutUnits: state.summary.coursesImportedWithoutUnits,
      migratedLegacySessionCourses,
      createdDepartments,
      existingDepartmentsMatched: state.summary.existingDepartments,
      duplicateDepartmentsDetected: state.summary.duplicateDepartmentsDetected,
      duplicateCoursesDetected: state.summary.duplicateCoursesDetected,
      createdCatalogCourses,
      createdAssociations,
      preservedAssociations: curriculumCatalog.associations.length - createdAssociations,
      stagedRows: stagedCount,
      reviewRows: curriculumCatalog.reviewRows.length,
      failedWrites: 0,
    };

    await db.collection('admin_logs').add({
      type: 'curriculum.seed',
      adminId: user.uid,
      createdAt: now,
      operationId,
      result,
      source: rawSource.source,
    });
    await writeAdminAudit({
      uid: user.uid,
      email: user.email,
      action: 'settings',
      target: 'curriculum',
      after: {
        operationId,
        createdCourses: result.createdCourses,
        enrichedCourses: result.enrichedCourses,
      },
      req,
    });

    return res.status(200).json({ result });
  } catch (error: any) {
    const status = Number(error?.status) || 500;
    console.error('Curriculum seed error:', error);
    const fallback = 'Could not complete the curriculum seed. No unreviewed records were written.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: publicErrorMessage(error, fallback, status),
    });
  }
}
