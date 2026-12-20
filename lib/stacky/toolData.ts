import { campusDb } from '../schoolDb.js';

import { isPremiumActive } from '../premium.js';
import { examAppliesToStudent, stackyDayKey, type ExamDateHint } from '../../src/lib/pricingPlans.js';
import {
  departmentMatches,
  emptyToolResult,
  evaluateToolCall,
  requestedOtherAccount,
  timetableInRange,
  trimList,
  type TimetableEntry,
  type TimetableRange,
} from './tools.js';

export interface StackyToolContext {
  uid: string;
  isPro: boolean;
  message: string;
  stackyLeft: number;
  stackyLimit: number;
}

function clip(value: unknown, max = 160): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function codeVariants(code: string): string[] {
  const trimmed = code.trim().replace(/\s+/g, ' ');
  if (!trimmed) return [];
  const upper = trimmed.toUpperCase();
  const compact = upper.replace(/[^A-Z0-9]/g, '');
  const spaced = compact.replace(/^([A-Z]{2,6})(\d{3}[A-Z]?)$/, '$1 $2');
  return [...new Set([trimmed, upper, compact, spaced, spaced.toLowerCase()])].filter(Boolean);
}

function hiddenStatus(value: unknown): boolean {
  const status = String(value || '').toLowerCase();
  return status === 'draft' || status === 'unpublished' || status === 'pending';
}

