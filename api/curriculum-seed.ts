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
    sourceNames: ['fine and applied arts education', 'art education'],
  },
  {
    id: 'business_ed',
    name: 'Business Education',
    code: 'BUS ED',
    icon: 'Briefcase',
    sourceNames: ['business education'],
  },
  {
    id: 'computer_ed',
    name: 'Computer Education',
    code: 'CSC ED',
    icon: 'Cpu',
    sourceNames: ['computer education'],
  },
  {
    id: 'home_economics_ed',
    name: 'Home Economics Education',
    code: 'HEC ED',
    icon: 'Globe',
    sourceNames: [
      'home economics education',
      'home economics and hospitality management education',
    ],
  },
  {
    id: 'industrial_tech',
    name: 'Industrial Technical Education',
    code: 'IND TECH',
    icon: 'Wrench',
    sourceNames: ['industrial technical education', 'industrial tech education'],
  },
  {
    id: 'biology_ed',
    name: 'Biology Education',
    code: 'BIO ED',
    icon: 'Leaf',
    sourceNames: ['biology education'],
  },
  {
    id: 'chemistry',
    name: 'Chemistry Education',
    code: 'CHM ED',
    icon: 'FlaskConical',
    sourceNames: ['chemistry education', 'chemistry'],
  },
  {
    id: 'integrated_science_ed',
    name: 'Integrated Science Education',
    code: 'ISC ED',
    icon: 'Microscope',
    sourceNames: ['integrated science education'],
  },
  {
    id: 'mathematics',
    name: 'Mathematics Education',
    code: 'MTH ED',
    icon: 'Calculator',
    sourceNames: ['mathematics education', 'mathematics'],
  },
  {
    id: 'physics_ed',
    name: 'Physics Education',
    code: 'PHY ED',
    icon: 'Atom',
    sourceNames: ['physics education'],
  },
];

function resolveDepartmentSpec(rawDepartmentName: string): CanonicalDepartmentSpec {
  const lower = rawDepartmentName.trim().toLowerCase();
  const matched = CANONICAL_DEPARTMENTS.find(dept => dept.sourceNames.includes(lower));
  if (matched) return matched;
  const fallbackId = lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return {
    id: fallbackId || 'general_ed',
    name: rawDepartmentName.trim(),
    code: rawDepartmentName.trim().slice(0, 6).toUpperCase(),
    icon: 'BookOpen',
    sourceNames: [lower],
  };
}

function loadRawCurriculumSource(): { source: string; courses: SourceRow[] } {
  const cwdCandidate = path.resolve(process.cwd(), 'YABATECH UNN courses.json');
  if (existsSync(cwdCandidate)) {
    return JSON.parse(readFileSync(cwdCandidate, 'utf8'));
  }
  return JSON.parse(readFileSync(new URL('../YABATECH UNN courses.json', import.meta.url), 'utf8'));
}

const rawSource = loadRawCurriculumSource();
const unsafeFlag = /(review|unreadable|doubtful|assumed|inferred|partly_cut|not_printed)/i;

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

function isCleanSeedableRow(row: SourceRow) {
  return Boolean(
    !row.is_duplicate &&
      row.code?.trim() &&
      row.title?.trim() &&
      row.department?.trim() &&
      row.units &&
      Number(row.units) > 0 &&
      row.level &&
      (row.semester === 1 || row.semester === 2) &&
      !(row.flags || []).some(flag => unsafeFlag.test(flag))
  );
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
  units: number;
  departmentIds: string[];
  departmentNames: string[];
};

