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

function loadRawCurriculumSource(): { source: string; courses: SourceRow[] } {
  const cwdCandidate = path.resolve(process.cwd(), 'YABATECH UNN courses.json');
  if (existsSync(cwdCandidate)) {
    return JSON.parse(readFileSync(cwdCandidate, 'utf8'));
  }
  return JSON.parse(readFileSync(new URL('../YABATECH UNN courses.json', import.meta.url), 'utf8'));
}

const rawSource = loadRawCurriculumSource();
const unsafeFlag = /(review|unreadable|doubtful|assumed|inferred|partly_cut|not_printed)/i;
const imageVerifiedFlag = /verified_against_scan_image/i;

function normalize(value: unknown) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function courseId(row: SourceRow) {
  return `course_${normalize(row.code).toLowerCase()}_${normalize(row.title).toLowerCase()}`;
}

function associationId(row: SourceRow, id: string) {
  return ['assoc', id, normalize(row.department), normalize(row.programme_years ? `${row.programme_years}-year` : 'general'), normalize(row.level), normalize(row.semester), normalize(row.option || 'general')].join('_').toLowerCase();
}

function isVerified(row: SourceRow) {
  return Boolean(
    !row.is_duplicate && row.code?.trim() && row.title?.trim() && row.department?.trim() && row.units &&
    !(row.flags || []).some(flag => unsafeFlag.test(flag)) &&
    (row.flags || []).some(flag => imageVerifiedFlag.test(flag))
  );
}

function buildVerifiedCatalog() {
  const courses = new Map<string, { id: string; code: string; title: string; verifiedUnits: number }>();
  const associations = new Map<string, Record<string, unknown>>();
  const reviewRows: Array<{ courseId: string; department: string; page: number | string | null; reasons: string[] }> = [];

  for (const row of rawSource.courses || []) {
    const id = courseId(row);
    if (!isVerified(row)) {
      reviewRows.push({ courseId: id, department: row.department || '', page: row.page ?? null, reasons: row.flags || [] });
      continue;
    }
    courses.set(id, { id, code: row.code!.trim().toUpperCase(), title: row.title!.trim(), verifiedUnits: Number(row.units) });
    const assocId = associationId(row, id);
    associations.set(assocId, {
      courseId: id,
      departmentName: row.department!.trim(),
      programme: row.programme_years ? `${row.programme_years}-year` : null,
      level: row.level ?? null,
      semester: row.semester === 1 ? 'First' : row.semester === 2 ? 'Second' : null,
      option: row.option?.trim() || null,
      units: row.units,
      scope: row.option ? 'option-specific' : 'general',
      sourcePage: row.page ?? null,
    });
  }
  return { courses: [...courses.values()], associations: [...associations.entries()].map(([id, value]) => ({ id, ...value })), reviewRows };
}

const curriculumCatalog = buildVerifiedCatalog();

async function requireAdmin(req: any) {
  const header = String(req.headers?.authorization || '');
  if (!header.startsWith('Bearer ')) throw Object.assign(new Error('Sign in as an administrator to manage the curriculum catalogue.'), { status: 401 });
  const user = await verifyActiveIdToken(header.slice(7));
  const adminSnap = await adminDb().doc(`admins/${user.uid}`).get();
  if (!adminSnap.exists) throw Object.assign(new Error('You are not authorized to seed the curriculum catalogue.'), { status: 403 });
  return user;
}

async function createPreview() {
  const db = adminDb();
  const [courseSnap, associationSnap] = await Promise.all([
    db.collection('course_catalog').get(),
    db.collection('curriculum_associations').get(),
  ]);
  const existingCourseIds = new Set(courseSnap.docs.map(item => item.id));
  const existingAssociationIds = new Set(associationSnap.docs.map(item => item.id));
  const verifiedCourses = curriculumCatalog.courses;
  const verifiedAssociations = curriculumCatalog.associations;

  return {
    source: rawSource.source,
    sourceRows: rawSource.courses.length,
    verifiedCourses: verifiedCourses.length,
    verifiedAssociations: verifiedAssociations.length,
    reviewRows: curriculumCatalog.reviewRows.length,
    newCourses: verifiedCourses.filter(item => !existingCourseIds.has(item.id)).length,
    reusedCourses: verifiedCourses.filter(item => existingCourseIds.has(item.id)).length,
    newAssociations: verifiedAssociations.filter(item => !existingAssociationIds.has(item.id)).length,
    preservedAssociations: verifiedAssociations.filter(item => existingAssociationIds.has(item.id)).length,
    reviewSample: curriculumCatalog.reviewRows.slice(0, 12).map(item => ({
      code: item.courseId,
      department: item.department,
      page: item.page,
      reasons: item.reasons,
    })),
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const user = await requireAdmin(req);
    const preview = await createPreview();
    if (req.body?.action !== 'seed') return res.status(200).json({ preview });

    const db = adminDb();
    const operationId = `curriculum_${Date.now()}_${user.uid.slice(0, 8)}`;
    const courseRefs = new Set((await db.collection('course_catalog').get()).docs.map(item => item.id));
    const associationRefs = new Set((await db.collection('curriculum_associations').get()).docs.map(item => item.id));
    const writes: Array<{ path: string; value: Record<string, unknown> }> = [];
    let createdCourses = 0;
    let reusedCourses = 0;
    let createdAssociations = 0;
    let preservedAssociations = 0;

    for (const course of curriculumCatalog.courses) {
      if (courseRefs.has(course.id)) {
        reusedCourses++;
        continue;
      }
      writes.push({
        path: `course_catalog/${course.id}`,
        value: {
          code: course.code,
          title: course.title,
          verifiedUnits: course.verifiedUnits,
          verificationStatus: 'verified',
          source: rawSource.source,
          createdAt: new Date(),
          createdByOperation: operationId,
        },
      });
      createdCourses++;
    }

    for (const association of curriculumCatalog.associations) {
      if (associationRefs.has(association.id)) {
        preservedAssociations++;
        continue;
      }
      writes.push({
        path: `curriculum_associations/${association.id}`,
        value: {
          courseId: association.courseId,
          departmentName: association.departmentName,
          programme: association.programme,
          level: association.level,
          semester: association.semester,
          option: association.option,
          units: association.units,
          scope: association.scope,
          verificationStatus: 'verified',
          sourcePage: association.sourcePage,
          source: rawSource.source,
          createdAt: new Date(),
          createdByOperation: operationId,
        },
      });
      createdAssociations++;
    }

    for (let index = 0; index < writes.length; index += 400) {
      const batch = db.batch();
      writes.slice(index, index + 400).forEach(write => batch.create(db.doc(write.path), write.value));
      await batch.commit();
    }

    const result = {
      operationId,
      createdCourses,
      reusedCourses,
      createdAssociations,
      preservedAssociations,
      reviewRows: curriculumCatalog.reviewRows.length,
      failedWrites: 0,
    };
    await db.collection('admin_logs').add({
      type: 'curriculum.seed',
      adminId: user.uid,
      createdAt: new Date(),
      operationId,
      result,
      source: rawSource.source,
    });
    return res.status(200).json({ result });
  } catch (error: any) {
    const status = Number(error?.status) || 500;
    console.error('Curriculum seed error:', error);
    return res.status(status).json({ error: status >= 500 ? 'Could not complete the curriculum seed. No unreviewed records were written.' : error.message });
  }
}