function dayKey(value: unknown): string {
  const match = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

async function listDepartments() {
  const snap = await campusDb().collection('departments').limit(80).get();
  const departments = snap.docs
    .map((docSnap) => ({
      id: docSnap.id,
      name: clip(docSnap.data()?.name, 80),
      code: clip(docSnap.data()?.code, 16),
    }))
    .filter((department) => department.name)
    .sort((left, right) => left.name.localeCompare(right.name));
  const trimmed = trimList(departments, 40);
  if (!trimmed.count) return emptyToolResult('departments');
  return { departments: trimmed.items, count: trimmed.count, truncated: trimmed.truncated };
}

async function departmentCourses(query: string) {
  const db = campusDb();
  const snap = await db.collection('departments').limit(80).get();
  const matches = snap.docs
    .map((docSnap) => ({ id: docSnap.id, name: clip(docSnap.data()?.name, 80), code: clip(docSnap.data()?.code, 16) }))
    .filter((department) => departmentMatches(query, department))
    .slice(0, 2);
  if (!matches.length) return emptyToolResult('department');

  const courses: Array<{ code: string; title: string; level: string }> = [];
  const seen = new Set<string>();
  for (const department of matches) {
    const [byId, byList] = await Promise.all([
      db.collection('courses').where('departmentId', '==', department.id).limit(200).get(),
      db.collection('courses').where('departmentIds', 'array-contains', department.id).limit(200).get(),
    ]);
    for (const docSnap of [...byId.docs, ...byList.docs]) {
      if (seen.has(docSnap.id)) continue;
      seen.add(docSnap.id);
      const data = docSnap.data() || {};
      courses.push({
        code: clip(data.code, 24),
        title: clip(data.title, 120),
        level: clip(data.level, 24),
      });
    }
  }
  courses.sort((left, right) => left.code.localeCompare(right.code) || left.title.localeCompare(right.title));
  const trimmed = trimList(courses, 40);
  if (!trimmed.count) {
    return { department: matches[0].name, ...emptyToolResult('courses') };
  }
  return {
    department: matches[0].name,
    count: trimmed.count,
    truncated: trimmed.truncated,
    courses: trimmed.items,
  };
}

async function findPapers(courseCode: string, query: string) {
  const db = campusDb();
  const needle = courseCode || query;
  const variants = codeVariants(needle).slice(0, 3);
  const rows: Array<{ id: string; code: string; title: string; year: string; semester: string; courseId: string; departmentId: string }> = [];
  const seen = new Set<string>();
  const pushPaper = (id: string, data: Record<string, any>) => {
    if (seen.has(id) || hiddenStatus(data.status)) return;
    seen.add(id);
    rows.push({
      id,
      code: clip(data.code || data.courseCode, 24),
      title: clip(data.title, 120),
      year: clip(data.academicYear || data.year, 24),
      semester: clip(data.semester, 24),
      courseId: clip(data.courseId, 200),
      departmentId: clip(data.departmentId, 200),
    });
  };

  for (const variant of variants) {
    const [byCode, byCourseCode] = await Promise.all([
      db.collection('papers').where('code', '==', variant).limit(12).get(),
      db.collection('papers').where('courseCode', '==', variant).limit(12).get(),
    ]);
    byCode.docs.forEach((docSnap) => pushPaper(docSnap.id, docSnap.data() || {}));
    byCourseCode.docs.forEach((docSnap) => pushPaper(docSnap.id, docSnap.data() || {}));
  }

  if (!rows.length) {
    for (const variant of variants.slice(0, 3)) {
      const courses = await db.collection('courses').where('code', '==', variant).limit(3).get();
      for (const course of courses.docs) {
        const snap = await db.collection('papers').where('courseId', '==', course.id).limit(8).get();
        snap.docs.forEach((docSnap) => pushPaper(docSnap.id, docSnap.data() || {}));
      }
      if (rows.length) break;
    }
  }

  if (!rows.length && query && !courseCode) {
    const courses = await db.collection('courses').select('code', 'title').limit(400).get();
    const wanted = query.toLowerCase();
    const ids = courses.docs
      .filter((docSnap) => {
        const data = docSnap.data() || {};
        const hay = `${data.code || ''} ${data.title || ''}`.toLowerCase();
        return hay.includes(wanted);
      })
      .slice(0, 3)
      .map((docSnap) => docSnap.id);
    for (const courseId of ids) {
      const snap = await db.collection('papers').where('courseId', '==', courseId).limit(8).get();
      snap.docs.forEach((docSnap) => pushPaper(docSnap.id, docSnap.data() || {}));
    }
  }

  const trimmed = trimList(rows, 12);
  if (!trimmed.count) return emptyToolResult('papers');
  return { papers: trimmed.items, count: trimmed.count, truncated: trimmed.truncated };
}

async function repeatedQuestions(courseId: string, courseCode: string, isPro: boolean) {
  if (!isPro) return { error: 'Repeated questions are part of Pro.' };
  const db = campusDb();
  const groups: Array<{ years: string[]; text: string }> = [];
  const collect = (docs: Array<{ data: () => Record<string, any> }>) => {
    for (const docSnap of docs) {
      const data = docSnap.data() || {};
      if (data.status && data.status !== 'published') continue;
      const text = clip(data.canonicalText, 180);
      if (!text) continue;
      const years = Array.isArray(data.years) ? data.years.map((year: unknown) => clip(year, 24)).filter(Boolean).slice(0, 8) : [];
      groups.push({ years, text });
      if (groups.length >= 8) break;
    }
  };

  if (courseId && !courseId.includes('/')) {
    const snap = await db.collection('repeated_question_groups').where('courseId', '==', courseId).limit(20).get();
    collect(snap.docs);
  }
  if (!groups.length && courseCode) {
    for (const variant of codeVariants(courseCode).slice(0, 2)) {
      const snap = await db.collection('repeated_question_groups').where('courseCode', '==', variant).limit(12).get();
      collect(snap.docs);
      if (groups.length) break;
    }
  }
  if (!groups.length) return emptyToolResult('repeated questions');
  return { questions: groups, count: groups.length };
}

async function myTimetable(uid: string, range: TimetableRange, isPro: boolean) {
  const db = campusDb();
  const userSnap = await db.doc(`users/${uid}`).get();
  const user = userSnap.data() || {};
  const departmentId = clip(user.departmentId, 200);
  const today = stackyDayKey(new Date());
  const entries: TimetableEntry[] = [];

  if (isPro && departmentId && departmentId !== 'General' && !departmentId.includes('/')) {
    const timetable = await db.doc(`timetables/${departmentId}`).get();
    const exams = Array.isArray(timetable.data()?.exams) ? timetable.data()?.exams : [];
    const overridesSnap = await db.collection(`users/${uid}/timetable_overrides`).get();
    const overrides = new Map<string, Record<string, any>>();
    overridesSnap.docs.forEach((docSnap) => overrides.set(docSnap.id, docSnap.data() || {}));

    exams.forEach((exam: Record<string, any>, index: number) => {
      if (!exam || typeof exam !== 'object') return;
      const hint: ExamDateHint = {
        date: exam.date,
        level: exam.level,
        levels: exam.levels,
        option: exam.option,
        options: exam.options,
      };
      if (!examAppliesToStudent(hint, { level: user.level, option: user.option })) return;
      const key = String(exam.id || exam.examKey || `${exam.courseCode || ''}-${index}`);
      const override = overrides.get(key) || null;
      if (override?.hidden === true) return;
      const date = dayKey(override?.customDate) || dayKey(exam.date);
      const code = clip(exam.courseCode, 24);
      if (!date || !code) return;
      entries.push({
        date,
        courseCode: code,
        title: clip(override?.customTitle || exam.title, 80),
        time: clip(override?.customTime || exam.time, 16),
      });
    });
  }

  const personal = await db.collection(`users/${uid}/personal_timetable_events`).limit(40).get();
  personal.docs.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const date = dayKey(data.date);
    if (!date) return;
    entries.push({
      date,
      courseCode: clip(data.courseCode || data.category, 24),
      title: clip(data.title, 80),
      time: clip(data.startTime, 16),
    });
  });

  const exams = timetableInRange(entries, range, today);
  if (!exams.length) return { range, ...emptyToolResult('timetable') };
  return { range, exams, count: exams.length };
}

