import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { courseKeyFromStoragePath, type CatalogCourse, type CatalogDepartment, type CatalogPaper, type SeedCatalog } from './repeatedQuestionCatalog.js';
import { storagePathFromPdfUrl } from './repeatedQuestionExtract.js';
import { adminCredentialsConfigured, prepareFirebaseAdminEnv, storageBucketName } from './repeatedQuestionAdminEnv.js';
import type { ExistingSeedGroup, SeedGroup, SeedWritePlan } from './repeatedQuestionExtract.js';
import { commitSeedPlans, type SeedWriteResult } from './repeatedQuestionSeed.js';

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === 'object' ? value as Record<string, any> : {};
}

export function readPublicFirebaseWebConfig() {
  const fromEnv = {
    apiKey: process.env.VITE_FIREBASE_API_KEY?.trim() || '',
    projectId: process.env.VITE_FIREBASE_PROJECT_ID?.trim() || process.env.FB_SA_PROJECT_ID?.trim() || '',
    storageBucket: storageBucketName(),
  };
  if (fromEnv.apiKey && fromEnv.projectId && fromEnv.storageBucket) return fromEnv;
  try {
    const source = readFileSync(resolve(process.cwd(), 'public/firebase-messaging-sw.js'), 'utf8');
    const pick = (name: string) => source.match(new RegExp(`${name}:\\s*"([^"]+)"`))?.[1] || '';
    return {
      apiKey: fromEnv.apiKey || pick('apiKey'),
      projectId: fromEnv.projectId || pick('projectId'),
      storageBucket: fromEnv.storageBucket || pick('storageBucket'),
    };
  } catch {
    return fromEnv;
  }
}

function decodeFirestoreValue(value: any): any {
  if (!value || typeof value !== 'object') return value;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value.mapValue.fields || {})) out[key] = decodeFirestoreValue(child);
    return out;
  }
  return null;
}

async function listPublicCollection(projectId: string, apiKey: string, name: string): Promise<Array<{ id: string; data: Record<string, any> }>> {
  const docs: Array<{ id: string; data: Record<string, any> }> = [];
  let pageToken = '';
  do {
    const url = new URL(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${name}`);
    url.searchParams.set('pageSize', '300');
    url.searchParams.set('key', apiKey);
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error?.message || `Could not list ${name} (${response.status}).`);
    for (const document of payload.documents || []) {
      const id = String(document.name || '').split('/').pop() || '';
      const data: Record<string, any> = {};
      for (const [key, value] of Object.entries(document.fields || {})) data[key] = decodeFirestoreValue(value);
      docs.push({ id, data });
    }
    pageToken = payload.nextPageToken || '';
  } while (pageToken);
  return docs;
}

async function listPublicStoragePdfs(bucket: string): Promise<string[]> {
  const paths: string[] = [];
  let pageToken = '';
  do {
    const url = new URL(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o`);
    url.searchParams.set('prefix', 'papers/');
    url.searchParams.set('maxResults', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error?.message || `Could not list Storage (${response.status}).`);
    for (const item of payload.items || []) {
      const name = String(item.name || '');
      if (name.toLowerCase().endsWith('.pdf')) paths.push(name);
    }
    pageToken = payload.nextPageToken || '';
  } while (pageToken);
  return paths;
}

function mapCourse(id: string, data: Record<string, any>): CatalogCourse {
  return {
    id,
    code: String(data.code || ''),
    title: String(data.title || ''),
    departmentId: String(data.departmentId || ''),
    departmentIds: Array.isArray(data.departmentIds) ? data.departmentIds.map(String) : [],
    level: String(data.level || ''),
    semester: String(data.semester || ''),
    option: data.option ?? null,
  };
}

function mapDepartment(id: string, data: Record<string, any>): CatalogDepartment {
  return { id, name: String(data.name || id), code: String(data.code || '') };
}

function mapPaper(id: string, data: Record<string, any>): CatalogPaper {
  const pdfUrl = String(data.pdfUrl || data.url || '');
  return {
    id,
    title: String(data.title || ''),
    code: String(data.code || data.courseCode || ''),
    courseId: String(data.courseId || ''),
    departmentId: String(data.departmentId || ''),
    departmentIds: Array.isArray(data.departmentIds) ? data.departmentIds.map(String) : [],
    academicYear: String(data.academicYear || data.year || ''),
    academicYearKey: String(data.academicYearKey || ''),
    semester: String(data.semester || ''),
    type: String(data.type || ''),
    pdfUrl,
    storagePath: storagePathFromPdfUrl(pdfUrl),
    status: String(data.status || ''),
    pageCount: typeof data.pageCount === 'number' ? data.pageCount : null,
    richTextContent: String(data.richTextContent || ''),
  };
}

function syntheticPaper(storagePath: string, bucket: string): CatalogPaper {
  const courseKey = courseKeyFromStoragePath(storagePath);
  const encoded = encodeURIComponent(storagePath);
  return {
    id: `storage_${createHash('sha256').update(storagePath).digest('hex').slice(0, 16)}`,
    title: storagePath.split('/').pop() || storagePath,
    code: '',
    courseId: courseKey,
    storagePath,
    pdfUrl: `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encoded}?alt=media`,
    status: 'published',
  };
}

