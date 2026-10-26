import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { curriculumCatalog } from '../src/data/curriculum.ts';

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
  const verifiedCourses = curriculumCatalog.courses.filter(item => item.verificationStatus === 'verified');
  const verifiedAssociations = curriculumCatalog.associations.filter(item => item.verificationStatus === 'verified');

  return {
    source: curriculumCatalog.source,
    sourceRows: curriculumCatalog.sourceRows,
    verifiedCourses: verifiedCourses.length,
    verifiedAssociations: verifiedAssociations.length,
    reviewRows: curriculumCatalog.reviewRows.length,
    newCourses: verifiedCourses.filter(item => !existingCourseIds.has(item.id)).length,
    reusedCourses: verifiedCourses.filter(item => existingCourseIds.has(item.id)).length,
    newAssociations: verifiedAssociations.filter(item => !existingAssociationIds.has(item.id)).length,
    preservedAssociations: verifiedAssociations.filter(item => existingAssociationIds.has(item.id)).length,
    reviewSample: curriculumCatalog.reviewRows.slice(0, 12).map(item => ({
      code: curriculumCatalog.courses.find(course => course.id === item.courseId)?.code || item.courseId,
      department: item.departmentName,
      page: item.sourcePage,
      reasons: item.reviewReasons,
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

    for (const course of curriculumCatalog.courses.filter(item => item.verificationStatus === 'verified')) {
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
          source: curriculumCatalog.source,
          createdAt: new Date(),
          createdByOperation: operationId,
        },
      });
      createdCourses++;
    }

    for (const association of curriculumCatalog.associations.filter(item => item.verificationStatus === 'verified')) {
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
          source: curriculumCatalog.source,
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
      source: curriculumCatalog.source,
    });
    return res.status(200).json({ result });
  } catch (error: any) {
    const status = Number(error?.status) || 500;
    console.error('Curriculum seed error:', error);
    return res.status(status).json({ error: status >= 500 ? 'Could not complete the curriculum seed. No unreviewed records were written.' : error.message });
  }
}
