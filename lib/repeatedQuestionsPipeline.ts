import { createHash, randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';
import {
  classifyRepeatCandidates,
  extractQuestionsFromPdf,
  extractQuestionsFromRichText,
  getRepeatedQuestionsAiConfig,
} from './repeatedQuestionsAi.js';

export type RepeatedJobScope = {
  all?: boolean;
  departmentId?: string;
  courseId?: string;
  level?: string;
};

const EMPTY_PROGRESS = {
  papersTotal: 0,
  papersProcessed: 0,
  papersFailed: 0,
  papersUnreadable: 0,
  questionsExtracted: 0,
  exactGroups: 0,
  nearGroups: 0,
  relatedSkipped: 0,
};

function normalizeText(value: string) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function textFingerprint(value: string) {
  return createHash('sha256').update(normalizeText(value)).digest('hex').slice(0, 24);
}

function unique(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
}

function isPublished(data: Record<string, any>) {
  return data?.status !== 'draft';
}

function paperFingerprint(data: Record<string, any>) {
  const source = String(data.pdfUrl || data.url || data.richTextContent || '').trim();
  return createHash('sha256').update(source).digest('hex').slice(0, 32);
}

function departmentIdsOf(data: Record<string, any>) {
  if (Array.isArray(data.departmentIds) && data.departmentIds.length) return data.departmentIds;
  return data.departmentId ? [data.departmentId] : [];
}

async function loadEligiblePapers(scope: RepeatedJobScope) {
  const db = adminDb();
  let papersSnap;
  if (scope.courseId) {
    papersSnap = await db.collection('papers').where('courseId', '==', scope.courseId).get();
  } else if (scope.departmentId) {
    papersSnap = await db.collection('papers').where('departmentId', '==', scope.departmentId).get();
  } else {
    papersSnap = await db.collection('papers').get();
  }

  const coursesSnap = scope.level ? await db.collection('courses').get() : null;
  const courseLevelById = new Map<string, string>();
  coursesSnap?.docs.forEach((docSnap) => {
    courseLevelById.set(docSnap.id, String(docSnap.data()?.level || ''));
  });

  const seenUrls = new Set<string>();
  const papers: Array<{ id: string; data: Record<string, any> }> = [];
  for (const docSnap of papersSnap.docs) {
    const data = docSnap.data() || {};
    if (!isPublished(data)) continue;
    const hasPdf = String(data.pdfUrl || data.url || '').startsWith('http');
    const hasText = String(data.richTextContent || '').trim().length > 40;
    if (!hasPdf && !hasText) continue;
    if (scope.departmentId) {
      const ids = departmentIdsOf(data);
      if (!ids.includes(scope.departmentId) && data.departmentId !== scope.departmentId) continue;
    }
    if (scope.level) {
      const level = courseLevelById.get(data.courseId) || '';
      if (level && level !== scope.level) continue;
    }
    const url = String(data.pdfUrl || data.url || '');
    if (url && seenUrls.has(url)) continue;
    if (url) seenUrls.add(url);
    papers.push({ id: docSnap.id, data });
  }
  return papers;
}

function compactJobScope(scope: RepeatedJobScope): RepeatedJobScope {
  const departmentId = String(scope.departmentId || '').trim();
  const courseId = String(scope.courseId || '').trim();
  const level = String(scope.level || '').trim();
  return {
    all: Boolean(scope.all || (!departmentId && !courseId)),
    ...(departmentId ? { departmentId } : {}),
    ...(courseId ? { courseId } : {}),
    ...(level ? { level } : {}),
  };
}

export async function createRepeatedQuestionJob(params: {
  scope: RepeatedJobScope;
  createdBy: string;
  force?: boolean;
}) {
  const db = adminDb();
  const ai = getRepeatedQuestionsAiConfig();
  const scope = compactJobScope(params.scope);
  const papers = await loadEligiblePapers(scope);
  const paperIds: string[] = [];

  for (const paper of papers) {
    if (!params.force) {
      const existing = await db.collection('paper_extractions').doc(paper.id).get();
      const existingData = existing.data();
      if (existingData?.status === 'extracted' && existingData?.fingerprint === paperFingerprint(paper.data)) {
        continue;
      }
    }
    paperIds.push(paper.id);
  }

  const paperQueue = paperIds.map((id) => {
    const paper = papers.find((item) => item.id === id);
    return { id, courseId: paper?.data?.courseId || null };
  });

  const jobRef = db.collection('repeated_question_jobs').doc();
  const job = {
    status: paperIds.length ? 'queued' : 'completed',
    scope,
    paperIds,
    paperQueue,
    cursor: 0,
    progress: {
      ...EMPTY_PROGRESS,
      papersTotal: paperIds.length,
    },
    currentPaperId: null,
    currentCourseId: null,
    pendingGroupCourseIds: [],
    error: paperIds.length ? null : 'No eligible unpublished/unprocessed papers matched this scope.',
    createdBy: params.createdBy,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    provider: ai.provider,
    model: ai.extractionModel,
  };
  await jobRef.set(job);
  return { id: jobRef.id, ...job, progress: { ...EMPTY_PROGRESS, papersTotal: paperIds.length } };
}

async function storeExtractedQuestions(params: {
  jobId: string;
  paperId: string;
  paper: Record<string, any>;
  questions: any[];
}) {
  const db = adminDb();
  const batch = db.batch();
  const existing = await db.collection('extracted_questions').where('paperId', '==', params.paperId).get();
  existing.docs.forEach((docSnap) => batch.delete(docSnap.ref));

  const saved: Array<{ id: string; questionText: string; fingerprint: string }> = [];
  for (const question of params.questions) {
    const questionText = String(question.questionText || '').trim();
    if (!questionText) continue;
    const ref = db.collection('extracted_questions').doc();
    const record = {
      paperId: params.paperId,
      courseId: params.paper.courseId || null,
      courseCode: params.paper.code || params.paper.courseCode || '',
      departmentId: params.paper.departmentId || null,
      departmentIds: departmentIdsOf(params.paper),
      academicYear: params.paper.academicYear || params.paper.year || '',
      academicYearKey: params.paper.academicYearKey || '',
      semester: params.paper.semester || '',
      examType: params.paper.type || '',
      pdfUrl: params.paper.pdfUrl || params.paper.url || '',
      questionNumber: question.questionNumber || '',
      pageNumber: question.pageNumber || null,
      questionText,
      hasDiagram: Boolean(question.hasDiagram),
      subquestions: Array.isArray(question.subquestions) ? question.subquestions : [],
      fingerprint: textFingerprint(questionText),
      jobId: params.jobId,
      createdAt: FieldValue.serverTimestamp(),
    };
    batch.set(ref, record);
    saved.push({ id: ref.id, questionText, fingerprint: record.fingerprint });
  }
  await batch.commit();
  return saved;
}

async function groupCourseQuestions(courseId: string, jobId: string) {
  const db = adminDb();
  const existingPending = await db.collection('repeated_question_groups').where('courseId', '==', courseId).get();
  const cleanup = db.batch();
  let cleanupCount = 0;
  existingPending.docs.forEach((docSnap) => {
    const data = docSnap.data() || {};
    if (data.status === 'pending' && data.source === 'ai') {
      cleanup.delete(docSnap.ref);
      cleanupCount += 1;
    }
  });
  if (cleanupCount) await cleanup.commit();

  const questionsSnap = await db.collection('extracted_questions').where('courseId', '==', courseId).get();
  const questions = questionsSnap.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) }));
  if (questions.length < 2) return { exact: 0, near: 0, related: 0 };

  const byFingerprint = new Map<string, typeof questions>();
  for (const question of questions) {
    const key = question.fingerprint || textFingerprint(question.questionText || '');
    const list = byFingerprint.get(key) || [];
    list.push(question);
    byFingerprint.set(key, list);
  }

  const exactClusters = [...byFingerprint.values()].filter((cluster) => {
    const paperIds = new Set(cluster.map((item) => item.paperId));
    return paperIds.size >= 2;
  });
  const groupedIds = new Set(exactClusters.flatMap((cluster) => cluster.map((item) => item.id)));
  const leftovers = questions.filter((question) => !groupedIds.has(question.id));

  let exact = 0;
  let near = 0;
  let related = 0;

  const writeGroup = async (cluster: typeof questions, classification: 'exact' | 'near', confidence: number, canonicalText: string) => {
    const paperIds = unique(cluster.map((item) => item.paperId));
    if (paperIds.length < 2) return;
    const first = cluster[0];
    const courseSnap = courseId ? await db.collection('courses').doc(courseId).get() : null;
    const course = courseSnap?.data() || {};
    const appearances = cluster.map((item) => ({
      paperId: item.paperId,
      paperTitle: `${item.courseCode || ''} ${item.examType || ''} ${item.academicYear || ''}`.trim(),
      pdfUrl: item.pdfUrl || '',
      pageNumber: item.pageNumber || null,
      questionNumber: item.questionNumber || '',
      academicYear: item.academicYear || '',
      academicYearKey: item.academicYearKey || '',
      semester: item.semester || '',
      examType: item.examType || '',
      departmentId: item.departmentId || '',
      departmentIds: item.departmentIds || [],
      questionText: item.questionText || '',
      hasDiagram: Boolean(item.hasDiagram),
    }));
    await db.collection('repeated_question_groups').doc().set({
      courseId,
      courseCode: first.courseCode || course.code || '',
      courseTitle: course.title || '',
      departmentId: first.departmentId || course.departmentId || null,
      departmentIds: unique([
        ...cluster.flatMap((item) => item.departmentIds || [item.departmentId]),
        ...(Array.isArray(course.departmentIds) ? course.departmentIds : []),
        course.departmentId,
      ]),
      level: course.level || null,
      option: course.option || null,
      classification,
      status: 'pending',
      canonicalText,
      appearanceCount: appearances.length,
      years: unique(cluster.map((item) => item.academicYear)),
      semesters: unique(cluster.map((item) => item.semester)),
      examTypes: unique(cluster.map((item) => item.examType)),
      appearances,
      confidence,
      source: 'ai',
      jobId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      publishedAt: null,
    });
  };

  for (const cluster of exactClusters) {
    await writeGroup(cluster, 'exact', 0.99, cluster[0].questionText);
    exact += 1;
  }

  if (leftovers.length >= 2) {
    const result = await classifyRepeatCandidates(
      leftovers.slice(0, 40).map((item) => ({
        id: item.id,
        questionText: item.questionText,
        questionNumber: item.questionNumber,
        academicYear: item.academicYear,
      })),
      35000
    );
    for (const group of result.groups || []) {
      if (!Array.isArray(group.questionIds) || group.questionIds.length < 2) continue;
      if (group.classification === 'related' || Number(group.confidence || 0) < 0.8) {
        related += 1;
        continue;
      }
      const cluster = leftovers.filter((item) => group.questionIds.includes(item.id));
      if (group.classification === 'exact') {
        await writeGroup(cluster, 'exact', Number(group.confidence || 0), group.canonicalText || cluster[0]?.questionText);
        exact += 1;
      } else if (group.classification === 'near') {
        await writeGroup(cluster, 'near', Number(group.confidence || 0), group.canonicalText || cluster[0]?.questionText);
        near += 1;
      } else {
        related += 1;
      }
    }
  }

  return { exact, near, related };
}

