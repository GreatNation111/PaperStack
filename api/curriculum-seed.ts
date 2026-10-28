import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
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

function resolveDepartmentSpec(rawDepartmentName?: string | null): CanonicalDepartmentSpec | null {
  const lower = String(rawDepartmentName || '').trim().toLowerCase();
  if (!lower) return null;
  const matched = CANONICAL_DEPARTMENTS.find(
    dept => dept.id.toLowerCase() === lower || dept.sourceNames.includes(lower) || dept.name.toLowerCase() === lower
  );
  return matched || null;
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

function courseId(row: SourceRow) {
  return `course_${normalize(row.code).toLowerCase()}_${normalize(row.title).toLowerCase()}`;
}

function associationId(row: SourceRow, id: string) {
  return [
    'assoc',
    id,
    normalize(row.department),
    normalize(row.programme_years ? `${row.programme_years}-year` : 'general'),
    normalize(row.level),
    normalize(row.semester),
    normalize(row.option || 'general'),
  ]
    .join('_')
    .toLowerCase();
}

function liveCourseOfferingKey(code: string, level: string, semester: string) {
  return `${normalizeCourseCode(code).replace(/\s+/g, '')}|${level}|${semester}`;
}

function liveCourseOfferingDocId(code: string, level: string, semester: string) {
  const codeSlug = normalizeCourseCode(code).toLowerCase().replace(/[^a-z0-9]/g, '');
  const levelSlug = level.toLowerCase().replace(/[^a-z0-9]/g, '');
  const semSlug = semester.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `curr_${codeSlug}_${levelSlug}_${semSlug}`;
}

function isRowUnitsVerified(row: SourceRow): boolean {
  const units = Number(row.units);
  if (!Number.isFinite(units) || units <= 0) return false;
  if ((row.flags || []).some(flag => unitUncertaintyFlag.test(flag))) return false;
  return true;
}

type LiveCourseSeedItem = {
  docId: string;
  offeringKey: string;
  code: string;
  normalizedCode: string;
  title: string;
  normalizedTitle: string;
  level: string;
  semester: 'First' | 'Second';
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
  const associations = new Map<string, Record<string, unknown>>();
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
    const id = courseId(row);
    const cleanCode = normalizeCourseCode(row.code || '');
    const cleanTitle = String(row.title || '').trim();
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
        courseId: id,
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
        courseId: id,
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

    // 3. Unresolved department -> staged
    if (!deptSpec) {
      const item: ReviewReportItem = {
        id: `rev_dept_${idx}`,
        courseId: id,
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
        courseId: id,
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

    // 5. Valid Course Identity & Association!
    // Check unit certainty separately from course validity:
    const unitsVerified = isRowUnitsVerified(row);
    const verifiedUnits = unitsVerified ? Number(row.units) : null;

    if (!unitsVerified) {
      const unitReasons = [...(row.flags || []).filter(f => unitUncertaintyFlag.test(f))];
      if (row.units === null || row.units === undefined || Number(row.units) <= 0) {
        unitReasons.push('missing_units');
      }
      reviewRows.push({
        id: `rev_unit_${idx}`,
        courseId: id,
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

    const existingCourse = courses.get(id);
    if (!existingCourse) {
      courses.set(id, {
        id,
        code: cleanCode,
        title: cleanTitle,
        verifiedUnits,
        unitsVerified,
      });
    } else if (!existingCourse.unitsVerified && unitsVerified && verifiedUnits !== null) {
      existingCourse.verifiedUnits = verifiedUnits;
      existingCourse.unitsVerified = true;
    }

    const assocId = associationId(row, id);
    const existingAssoc = associations.get(assocId);
    if (!existingAssoc || (!existingAssoc.unitsVerified && unitsVerified)) {
      associations.set(assocId, {
        courseId: id,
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

    const offeringKey = liveCourseOfferingKey(cleanCode, levelLabel, semesterLabel);
    const existingOffering = liveOfferings.get(offeringKey);
    if (existingOffering) {
      if (!existingOffering.departmentIds.includes(deptSpec.id)) {
        existingOffering.departmentIds.push(deptSpec.id);
      }
      if (!existingOffering.departmentNames.includes(deptSpec.name)) {
        existingOffering.departmentNames.push(deptSpec.name);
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
      liveOfferings.set(offeringKey, {
        docId: liveCourseOfferingDocId(cleanCode, levelLabel, semesterLabel),
        offeringKey,
        code: cleanCode,
        normalizedCode: cleanCode.replace(/\s+/g, ''),
        title: cleanTitle,
        normalizedTitle: cleanTitle.toLowerCase(),
        level: levelLabel,
        semester: semesterLabel,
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
    associations: [...associations.entries()].map(([id, value]) => ({ id, ...value })),
    liveOfferings: [...liveOfferings.values()],
    departments: [...departmentsNeeded.values()],
    reviewRows,
    stagedRows,
  };
}

const curriculumCatalog = buildCurriculumCatalog();

async function requireAdmin(req: any) {
  const header = String(req.headers?.authorization || '');
  if (!header.startsWith('Bearer ')) {
    throw Object.assign(new Error('Sign in as an administrator to manage the curriculum catalogue.'), { status: 401 });
  }
  const user = await verifyActiveIdToken(header.slice(7));
  const adminSnap = await adminDb().doc(`admins/${user.uid}`).get();
  if (!adminSnap.exists) {
    throw Object.assign(new Error('You are not authorized to seed the curriculum catalogue.'), { status: 403 });
  }
  return user;
}

async function analyzeDatabaseState() {
  const db = adminDb();
  const [liveCoursesSnap, liveDeptsSnap, catalogSnap, associationSnap] = await Promise.all([
    db.collection('courses').get(),
    db.collection('departments').get(),
    db.collection('course_catalog').select('source', 'unitsVerified', 'verifiedUnits').get(),
    db.collection('curriculum_associations').select('source', 'unitsVerified', 'units').get(),
  ]);

  const existingDeptsById = new Set(liveDeptsSnap.docs.map(d => d.id));
  const existingOfferingsByKey = new Map<string, { id: string; data: Record<string, any> }>();
  const legacySessionCourseIds: string[] = [];

  for (const docSnap of liveCoursesSnap.docs) {
    const data = docSnap.data();
    const code = normalizeCourseCode(data.code || '');
    const level = String(data.level || '').trim();
    const semester = String(data.semester || 'First').trim() === 'Second' ? 'Second' : 'First';
    if (code && level) {
      const key = liveCourseOfferingKey(code, level, semester);
      existingOfferingsByKey.set(key, { id: docSnap.id, data });
    }
    const isSeededDoc = data.source === 'curriculum_seed' || docSnap.id.startsWith('curr_');
    if (isSeededDoc && (data.academicYear || data.academicYearKey)) {
      legacySessionCourseIds.push(docSnap.id);
    }
  }

  let newLiveCourses = 0;
  let updatedLiveCourses = 0;
  let unchangedLiveCourses = 0;
  let coursesImportedWithoutUnits = 0;

  for (const item of curriculumCatalog.liveOfferings) {
    if (!item.unitsVerified) coursesImportedWithoutUnits++;
    const match = existingOfferingsByKey.get(item.offeringKey);
    if (!match) {
      newLiveCourses++;
    } else {
      const currentDepts: string[] = Array.isArray(match.data.departmentIds)
        ? match.data.departmentIds
        : match.data.departmentId
        ? [match.data.departmentId]
        : [];
      const missingDepts = item.departmentIds.some(deptId => !currentDepts.includes(deptId));
      const missingUnits = (!match.data.units || !match.data.unitsVerified) && item.unitsVerified && item.units !== null;
      const hasLegacySession =
        (match.data.source === 'curriculum_seed' || match.id.startsWith('curr_')) &&
        Boolean(match.data.academicYear || match.data.academicYearKey);
      if (missingDepts || missingUnits || hasLegacySession) {
        updatedLiveCourses++;
      } else {
        unchangedLiveCourses++;
      }
    }
  }

  const newDepartments = curriculumCatalog.departments.filter(d => !existingDeptsById.has(d.id)).length;
  const existingDepartments = curriculumCatalog.departments.length - newDepartments;
  const existingAssociationIds = new Set(associationSnap.docs.map(d => d.id));

  const categoryCounts = {
    units_unverified: curriculumCatalog.reviewRows.filter(r => r.category === 'units_unverified').length,
    duplicate_or_conflict: curriculumCatalog.reviewRows.filter(r => r.category === 'duplicate_or_conflict').length,
    unresolved_department: curriculumCatalog.reviewRows.filter(r => r.category === 'unresolved_department').length,
    unresolved_level_or_semester: curriculumCatalog.reviewRows.filter(r => r.category === 'unresolved_level_or_semester').length,
    missing_identity: curriculumCatalog.reviewRows.filter(r => r.category === 'missing_identity').length,
  };

  return {
    existingDeptsById,
    existingOfferingsByKey,
    legacySessionCourseIds,
    existingCatalogDocs: new Map(catalogSnap.docs.map(d => [d.id, d.data()])),
    existingAssociationDocs: new Map(associationSnap.docs.map(d => [d.id, d.data()])),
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
      newAssociations: curriculumCatalog.associations.filter(item => !existingAssociationIds.has(item.id)).length,
      preservedAssociations: curriculumCatalog.associations.filter(item => existingAssociationIds.has(item.id)).length,
      categoryCounts,
      departmentBreakdown: curriculumCatalog.departments.map(dept => ({
        id: dept.id,
        name: dept.name,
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
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const user = await requireAdmin(req);
    const action = req.body?.action || 'preview';

    // Handle inline admin resolution of a review item or course correction
    if (action === 'resolve_item') {
      const db = adminDb();
      const now = new Date();
      const code = normalizeCourseCode(req.body?.code || '');
      const title = String(req.body?.title || '').trim();
      const departmentId = String(req.body?.departmentId || '').trim();
      const level = String(req.body?.level || '100L').trim();
      const semester: 'First' | 'Second' =
        String(req.body?.semester || 'First').trim() === 'Second' ? 'Second' : 'First';
      const unitsNum = Number(req.body?.units);
      const hasValidUnits = Number.isFinite(unitsNum) && unitsNum > 0;

      if (!code || !title || !departmentId || !level) {
        return res.status(400).json({ error: 'Course code, title, department, and level are required.' });
      }

      const docId = liveCourseOfferingDocId(code, level, semester);
      const courseRef = db.doc(`courses/${docId}`);
      const existingSnap = await courseRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() || {} : {};
      const existingDepts: string[] = Array.isArray(existingData.departmentIds)
        ? existingData.departmentIds
        : existingData.departmentId
        ? [existingData.departmentId]
        : [];
      const mergedDepts = [...new Set([...existingDepts, departmentId])];

      await courseRef.set(
        {
          id: docId,
          code,
          normalizedCode: code.replace(/\s+/g, ''),
          title,
          normalizedTitle: title.toLowerCase(),
          departmentId: mergedDepts[0],
          departmentIds: mergedDepts,
          level,
          semester,
          ...(hasValidUnits ? { units: unitsNum, unitsVerified: true } : {}),
          source: 'admin_correction',
          correctedBy: user.uid,
          correctedAt: now,
          lastUpdated: now,
          ...(!existingSnap.exists ? { papers: 0, lecturer: '', driveFolderUrl: '', createdAt: now } : {}),
        },
        { merge: true }
      );

      const catId = `course_${normalize(code).toLowerCase()}_${normalize(title).toLowerCase()}`;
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

      await db.collection('admin_logs').add({
        type: 'curriculum.resolve_item',
        adminId: user.uid,
        createdAt: now,
        code,
        title,
        departmentId,
        level,
        semester,
        units: hasValidUnits ? unitsNum : null,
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

    // 1. Ensure all curriculum departments exist in the live `departments` collection
    for (const dept of curriculumCatalog.departments) {
      if (!state.existingDeptsById.has(dept.id)) {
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
        createdDepartments++;
      }
    }

    // 2. Seed or enrich live `courses` collection WITHOUT session fields (`academicYear` / `academicYearKey`),
    // and strip legacy course-level session fields from previously seeded curriculum courses.
    const handledCourseDocIds = new Set<string>();

    for (const item of curriculumCatalog.liveOfferings) {
      const existing = state.existingOfferingsByKey.get(item.offeringKey);
      if (!existing) {
        handledCourseDocIds.add(item.docId);
        ops.push({
          type: 'set',
          path: `courses/${item.docId}`,
          value: {
            id: item.docId,
            code: item.code,
            normalizedCode: item.normalizedCode,
            title: item.title,
            normalizedTitle: item.normalizedTitle,
            departmentId: item.departmentIds[0],
            departmentIds: item.departmentIds,
            level: item.level,
            semester: item.semester,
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
        const mergedDepts = [...new Set([...currentDepts, ...item.departmentIds])];
        const needsDeptMerge = mergedDepts.length > currentDepts.length;
        const needsUnits =
          !isAdminCorrected &&
          (!existing.data.units || !existing.data.unitsVerified) &&
          item.unitsVerified &&
          item.units !== null;
        const isSeededCourse = existing.data.source === 'curriculum_seed' || existing.id.startsWith('curr_');
        const hasLegacySession = isSeededCourse && Boolean(existing.data.academicYear || existing.data.academicYearKey);

        if (needsDeptMerge || needsUnits || hasLegacySession) {
          if (hasLegacySession) migratedLegacySessionCourses++;
          ops.push({
            type: 'merge',
            path: `courses/${existing.id}`,
            value: {
              departmentId: existing.data.departmentId || mergedDepts[0],
              departmentIds: mergedDepts,
              ...(item.options.length ? { options: item.options } : {}),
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

    // Also clean any other legacy seeded courses that had `academicYear` / `academicYearKey`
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
      ops.push({
        type: 'set',
        path: `curriculum_associations/${association.id}`,
        value: {
          ...association,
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

    return res.status(200).json({ result });
  } catch (error: any) {
    const status = Number(error?.status) || 500;
    console.error('Curriculum seed error:', error);
    return res.status(status).json({
      error:
        status >= 500
          ? 'Could not complete the curriculum seed. No unreviewed records were written.'
          : error.message,
    });
  }
}