async function myPlan(ctx: StackyToolContext) {
  const snap = await campusDb().doc(`users/${ctx.uid}`).get();
  const data = snap.data() || {};
  const active = isPremiumActive(data);
  const expiry = data.premiumExpiresAt?.toDate?.();
  const expires = expiry && !Number.isNaN(expiry.getTime())
    ? expiry.toISOString().slice(0, 10)
    : null;
  return {
    isPro: active,
    plan: active ? clip(data.premiumPlanName, 40) || 'Pro' : 'Free',
    expires: active ? expires : null,
    stackyLeft: Math.max(0, ctx.stackyLeft),
    stackyLimit: Math.max(0, ctx.stackyLimit),
  };
}

/** Live department count, plus a school count only when department rows name a school. */
export async function countStackyCatalog(): Promise<{ departments?: number; schools?: number }> {
  const snap = await campusDb().collection('departments').limit(80).get();
  const schools = new Set<string>();
  let departments = 0;
  for (const docSnap of snap.docs) {
    const data = docSnap.data() || {};
    if (!clip(data.name, 80)) continue;
    departments += 1;
    const school = clip(data.school || data.schoolName || data.university, 80).toLowerCase();
    if (school) schools.add(school);
  }
  if (!departments) return {};
  return schools.size ? { departments, schools: schools.size } : { departments };
}

export async function executeStackyTool(
  name: string,
  args: Record<string, unknown>,
  ctx: StackyToolContext,
): Promise<Record<string, unknown>> {
  if (requestedOtherAccount(args, ctx.uid)) {
    return { error: 'That lookup stays on the signed-in student.' };
  }
  const checked = evaluateToolCall(name, args, ctx.message);
  if (!checked.ok) return { error: checked.error };
  if (checked.name === 'list_departments') return listDepartments();
  if (checked.name === 'get_department_courses') return departmentCourses(String(checked.args.department || ''));
  if (checked.name === 'find_papers') {
    return findPapers(String(checked.args.courseCode || ''), String(checked.args.query || ''));
  }
  if (checked.name === 'get_repeated_questions') {
    return repeatedQuestions(String(checked.args.courseId || ''), String(checked.args.courseCode || ''), ctx.isPro);
  }
  if (checked.name === 'get_my_timetable') return myTimetable(ctx.uid, checked.args.range as TimetableRange, ctx.isPro);
  return myPlan(ctx);
}