function mergeStoragePdfs(catalog: SeedCatalog, paths: string[], bucket: string): SeedCatalog {
  const known = new Set(catalog.papers.map((paper) => paper.storagePath).filter(Boolean));
  const extras = paths
    .filter((path) => !known.has(path))
    .map((path) => syntheticPaper(path, bucket));
  return { ...catalog, papers: [...catalog.papers, ...extras] };
}

export async function loadCatalogWithAdmin(): Promise<SeedCatalog> {
  prepareFirebaseAdminEnv();
  if (!adminCredentialsConfigured()) throw new Error('Firebase Admin credentials are not configured.');
  const { adminDb } = await import('./firebaseAdmin.js');
  const db = adminDb();
  const [papersSnap, coursesSnap, departmentsSnap] = await Promise.all([
    db.collection('papers').get(),
    db.collection('courses').get(),
    db.collection('departments').get(),
  ]);
  const catalog: SeedCatalog = {
    papers: papersSnap.docs.map((docSnap) => mapPaper(docSnap.id, asRecord(docSnap.data()))),
    courses: coursesSnap.docs.map((docSnap) => mapCourse(docSnap.id, asRecord(docSnap.data()))),
    departments: departmentsSnap.docs.map((docSnap) => mapDepartment(docSnap.id, asRecord(docSnap.data()))),
  };
  const bucketName = storageBucketName();
  if (!bucketName) return catalog;
  const { getStorage } = await import('firebase-admin/storage');
  const [files] = await getStorage().bucket(bucketName).getFiles({ prefix: 'papers/' });
  const paths = files.map((file) => file.name).filter((name) => name.toLowerCase().endsWith('.pdf'));
  return mergeStoragePdfs(catalog, paths, bucketName);
}

export async function loadCatalogFromPublicRead(): Promise<SeedCatalog> {
  const config = readPublicFirebaseWebConfig();
  if (!config.apiKey || !config.projectId || !config.storageBucket) {
    throw new Error('Public read needs VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_STORAGE_BUCKET (or the values in public/firebase-messaging-sw.js).');
  }
  const [papers, courses, departments, paths] = await Promise.all([
    listPublicCollection(config.projectId, config.apiKey, 'papers'),
    listPublicCollection(config.projectId, config.apiKey, 'courses'),
    listPublicCollection(config.projectId, config.apiKey, 'departments'),
    listPublicStoragePdfs(config.storageBucket),
  ]);
  return mergeStoragePdfs({
    papers: papers.map((docSnap) => mapPaper(docSnap.id, docSnap.data)),
    courses: courses.map((docSnap) => mapCourse(docSnap.id, docSnap.data)),
    departments: departments.map((docSnap) => mapDepartment(docSnap.id, docSnap.data)),
  }, paths, config.storageBucket);
}

export async function downloadPaperPdf(paper: CatalogPaper): Promise<Buffer | null> {
  const path = paper.storagePath || storagePathFromPdfUrl(paper.pdfUrl);
  if (adminCredentialsConfigured() && path) {
    const bucketName = storageBucketName();
    if (bucketName) {
      const { getStorage } = await import('firebase-admin/storage');
      const [bytes] = await getStorage().bucket(bucketName).file(path).download();
      return bytes;
    }
  }
  if (paper.pdfUrl && paper.pdfUrl.startsWith('http')) {
    const response = await fetch(paper.pdfUrl);
    if (!response.ok) throw new Error(`Could not download PDF (${response.status}).`);
    return Buffer.from(await response.arrayBuffer());
  }
  return null;
}

export async function loadExistingSeedGroups(): Promise<ExistingSeedGroup[]> {
  prepareFirebaseAdminEnv();
  const { adminDb } = await import('./firebaseAdmin.js');
  const snapshot = await adminDb().collection('repeated_question_groups').where('source', '==', 'seed').get();
  return snapshot.docs.map((docSnap) => {
    const data = asRecord(docSnap.data());
    return {
      id: docSnap.id,
      courseId: data.courseId || '',
      status: data.status || 'pending',
      source: data.source || 'seed',
      canonicalText: data.canonicalText || '',
      seedCanonicalText: data.seedCanonicalText || '',
    };
  });
}

export async function writeSeedGroups(plans: SeedWritePlan[]): Promise<SeedWriteResult> {
  prepareFirebaseAdminEnv();
  if (!adminCredentialsConfigured()) {
    throw new Error('Writing to Firestore needs FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, and FB_SA_PRIVATE_KEY, or FIREBASE_SERVICE_ACCOUNT_JSON.');
  }
  const { adminDb } = await import('./firebaseAdmin.js');
  const { FieldValue } = await import('firebase-admin/firestore');
  const db = adminDb();
  return commitSeedPlans(plans, {
    async save(group: SeedGroup) {
      const ref = db.collection('repeated_question_groups').doc(group.id);
      const existing = await ref.get();
      const previous = asRecord(existing.data());
      if (existing.exists && previous.source && previous.source !== 'seed') {
        return { skipped: `left unchanged because its source is ${previous.source}` };
      }
      if (existing.exists && ['published', 'approved', 'rejected'].includes(String(previous.status || ''))) {
        return { skipped: `left unchanged because its status is ${previous.status}` };
      }
      await ref.set({
        ...group,
        status: 'pending',
        source: 'seed',
        publishedAt: null,
        createdAt: previous.createdAt || FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    },
  });
}
