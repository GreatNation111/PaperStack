import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function loadEnvLocal() {
  const path = resolve(process.cwd(), '.env.local');
  const text = readFileSync(path, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, '\n');
  }
}

loadEnvLocal();

const projectId = process.env.FB_SA_PROJECT_ID;
const clientEmail = process.env.FB_SA_CLIENT_EMAIL;
const privateKey = process.env.FB_SA_PRIVATE_KEY;

if (!projectId || !clientEmail || !privateKey) {
  console.error(JSON.stringify({ error: 'Firebase Admin credentials are not configured.' }));
  process.exit(1);
}

if (!getApps().length) {
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });
}

const db = getFirestore();

function isPublished(data) {
  return !data || data.status !== 'draft';
}

function hasPdf(data) {
  const url = String(data?.pdfUrl || data?.url || '').trim();
  return url.startsWith('http');
}

function hasRichText(data) {
  return String(data?.richTextContent || '').trim().length > 40;
}

async function main() {
  const [departmentsSnap, coursesSnap, papersSnap, repeatedSnap, catalogSnap] = await Promise.all([
    db.collection('departments').get(),
    db.collection('courses').get(),
    db.collection('papers').get(),
    db.collection('repeated_questions').get(),
    db.collection('course_catalog').get().catch(() => ({ docs: [], size: 0 })),
  ]);

  const departments = departmentsSnap.docs.map((docSnap) => ({
    id: docSnap.id,
    name: docSnap.data()?.name || docSnap.id,
  }));

  const courses = coursesSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const departmentIds = Array.isArray(data.departmentIds) && data.departmentIds.length
      ? data.departmentIds
      : data.departmentId
        ? [data.departmentId]
        : [];
    return {
      id: docSnap.id,
      code: data.code || '',
      title: data.title || '',
      departmentIds,
      level: data.level || '',
      option: data.option || '',
    };
  });

  const papers = papersSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    return {
      id: docSnap.id,
      courseId: data.courseId || null,
      code: data.code || data.courseCode || '',
      departmentId: data.departmentId || null,
      status: data.status || 'published',
      published: isPublished(data),
      pdf: hasPdf(data),
      richText: hasRichText(data),
      type: data.type || '',
      year: data.academicYear || data.year || '',
      semester: data.semester || '',
      pdfUrl: String(data.pdfUrl || data.url || '').trim(),
    };
  });

  const published = papers.filter((paper) => paper.published);
  const eligiblePdfs = published.filter((paper) => paper.pdf);
  const eligibleTextOnly = published.filter((paper) => !paper.pdf && paper.richText);
  const drafts = papers.filter((paper) => !paper.published);
  const missingSource = published.filter((paper) => !paper.pdf && !paper.richText);

  const courseIdsWithPdf = new Set(eligiblePdfs.map((paper) => paper.courseId).filter(Boolean));
  const departmentIdsWithPdf = new Set(
    eligiblePdfs.map((paper) => paper.departmentId).filter(Boolean)
  );

  const byDepartment = {};
  for (const paper of eligiblePdfs) {
    const key = paper.departmentId || 'unknown';
    byDepartment[key] = (byDepartment[key] || 0) + 1;
  }

  const byCourse = {};
  for (const paper of eligiblePdfs) {
    const key = paper.courseId || paper.code || 'unknown';
    byCourse[key] = (byCourse[key] || 0) + 1;
  }

  const topCourses = Object.entries(byCourse)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id, count]) => {
      const course = courses.find((item) => item.id === id);
      return {
        courseId: id,
        code: course?.code || '',
        title: course?.title || '',
        pdfCount: count,
      };
    });

  const duplicateUrls = {};
  for (const paper of eligiblePdfs) {
    if (!paper.pdfUrl) continue;
    duplicateUrls[paper.pdfUrl] = (duplicateUrls[paper.pdfUrl] || 0) + 1;
  }
  const duplicatePdfCount = Object.values(duplicateUrls).filter((count) => count > 1).length;

  const legacyRepeated = repeatedSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const items = Array.isArray(data.items) ? data.items : [];
    return {
      departmentId: docSnap.id,
      itemCount: items.length,
      courseCodes: items.map((item) => item?.courseCode).filter(Boolean),
    };
  });

  const report = {
    generatedAt: new Date().toISOString(),
    departments: departments.length,
    courses: courses.length,
    catalogCourses: catalogSnap.size || 0,
    papersTotal: papers.length,
    papersPublished: published.length,
    papersDraft: drafts.length,
    eligiblePdfs: eligiblePdfs.length,
    eligibleRichTextOnly: eligibleTextOnly.length,
    publishedMissingSource: missingSource.length,
    coursesRepresentedInPdfs: courseIdsWithPdf.size,
    departmentsRepresentedInPdfs: departmentIdsWithPdf.size,
    duplicatePdfUrls: duplicatePdfCount,
    legacyRepeatedDepartments: legacyRepeated.length,
    legacyRepeatedItems: legacyRepeated.reduce((sum, item) => sum + item.itemCount, 0),
    pdfsByDepartment: Object.fromEntries(
      Object.entries(byDepartment).map(([id, count]) => {
        const dept = departments.find((item) => item.id === id);
        return [dept?.name || id, count];
      })
    ),
    topCoursesByPdfCount: topCourses,
    aiCredentials: {
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
      GOOGLE_API_KEY: Boolean(process.env.GOOGLE_API_KEY),
      XAI_API_KEY: Boolean(process.env.XAI_API_KEY),
      OPENAI_API_KEY: Boolean(process.env.OPENAI_API_KEY),
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ error: error?.message || String(error) }));
  process.exit(1);
});