async function downloadPdf(url: string, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Could not download PDF (${response.status}).`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > 40 * 1024 * 1024) throw new Error('PDF is larger than 40MB.');
    return buffer;
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new Error('PDF download timed out.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function reusableExtraction(existing: Record<string, any> | undefined, fingerprint: string) {
  if (!existing || existing.fingerprint !== fingerprint) return false;
  return existing.status === 'extracted' || existing.status === 'unreadable' || existing.status === 'failed';
}

export async function processRepeatedQuestionJob(jobId?: string) {
  const db = adminDb();
  const ai = getRepeatedQuestionsAiConfig();
  if (!ai.configured) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured. Add it to the server environment before running analysis.',
      config: ai,
    };
  }

  let jobDoc: any = null;
  if (jobId) {
    jobDoc = await db.collection('repeated_question_jobs').doc(jobId).get();
    if (!jobDoc.exists) return { ok: false, error: 'Analysis job was not found.' };
  } else {
    const queued = await db.collection('repeated_question_jobs').where('status', 'in', ['queued', 'running']).limit(1).get();
    jobDoc = queued.docs[0] || null;
    if (!jobDoc) return { ok: true, idle: true, message: 'No queued analysis jobs.' };
  }

  const job = jobDoc.data() as any;
  const paperIds: string[] = Array.isArray(job.paperIds) ? job.paperIds : [];
  const cursor = Number(job.cursor || 0);
  const progress = { ...(job.progress || EMPTY_PROGRESS) };
  const pendingGroupCourseIds = unique(job.pendingGroupCourseIds || []);

  if (cursor >= paperIds.length) {
    const courseId = pendingGroupCourseIds[0];
    if (!courseId) {
      await jobDoc.ref.update({
        status: 'completed',
        currentPaperId: null,
        currentCourseId: null,
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ok: true, completed: true, jobId: jobDoc.id };
    }

    try {
      const grouped = await groupCourseQuestions(courseId, jobDoc.id);
      progress.exactGroups += grouped.exact;
      progress.nearGroups += grouped.near;
      progress.relatedSkipped += grouped.related;
    } catch (error: any) {
      progress.relatedSkipped += 1;
      console.error(`Could not group ${courseId}:`, error?.message || error);
    }

    const remaining = pendingGroupCourseIds.slice(1);
    const done = remaining.length === 0;
    await jobDoc.ref.update({
      pendingGroupCourseIds: remaining,
      progress,
      currentPaperId: null,
      currentCourseId: remaining[0] || null,
      status: done ? 'completed' : 'running',
      completedAt: done ? FieldValue.serverTimestamp() : null,
      updatedAt: FieldValue.serverTimestamp(),
      error: null,
    });
    return {
      ok: true,
      jobId: jobDoc.id,
      groupedCourseId: courseId,
      completed: done,
      progress,
    };
  }

  const paperId = paperIds[cursor];
  await jobDoc.ref.update({
    status: 'running',
    currentPaperId: paperId,
    startedAt: job.startedAt || FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const paperSnap = await db.collection('papers').doc(paperId).get();
  const paper = paperSnap.data() || {};
  const extractionRef = db.collection('paper_extractions').doc(paperId);
  const fingerprint = paperFingerprint(paper);
  const existingExtraction = (await extractionRef.get()).data();
  let courseToGroup: string | null = null;

  try {
    if (reusableExtraction(existingExtraction, fingerprint)) {
      progress.papersProcessed += 1;
      if (existingExtraction?.status === 'unreadable') progress.papersUnreadable += 1;
      if (existingExtraction?.status === 'failed') progress.papersFailed += 1;
      progress.questionsExtracted += Number(existingExtraction?.questionCount || 0);
    } else {
      const pdfUrl = String(paper.pdfUrl || paper.url || '');
      let extracted: any;
      if (pdfUrl) {
        const pdfBytes = await downloadPdf(pdfUrl);
        extracted = await extractQuestionsFromPdf({
          pdfBytes,
          paperTitle: paper.title || paperId,
          courseCode: paper.code || paper.courseCode || '',
          academicYear: paper.academicYear || paper.year,
          examType: paper.type,
          timeoutMs: 40000,
        });
      } else {
        extracted = await extractQuestionsFromRichText({
          richText: String(paper.richTextContent || ''),
          paperTitle: paper.title || paperId,
          courseCode: paper.code || paper.courseCode || '',
          timeoutMs: 40000,
        });
      }

      const status = extracted?.status === 'unreadable' ? 'unreadable' : 'extracted';
      const questions = Array.isArray(extracted?.questions) ? extracted.questions : [];
      if (status === 'extracted' && questions.length) {
        await storeExtractedQuestions({ jobId: jobDoc.id, paperId, paper, questions });
      }

      await extractionRef.set({
        paperId,
        courseId: paper.courseId || null,
        courseCode: paper.code || paper.courseCode || '',
        pdfUrl,
        fingerprint,
        status,
        questionCount: questions.length,
        pageCount: extracted?.pageCount || paper.pageCount || null,
        reason: extracted?.reason || null,
        jobId: jobDoc.id,
        processedAt: FieldValue.serverTimestamp(),
        model: ai.extractionModel,
      });

      progress.papersProcessed += 1;
      if (status === 'unreadable') progress.papersUnreadable += 1;
      progress.questionsExtracted += questions.length;
    }

    if (paper.courseId) {
      const queue: Array<{ id: string; courseId?: string | null }> = Array.isArray(job.paperQueue)
        ? job.paperQueue
        : paperIds.map((id: string) => ({ id }));
      const remainingForCourse = queue.slice(cursor + 1).some((item) => item.courseId === paper.courseId);
      if (!remainingForCourse) courseToGroup = paper.courseId;
    }
  } catch (error: any) {
    progress.papersProcessed += 1;
    progress.papersFailed += 1;
    await extractionRef.set({
      paperId,
      courseId: paper.courseId || null,
      courseCode: paper.code || paper.courseCode || '',
      pdfUrl: paper.pdfUrl || paper.url || '',
      fingerprint,
      status: 'failed',
      questionCount: 0,
      reason: error?.message || 'Extraction failed',
      jobId: jobDoc.id,
      processedAt: FieldValue.serverTimestamp(),
      model: ai.extractionModel,
    }, { merge: true });
  }

  const nextCursor = cursor + 1;
  const nextPending = unique([...pendingGroupCourseIds, courseToGroup]);
  const papersDone = nextCursor >= paperIds.length;
  const done = papersDone && nextPending.length === 0;
  await jobDoc.ref.update({
    cursor: nextCursor,
    progress,
    pendingGroupCourseIds: nextPending,
    currentPaperId: papersDone ? null : paperIds[nextCursor],
    currentCourseId: papersDone ? nextPending[0] || null : null,
    status: done ? 'completed' : 'running',
    completedAt: done ? FieldValue.serverTimestamp() : null,
    updatedAt: FieldValue.serverTimestamp(),
    error: null,
  });

  return {
    ok: true,
    jobId: jobDoc.id,
    paperId,
    processed: nextCursor,
    total: paperIds.length,
    completed: done,
    progress,
  };
}

export function newClientId() {
  return randomUUID();
}
