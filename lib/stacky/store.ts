import { campusDb } from '../schoolDb.js';
import { FieldValue } from 'firebase-admin/firestore';
import { adminStorageBucket } from '../firebaseAdmin.js';
import { isPremiumActive } from '../premium.js';
import { noteQuestionAnswered } from '../socialProof.js';
import { stackyDayKey } from '../../src/lib/pricingPlans.js';
import type { RawExtractedQuestion, RawGroundingRows, RawRepeatGroup, GroundingQuery } from './grounding.js';
import { assembleGrounding } from './grounding.js';
import type { MemoryNote } from './memory.js';
import { emptyStudent, type StudentContext } from './prompt.js';
import { decideQuota, stackyUsageDocId, type QuotaDecision } from './quota.js';
import { decideRate, stackyRateDocId, stackyRateLimits, type RateDecision } from './rateLimit.js';
import type { SafetyFlag } from './safety.js';
import {
  paperFileFromBytes,
  paperRichText,
  paperSourceUrl,
  storagePathFromUrl,
  type StackyPaperFile,
} from './paperFile.js';
import type { PaperTextRecord } from './paperText.js';
import { isReportReason, type StackyReportReason } from './reports.js';
import type { CachedExplanation, StackyPaperContext } from './runChat.js';
import { chatTitleFromMessage, stackyChatIdOk } from '../../src/features/ai/chatList.js';

export interface StackyProfile {
  consent: boolean;
  isPro: boolean;
  student: StudentContext;
  departmentId: string;
}

function text(value: unknown, max = 200): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function millis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'object') {
    const stamped = value as { toMillis?: () => number; seconds?: number };
    if (typeof stamped.toMillis === 'function') return stamped.toMillis();
    if (typeof stamped.seconds === 'number') return stamped.seconds * 1000;
  }
  return 0;
}

function compactCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function codeVariants(code: string): string[] {
  const trimmed = code.trim();
  if (!trimmed) return [];
  const compact = trimmed.replace(/\s+/g, '').toUpperCase();
  const spaced = compact.replace(/^([A-Z]{2,6})(\d{3}[A-Z]?)$/, '$1 $2');
  return [...new Set([trimmed, trimmed.toUpperCase(), compact, spaced])].filter(Boolean);
}

export function publicMemory(notes: MemoryNote[]): Array<{ id: string; text: string; kind: MemoryNote['kind'] }> {
  return [...notes]
    .sort((left, right) => right.at - left.at)
    .map((note) => ({ id: note.id, text: note.text, kind: note.kind }));
}

export async function loadStackyProfile(uid: string): Promise<StackyProfile> {
  const db = campusDb();
  const snap = await db.doc(`users/${uid}`).get();
  const profile = snap.data() || {};
  const departmentId = text(profile.departmentId, 200);
  let department = text(profile.department, 120);
  if (!department && departmentId && departmentId !== 'General' && !departmentId.includes('/')) {
    try {
      const dept = await db.doc(`departments/${departmentId}`).get();
      department = text(dept.data()?.name, 120) || departmentId;
    } catch {
      department = departmentId;
    }
  }

  let courses: StudentContext['courses'] = [];
  try {
    const recent = await db.collection(`users/${uid}/recent_courses`).limit(24).get();
    courses = recent.docs
      .map((docSnap) => ({ data: docSnap.data() || {}, at: millis(docSnap.data()?.viewedAt) }))
      .sort((left, right) => right.at - left.at)
      .slice(0, 8)
      .map(({ data }) => ({ code: text(data.code, 24), title: text(data.title, 120) }))
      .filter((course) => course.code || course.title);
  } catch {
    courses = [];
  }

  const programme = [text(profile.programme, 80), text(profile.option, 80)].filter(Boolean).join(' · ');
  return {
    consent: Boolean(profile.stackyConsentAt),
    isPro: isPremiumActive(profile),
    departmentId: departmentId === 'General' ? '' : departmentId,
    student: {
      ...emptyStudent(),
      name: text(profile.name, 80),
      department,
      level: text(profile.level, 40),
      programme,
      courses,
    },
  };
}

