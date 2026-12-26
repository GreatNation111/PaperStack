import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { currentName, campusPath, personalPath } from '@/lib/currentSchool';
import { db } from '@/lib/firebase';
import { referralCodeOk } from '@/lib/growth';
import { SITE_ORIGIN } from '@/lib/siteConfig';
import {
  currentSemester,
  currentStreak,
  dayFromUsage,
  displayDepartment,
  inSemester,
  lagosDayKey,
  type StudyFacts,
} from '@/lib/studyCard';

export interface StudyCardInput {
  uid: string;
  name: string;
  departmentId: string;
  department: string;
  level: string;
  pro: boolean;
  memberNumber: number | null;
  referralCode: string;
  photoUrl: string | null;
  seed: string;
}

async function countOf(ref: ReturnType<typeof query>): Promise<number> {
  try {
    const snap = await getCountFromServer(ref);
    return snap.data().count;
  } catch (error) {
    console.warn('[study-card] count failed', error);
    return 0;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function loadStudyFacts(input: StudyCardInput): Promise<StudyFacts> {
  const semester = currentSemester();
  const today = lagosDayKey();
  const start = Timestamp.fromDate(new Date(`${semester.startKey}T00:00:00+01:00`));
  const end = Timestamp.fromDate(new Date(`${semester.endKey}T23:59:59+01:00`));
  const opened = collection(db, personalPath(input.uid, 'opened_papers'));
  const downloads = collection(db, personalPath(input.uid, 'downloaded_papers'));
  const bookmarks = collection(db, personalPath(input.uid, 'bookmarks'));
  const courses = collection(db, personalPath(input.uid, 'recent_courses'));

  const departmentId = input.departmentId.trim();
  const [papersSemester, papersAll, downloadsSemester, downloadsAll, bookmarksSemester, bookmarksAll, coursesSemester, coursesAll, daySnap, usageSnap, deptSnap] = await Promise.all([
    countOf(query(opened, where('semesterKey', '==', semester.key))),
    countOf(query(opened)),
    countOf(query(downloads, where('downloadedAt', '>=', start), where('downloadedAt', '<=', end))),
    countOf(query(downloads)),
    countOf(query(bookmarks, where('savedAt', '>=', start), where('savedAt', '<=', end))),
    countOf(query(bookmarks)),
    countOf(query(courses, where('viewedAt', '>=', start), where('viewedAt', '<=', end))),
    countOf(query(courses)),
    getDocs(collection(db, 'users', input.uid, 'study_days')).catch(() => null),
    getDocs(query(collection(db, 'ai_usage'), where('uid', '==', input.uid))).catch(() => null),
    departmentId && departmentId !== 'General'
      ? getDoc(doc(db, campusPath('departments/' + departmentId))).catch(() => null)
      : Promise.resolve(null),
  ]);

  const dayKeys = daySnap ? daySnap.docs.map((item) => item.id).filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(id)) : [];
  let stackyAll = 0;
  let stackySemester = 0;
  usageSnap?.forEach((item) => {
    const used = Math.max(0, Math.round(Number(item.data().used) || 0));
    stackyAll += used;
    const day = dayFromUsage(item.id, item.data().day);
    if (day && inSemester(day, semester)) stackySemester += used;
  });

  const dept = (deptSnap && 'exists' in deptSnap && deptSnap.exists() ? deptSnap.data() : {}) || {};
  const school = text(dept.school) || text(dept.schoolName) || text(dept.university) || text(dept.institution) || currentName();
  const department = input.department.trim() || text(dept.name) || displayDepartment(departmentId);
  const code = referralCodeOk(input.referralCode) ? input.referralCode : '';

  return {
    name: input.name,
    department,
    school,
    level: input.level,
    pro: input.pro,
    memberNumber: input.memberNumber,
    students: null,
    semesterLabel: `${semester.label} · ${semester.key.slice(0, 9)}`,
    papersSemester,
    papersAll,
    downloadsSemester,
    downloadsAll,
    bookmarksSemester,
    bookmarksAll,
    stackySemester,
    stackyAll,
    coursesSemester,
    coursesAll,
    activeDaysSemester: dayKeys.filter((day) => inSemester(day, semester) && day <= today).length,
    streak: currentStreak(dayKeys, today),
    percentile: null,
    inviteUrl: code ? `${SITE_ORIGIN}/signup?ref=${code}` : SITE_ORIGIN,
    inviteCode: code,
    photoUrl: input.photoUrl,
    seed: input.seed,
  };
}

function whole(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

function optionalInt(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}

/** Server counts replace the local ones. A rate-limited reply only fills the invite. */
export function applyCardPayload(facts: StudyFacts, payload: Record<string, unknown>): StudyFacts {
  const inviteCode = typeof payload.inviteCode === 'string' ? payload.inviteCode.trim() : '';
  const inviteUrl = typeof payload.inviteUrl === 'string' && payload.inviteUrl ? payload.inviteUrl : facts.inviteUrl;
  const memberNumber = optionalInt(payload.memberNumber) ?? facts.memberNumber;
  if (payload.limited === true) {
    return {
      ...facts,
      memberNumber,
      inviteCode: inviteCode || facts.inviteCode,
      inviteUrl,
    };
  }
  const percentile = payload.percentile;
  const parsed = percentile && typeof percentile === 'object'
    ? {
      topPercent: optionalInt((percentile as { topPercent?: unknown }).topPercent) || 0,
      cohort: optionalInt((percentile as { cohort?: unknown }).cohort) || 0,
    }
    : null;
  return {
    ...facts,
    papersSemester: whole(payload.papersSemester),
    papersAll: whole(payload.papersAll),
    downloadsSemester: whole(payload.downloadsSemester),
    downloadsAll: whole(payload.downloadsAll),
    bookmarksSemester: whole(payload.bookmarksSemester),
    bookmarksAll: whole(payload.bookmarksAll),
    stackySemester: whole(payload.stackySemester),
    stackyAll: whole(payload.stackyAll),
    coursesSemester: whole(payload.coursesSemester),
    coursesAll: whole(payload.coursesAll),
    activeDaysSemester: whole(payload.activeDaysSemester),
    streak: whole(payload.streak),
    memberNumber,
    students: optionalInt(payload.students),
    percentile: parsed && parsed.topPercent && parsed.cohort ? parsed : null,
    inviteCode: inviteCode || facts.inviteCode,
    inviteUrl,
  };
}