function buildVerifiedCatalog() {
  const courses = new Map<string, { id: string; code: string; title: string; verifiedUnits: number }>();
  const associations = new Map<string, Record<string, unknown>>();
  const liveOfferings = new Map<string, LiveCourseSeedItem>();
  const departmentsNeeded = new Map<string, CanonicalDepartmentSpec>();
  const reviewRows: Array<{ courseId: string; department: string; page: number | string | null; reasons: string[] }> = [];

  for (const row of rawSource.courses || []) {
    const id = courseId(row);
    if (!isCleanSeedableRow(row)) {
      const reasons = [...(row.flags || [])];
      if (row.is_duplicate) reasons.push('duplicate_row');
      if (!row.units) reasons.push('missing_units');
      if (!row.code?.trim() || !row.title?.trim()) reasons.push('missing_code_or_title');
      reviewRows.push({
        courseId: row.code?.trim() || id,
        department: row.department || '',
        page: row.page ?? null,
        reasons: reasons.length ? reasons : ['needs_verification'],
      });
      continue;
    }

    const cleanCode = normalizeCourseCode(row.code!);
    const cleanTitle = row.title!.trim();
    const levelLabel = `${row.level}L`;
    const semesterLabel: 'First' | 'Second' = row.semester === 2 ? 'Second' : 'First';
    const deptSpec = resolveDepartmentSpec(row.department!);
    departmentsNeeded.set(deptSpec.id, deptSpec);

    courses.set(id, {
      id,
      code: cleanCode,
      title: cleanTitle,
      verifiedUnits: Number(row.units),
    });

    const assocId = associationId(row, id);
    associations.set(assocId, {
      courseId: id,
      departmentId: deptSpec.id,
      departmentName: row.department!.trim(),
      programme: row.programme_years ? `${row.programme_years}-year` : null,
      level: row.level ?? null,
      semester: semesterLabel,
      option: row.option?.trim() || null,
      units: Number(row.units),
      scope: row.option ? 'option-specific' : 'general',
      sourcePage: row.page ?? null,
    });

    const offeringKey = liveCourseOfferingKey(cleanCode, levelLabel, semesterLabel);
    const existingOffering = liveOfferings.get(offeringKey);
    if (existingOffering) {
      if (!existingOffering.departmentIds.includes(deptSpec.id)) {
        existingOffering.departmentIds.push(deptSpec.id);
      }
      if (!existingOffering.departmentNames.includes(deptSpec.name)) {
        existingOffering.departmentNames.push(deptSpec.name);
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
        units: Number(row.units),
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
  };
}

const curriculumCatalog = buildVerifiedCatalog();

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
    db.collection('course_catalog').select().get(),
    db.collection('curriculum_associations').select().get(),
  ]);

  const existingDeptsById = new Set(liveDeptsSnap.docs.map(d => d.id));
  const existingOfferingsByKey = new Map<string, { id: string; data: Record<string, any> }>();

  for (const docSnap of liveCoursesSnap.docs) {
    const data = docSnap.data();
    const code = normalizeCourseCode(data.code || '');
    const level = String(data.level || '').trim();
    const semester = String(data.semester || 'First').trim() === 'Second' ? 'Second' : 'First';
    if (code && level) {
      const key = liveCourseOfferingKey(code, level, semester);
      existingOfferingsByKey.set(key, { id: docSnap.id, data });
    }
  }

  let newLiveCourses = 0;
  let updatedLiveCourses = 0;
  let unchangedLiveCourses = 0;

  for (const item of curriculumCatalog.liveOfferings) {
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
      const missingUnits = !match.data.units && item.units > 0;
      if (missingDepts || missingUnits) {
        updatedLiveCourses++;
      } else {
        unchangedLiveCourses++;
      }
    }
  }

  const newDepartments = curriculumCatalog.departments.filter(d => !existingDeptsById.has(d.id)).length;
  const existingDepartments = curriculumCatalog.departments.length - newDepartments;

  return {
    existingDeptsById,
    existingOfferingsByKey,
    existingCatalogIds: new Set(catalogSnap.docs.map(d => d.id)),
    existingAssociationIds: new Set(associationSnap.docs.map(d => d.id)),
    summary: {
      source: rawSource.source,
      sourceRows: rawSource.courses.length,
      verifiedCourses: curriculumCatalog.liveOfferings.length,
      verifiedAssociations: curriculumCatalog.associations.length,
      reviewRows: curriculumCatalog.reviewRows.length,
      newCourses: newLiveCourses + updatedLiveCourses,
      newCoursesToCreate: newLiveCourses,
      coursesToEnrich: updatedLiveCourses,
      reusedCourses: unchangedLiveCourses,
      newDepartments,
      existingDepartments,
      newAssociations: curriculumCatalog.associations.filter(
        item => !new Set(associationSnap.docs.map(d => d.id)).has(item.id)
      ).length,
      preservedAssociations: curriculumCatalog.associations.filter(item =>
        new Set(associationSnap.docs.map(d => d.id)).has(item.id)
      ).length,
      departmentBreakdown: curriculumCatalog.departments.map(dept => ({
        id: dept.id,
        name: dept.name,
        courseCount: curriculumCatalog.liveOfferings.filter(item => item.departmentIds.includes(dept.id)).length,
      })),
      reviewSample: curriculumCatalog.reviewRows.slice(0, 12).map(item => ({
        code: item.courseId,
        department: item.department,
        page: item.page,
        reasons: item.reasons,
      })),
    },
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const user = await requireAdmin(req);
    const state = await analyzeDatabaseState();

    if (req.body?.action !== 'seed') {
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

    // 2. Seed or enrich live `courses` collection (used by Admin Dashboard, Courses Management, and Student Explore)
    for (const item of curriculumCatalog.liveOfferings) {
      const existing = state.existingOfferingsByKey.get(item.offeringKey);
      if (!existing) {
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
            papers: 0,
            lecturer: '',
            driveFolderUrl: '',
            academicYear: '2024/2025',
            academicYearKey: '2024-2025',
            source: 'curriculum_seed',
            createdAt: now,
            lastUpdated: now,
            createdByOperation: operationId,
          },
        });
        createdLiveCourses++;
      } else {
        const currentDepts: string[] = Array.isArray(existing.data.departmentIds)
          ? existing.data.departmentIds
          : existing.data.departmentId
          ? [existing.data.departmentId]
          : [];
        const mergedDepts = [...new Set([...currentDepts, ...item.departmentIds])];
        const needsDeptMerge = mergedDepts.length > currentDepts.length;
        const needsUnits = !existing.data.units && item.units > 0;

        if (needsDeptMerge || needsUnits) {
          ops.push({
            type: 'merge',
            path: `courses/${existing.id}`,
            value: {
              departmentId: existing.data.departmentId || mergedDepts[0],
              departmentIds: mergedDepts,
              ...(needsUnits ? { units: item.units } : {}),
              lastUpdated: now,
            },
          });
          enrichedLiveCourses++;
        } else {
          preservedLiveCourses++;
        }
      }
    }

    // 3. Also keep `course_catalog` and `curriculum_associations` in sync
    for (const course of curriculumCatalog.courses) {
      if (state.existingCatalogIds.has(course.id)) continue;
      ops.push({
        type: 'set',
        path: `course_catalog/${course.id}`,
        value: {
          code: course.code,
          title: course.title,
          verifiedUnits: course.verifiedUnits,
          verificationStatus: 'verified',
          source: rawSource.source,
          createdAt: now,
          createdByOperation: operationId,
        },
      });
      createdCatalogCourses++;
    }

    for (const association of curriculumCatalog.associations) {
      if (state.existingAssociationIds.has(association.id)) continue;
      ops.push({
        type: 'set',
        path: `curriculum_associations/${association.id}`,
        value: {
          ...association,
          verificationStatus: 'verified',
          source: rawSource.source,
          createdAt: now,
          createdByOperation: operationId,
        },
      });
      createdAssociations++;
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
      createdDepartments,
      createdCatalogCourses,
      createdAssociations,
      preservedAssociations: curriculumCatalog.associations.length - createdAssociations,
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