export async function writeStackyConsent(uid: string): Promise<void> {
  await campusDb().doc(`users/${uid}`).set({
    stackyConsentAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

function noteIdOk(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,80}$/.test(id);
}

export async function loadStackyMemory(uid: string): Promise<MemoryNote[]> {
  const snap = await campusDb().collection(`users/${uid}/stacky_memory`).get();
  const notes: MemoryNote[] = [];
  snap.docs.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const body = text(data.text, 180);
    if (!body) return;
    notes.push({
      id: docSnap.id,
      text: body,
      kind: data.kind === 'correction' ? 'correction' : 'preference',
      key: text(data.key, 180) || body.toLowerCase(),
      at: Number(data.at) || millis(data.updatedAt) || 0,
    });
  });
  notes.sort((left, right) => left.at - right.at);
  return notes;
}

export async function saveStackyMemory(uid: string, notes: MemoryNote[]): Promise<void> {
  const db = campusDb();
  const col = db.collection(`users/${uid}/stacky_memory`);
  const existing = await col.get();
  const keep = new Set(notes.map((note) => note.id));
  const batch = db.batch();
  let writes = 0;
  existing.docs.forEach((docSnap) => {
    if (keep.has(docSnap.id)) return;
    batch.delete(docSnap.ref);
    writes += 1;
  });
  for (const note of notes) {
    if (!noteIdOk(note.id)) continue;
    batch.set(col.doc(note.id), {
      text: note.text,
      kind: note.kind,
      key: note.key,
      at: note.at,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    writes += 1;
  }
  if (writes) await batch.commit();
}

export async function deleteStackyMemory(uid: string, noteId: string): Promise<void> {
  if (!noteIdOk(noteId)) {
    throw Object.assign(new Error('That note could not be found.'), { status: 400 });
  }
  await campusDb().doc(`users/${uid}/stacky_memory/${noteId}`).delete();
}

export async function readStackyUsed(uid: string, now: Date): Promise<number> {
  const snap = await campusDb().doc(`ai_usage/${stackyUsageDocId(uid, now)}`).get();
  return Math.max(0, Number(snap.data()?.used || 0));
}

export async function reserveStackyQuota(uid: string, limit: number, now: Date): Promise<QuotaDecision> {
  const db = campusDb();
  const ref = db.doc(`ai_usage/${stackyUsageDocId(uid, now)}`);
  const day = stackyDayKey(now);
  const decision = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? Math.max(0, Number(snap.data()?.used || 0)) : 0;
    const next = decideQuota({ used, limit, cacheHit: false });
    if (!next.allow) return next;
    tx.set(ref, {
      uid,
      day,
      used: next.used,
      limit,
      timezone: 'Africa/Lagos',
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return next;
  });
  if (decision.allow) {
    try {
      await noteQuestionAnswered(1);
    } catch (error) {
      console.error('Could not count a Stacky answer:', error);
    }
  }
  return decision;
}

export async function reserveStackyRate(uid: string, now = new Date()): Promise<RateDecision> {
  const limits = stackyRateLimits();
  const db = campusDb();
  const ref = db.doc(`ai_rate/${stackyRateDocId(uid)}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : null;
    const decision = decideRate({
      now: now.getTime(),
      state: data ? {
        minuteStart: Number(data.minuteStart) || 0,
        minuteCount: Number(data.minuteCount) || 0,
        burstStart: Number(data.burstStart) || 0,
        burstCount: Number(data.burstCount) || 0,
      } : null,
      ...limits,
    });
    if (!decision.allow) return decision;
    tx.set(ref, {
      uid,
      minuteStart: decision.minuteStart,
      minuteCount: decision.minuteCount,
      burstStart: decision.burstStart,
      burstCount: decision.burstCount,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return decision;
  });
}

export async function refundStackyQuota(uid: string, now: Date): Promise<void> {
  const db = campusDb();
  const ref = db.doc(`ai_usage/${stackyUsageDocId(uid, now)}`);
  const existed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const used = Math.max(0, Number(snap.data()?.used || 0));
    tx.set(ref, {
      used: Math.max(0, used - 1),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return used > 0;
  });
  if (existed) {
    try {
      await noteQuestionAnswered(-1);
    } catch (error) {
      console.error('Could not adjust the Stacky answer count:', error);
    }
  }
}

export async function readExplanationCache(id: string): Promise<CachedExplanation | null> {
  if (!/^[a-f0-9]{32,64}$/.test(id)) return null;
  const snap = await campusDb().doc(`ai_explanations/${id}`).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  const body = String(data.text || '');
  if (!body.trim()) return null;
  return {
    text: body,
    model: String(data.model || ''),
    tier: String(data.tier || ''),
  };
}

export async function writeExplanationCache(id: string, value: CachedExplanation & {
  questionId: string;
  mode: string;
  language: string;
}): Promise<void> {
  if (!/^[a-f0-9]{32,64}$/.test(id)) return;
  await campusDb().doc(`ai_explanations/${id}`).set({
    questionId: value.questionId.slice(0, 200),
    mode: value.mode.slice(0, 32),
    language: value.language.slice(0, 16),
    text: value.text.slice(0, 20000),
    model: value.model.slice(0, 80),
    tier: value.tier.slice(0, 32),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

export async function writeStackyFeedback(input: {
  uid: string;
  vote: 'up' | 'down';
  note: string;
  cacheKey: string;
  questionId: string;
  paperId: string;
}): Promise<void> {
  await campusDb().collection('ai_feedback').add({
    uid: input.uid,
    vote: input.vote,
    note: input.note.slice(0, 500),
    cacheKey: input.cacheKey.slice(0, 128),
    questionId: input.questionId.slice(0, 200),
    paperId: input.paperId.slice(0, 200),
    createdAt: FieldValue.serverTimestamp(),
  });
}

function mapQuestion(id: string, data: Record<string, any>): RawExtractedQuestion {
  return {
    id,
    paperId: data.paperId || '',
    courseCode: data.courseCode || '',
    academicYear: data.academicYear || data.year || '',
    semester: data.semester || '',
    questionNumber: data.questionNumber || '',
    questionText: data.questionText || '',
    hasDiagram: Boolean(data.hasDiagram),
  };
}

function mapGroup(data: Record<string, any>): RawRepeatGroup {
  const appearances = Array.isArray(data.appearances)
    ? data.appearances.map((item) => ({
      paperId: item?.paperId || '',
      questionNumber: item?.questionNumber || '',
      questionText: item?.questionText || '',
      academicYear: item?.academicYear || '',
    }))
    : [];
  return {
    status: data.status || '',
    canonicalText: data.canonicalText || '',
    courseCode: data.courseCode || '',
    years: Array.isArray(data.years) ? data.years.map((year: unknown) => String(year)) : [],
    appearances,
  };
}

async function safeQuery<T>(label: string, fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.info(JSON.stringify({
      scope: 'stacky',
      event: 'grounding_query_failed',
      label,
      message: String((error as { message?: string })?.message || error).slice(0, 200),
    }));
    return fallback;
  }
}

export async function loadStackyGrounding(
  query: GroundingQuery,
  options?: { includePremiumNotes?: boolean },
): Promise<ReturnType<typeof assembleGrounding>> {
  const db = campusDb();
  let paperId = text(query.paperId, 200);
  let courseId = text(query.courseId, 200);
  let courseCode = text(query.courseCode, 40);
  let departmentId = text(query.departmentId, 200);
  if (paperId.includes('/') || courseId.includes('/') || departmentId.includes('/')) {
    return assembleGrounding({ paperId: null, courseId: null, courseCode, questions: [], groups: [], legacyNotes: [] });
  }

  if (paperId) {
    const paper = await safeQuery('paper', null, async () => (await db.doc(`papers/${paperId}`).get()).data() || null);
    if (paper) {
      courseId = courseId || text(paper.courseId, 200);
      departmentId = departmentId || text(paper.departmentId, 200);
      courseCode = courseCode || text(paper.code || paper.courseCode, 40);
    }
  }

  const questions = await safeQuery('questions', [] as RawExtractedQuestion[], async () => {
    const col = db.collection('extracted_questions');
    if (paperId) {
      const snap = await col.where('paperId', '==', paperId).limit(40).get();
      return snap.docs.map((docSnap) => mapQuestion(docSnap.id, docSnap.data() || {}));
    }
    if (courseId) {
      const snap = await col.where('courseId', '==', courseId).limit(20).get();
      return snap.docs.map((docSnap) => mapQuestion(docSnap.id, docSnap.data() || {}));
    }
    const rows: RawExtractedQuestion[] = [];
    for (const code of codeVariants(courseCode).slice(0, 2)) {
      const snap = await col.where('courseCode', '==', code).limit(12).get();
      rows.push(...snap.docs.map((docSnap) => mapQuestion(docSnap.id, docSnap.data() || {})));
    }
    return rows;
  });

  const extraction = paperId
    ? await safeQuery('extraction', null, async () => {
      const snap = await db.doc(`paper_extractions/${paperId}`).get();
      const data = snap.data() || {};
      return snap.exists ? { status: String(data.status || ''), questionCount: Number(data.questionCount || 0) } : null;
    })
    : null;

  const includePremiumNotes = options?.includePremiumNotes === true;
  const groups = includePremiumNotes
    ? await safeQuery('groups', [] as RawRepeatGroup[], async () => {
      const col = db.collection('repeated_question_groups');
      if (courseId) {
        const snap = await col.where('courseId', '==', courseId).limit(20).get();
        return snap.docs.map((docSnap) => mapGroup(docSnap.data() || {}));
      }
      const rows: RawRepeatGroup[] = [];
      for (const code of codeVariants(courseCode).slice(0, 2)) {
        const snap = await col.where('courseCode', '==', code).limit(8).get();
        rows.push(...snap.docs.map((docSnap) => mapGroup(docSnap.data() || {})));
      }
      return rows;
    })
    : [];

  const wanted = compactCode(courseCode);
  const legacyNotes = !includePremiumNotes ? [] : await safeQuery('legacy', [] as string[], async () => {
    if (!departmentId || departmentId === 'General' || !wanted) return [];
    const snap = await db.doc(`repeated_questions/${departmentId}`).get();
    const items = Array.isArray(snap.data()?.items) ? snap.data()?.items : [];
    const notes: string[] = [];
    for (const item of items) {
      const itemCode = compactCode(String(item?.courseCode || item?.courseId || ''));
      if (itemCode && itemCode !== wanted) continue;
      const body = text(item?.questions, 500);
      if (!body) continue;
      notes.push(`${text(item?.courseCode, 24) || courseCode}: ${body}`);
      if (notes.length >= 4) break;
    }
    return notes;
  });

  const rows: RawGroundingRows = {
    paperId: paperId || null,
    courseId: courseId || null,
    courseCode,
    extraction,
    questions,
    groups,
    legacyNotes,
  };
  return assembleGrounding(rows);
}

export async function readStackyPaperText(paperId: string): Promise<PaperTextRecord | null> {
  if (!paperId || paperId.includes('/')) return null;
  const snap = await campusDb().doc(`stacky_paper_text/${paperId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  const questions = Array.isArray(data.questions)
    ? data.questions.flatMap((row: any) => {
      const body = text(row?.text, 900);
      if (!body) return [];
      return [{
        number: text(row?.number, 8).toLowerCase(),
        text: body,
        hasDiagram: Boolean(row?.hasDiagram),
      }];
    })
    : [];
  return {
    status: data.status === 'unreadable' ? 'unreadable' : 'ready',
    questions,
    source: data.source === 'richtext' ? 'richtext' : 'file',
  };
}

export async function writeStackyPaperText(paperId: string, value: PaperTextRecord): Promise<void> {
  if (!paperId || paperId.includes('/')) return;
  await campusDb().doc(`stacky_paper_text/${paperId}`).set({
    status: value.status,
    source: value.source,
    questions: value.questions.slice(0, 40).map((question) => ({
      number: question.number.slice(0, 8),
      text: question.text.slice(0, 900),
      hasDiagram: question.hasDiagram,
    })),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

async function downloadPaperBytes(url: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const path = storagePathFromUrl(url);
  const bucketName = adminStorageBucket();
  if (path.startsWith('papers/') && bucketName && !path.includes('..')) {
    try {
      const { getStorage } = await import('firebase-admin/storage');
      const file = getStorage().bucket(bucketName).file(path);
      const [meta] = await file.getMetadata();
      const [bytes] = await file.download();
      return { bytes, contentType: String(meta.contentType || '') };
    } catch (error) {
      console.info(JSON.stringify({
        scope: 'stacky',
        event: 'paper_storage_failed',
        message: String((error as { message?: string })?.message || error).slice(0, 180),
      }));
    }
  }
  if (!url.startsWith('http')) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return { bytes, contentType: response.headers.get('content-type') || '' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadStackyPaperSource(paperId: string): Promise<{ file: StackyPaperFile | null; richText: string }> {
  if (!paperId || paperId.includes('/')) return { file: null, richText: '' };
  const snap = await campusDb().doc(`papers/${paperId}`).get();
  if (!snap.exists) return { file: null, richText: '' };
  const data = snap.data() || {};
  const richText = paperRichText(data);
  const url = paperSourceUrl(data);
  if (!url) return { file: null, richText };
  const downloaded = await downloadPaperBytes(url);
  if (!downloaded) return { file: null, richText };
  return { file: paperFileFromBytes(downloaded.bytes, downloaded.contentType, url), richText };
}

function paperChip(paper: StackyPaperContext | null) {
  if (!paper?.id && !paper?.code) return null;
  return {
    id: text(paper.id, 200),
    code: text(paper.code, 40),
    title: text(paper.title, 160),
    year: text(paper.year, 40),
    semester: text(paper.semester, 40),
    courseId: text(paper.courseId, 200),
    departmentId: text(paper.departmentId, 200),
  };
}

export async function ensureStackyChat(input: {
  uid: string;
  chatId: string;
  message: string;
  paper: StackyPaperContext | null;
}): Promise<void> {
  if (!stackyChatIdOk(input.chatId)) return;
  const db = campusDb();
  const ref = db.doc(`users/${input.uid}/stacky_chats/${input.chatId}`);
  const snap = await ref.get();
  const chip = paperChip(input.paper);
  const title = chatTitleFromMessage(input.message);
  if (!snap.exists) {
    await ref.set({
      title,
      paper: chip,
      preview: text(input.message, 140),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    const current = String(snap.data()?.title || '');
    await ref.set({
      title: !current || current === 'New chat' ? title : current,
      paper: chip || snap.data()?.paper || null,
      preview: text(input.message, 140),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  await ref.collection('messages').add({
    role: 'student',
    text: input.message.slice(0, 8000),
    createdAt: FieldValue.serverTimestamp(),
  });
}

export async function appendStackyChatReply(input: {
  uid: string;
  chatId: string;
  text: string;
  cacheKey?: string;
  questionId?: string;
  tier?: string;
  model?: string;
}): Promise<void> {
  if (!stackyChatIdOk(input.chatId)) return;
  const ref = campusDb().doc(`users/${input.uid}/stacky_chats/${input.chatId}`);
  await ref.collection('messages').add({
    role: 'stacky',
    text: input.text.slice(0, 8000),
    cacheKey: text(input.cacheKey, 128),
    questionId: text(input.questionId, 200),
    tier: text(input.tier, 32),
    model: text(input.model, 80),
    createdAt: FieldValue.serverTimestamp(),
  });
  await ref.set({ updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}

function chatSummary(id: string, data: Record<string, any>) {
  const paper = data.paper && typeof data.paper === 'object' ? data.paper : null;
  return {
    id,
    title: text(data.title, 80) || 'New chat',
    preview: text(data.preview, 140),
    updatedAt: millis(data.updatedAt),
    paper: paper ? {
      id: text(paper.id, 200),
      code: text(paper.code, 40),
      title: text(paper.title, 160),
      year: text(paper.year, 40),
      semester: text(paper.semester, 40),
      courseId: text(paper.courseId, 200),
      departmentId: text(paper.departmentId, 200),
    } : null,
  };
}

export async function listStackyChats(uid: string) {
  const snap = await campusDb().collection(`users/${uid}/stacky_chats`).orderBy('updatedAt', 'desc').limit(40).get();
  return snap.docs.map((docSnap) => chatSummary(docSnap.id, docSnap.data() || {}));
}

export async function openStackyChat(uid: string, chatId: string) {
  if (!stackyChatIdOk(chatId)) return null;
  const ref = campusDb().doc(`users/${uid}/stacky_chats/${chatId}`);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const messagesSnap = await ref.collection('messages').orderBy('createdAt', 'desc').limit(80).get();
  const messages = messagesSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const role = data.role === 'stacky' ? 'stacky' : 'student';
    return {
      id: docSnap.id,
      role,
      text: String(data.text || '').slice(0, 8000),
      createdAt: millis(data.createdAt),
      cacheKey: text(data.cacheKey, 128),
      questionId: text(data.questionId, 200),
      tier: text(data.tier, 32),
      model: text(data.model, 80),
    };
  }).reverse();
  return { chat: chatSummary(snap.id, snap.data() || {}), messages };
}

export async function renameStackyChat(uid: string, chatId: string, title: string): Promise<void> {
  if (!stackyChatIdOk(chatId)) return;
  const clean = text(title, 80);
  if (!clean) return;
  await campusDb().doc(`users/${uid}/stacky_chats/${chatId}`).set({
    title: clean,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

export async function deleteStackyChat(uid: string, chatId: string): Promise<void> {
  if (!stackyChatIdOk(chatId)) return;
  const db = campusDb();
  const ref = db.doc(`users/${uid}/stacky_chats/${chatId}`);
  const messages = ref.collection('messages');
  for (let round = 0; round < 10; round += 1) {
    const snap = await messages.limit(100).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
    if (snap.size < 100) break;
  }
  await ref.delete();
}

export async function writeStackyReport(input: {
  uid: string;
  chatId: string;
  paperId: string;
  question: string;
  answer: string;
  reason: StackyReportReason;
  note: string;
  tier: string;
  model: string;
}): Promise<void> {
  if (!isReportReason(input.reason)) return;
  await campusDb().collection('ai_reports').add({
    uid: input.uid,
    chatId: text(input.chatId, 80),
    paperId: text(input.paperId, 200),
    question: input.question.replace(/\s+/g, ' ').trim().slice(0, 2000),
    answer: input.answer.trim().slice(0, 8000),
    reason: input.reason,
    note: input.note.replace(/\s+/g, ' ').trim().slice(0, 500),
    tier: text(input.tier, 32),
    model: text(input.model, 80),
    resolved: false,
    createdAt: FieldValue.serverTimestamp(),
  });
}

/** Safety flags land in ai_reports so admins can see them. Clients cannot create these reasons. */
export async function writeStackySafetyFlag(input: {
  uid: string;
  chatId: string;
  flag: SafetyFlag;
}): Promise<void> {
  await campusDb().collection('ai_reports').add({
    uid: input.uid,
    chatId: text(input.chatId, 80),
    paperId: '',
    question: input.flag.excerpt.slice(0, 2000),
    answer: input.flag.reply.slice(0, 8000),
    reason: input.flag.kind.slice(0, 40),
    note: `${input.flag.action}: ${input.flag.rule}`.slice(0, 500),
    tier: 'safety',
    model: 'guard',
    resolved: false,
    createdAt: FieldValue.serverTimestamp(),
  });
}
