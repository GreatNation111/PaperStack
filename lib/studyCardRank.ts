import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore';
import { schoolOfProfile, schoolPath } from '../src/lib/campus.js';
import { adminDb } from './firebaseAdmin.js';
import { ensureReferralCode } from './referralGrant.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';
import {
  currentSemester,
  currentStreak,
  dayFromUsage,
  inSemester,
  lagosDayKey,
  percentileFromScores,
  studyScore,
} from '../src/lib/studyCard.js';

function positive(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function countOf(query: Query): Promise<number> {
  const snap = await query.count().get();
  return snap.data().count;
}

const EMPTY_COUNTS = {
  papersSemester: 0,
  papersAll: 0,
  downloadsSemester: 0,
  downloadsAll: 0,
  bookmarksSemester: 0,
  bookmarksAll: 0,
  stackySemester: 0,
  stackyAll: 0,
  coursesSemester: 0,
  coursesAll: 0,
  activeDaysSemester: 0,
  streak: 0,
};

export async function buildStudyCardPayload(uid: string, refresh: boolean) {
  const db = adminDb();
  const userRef = db.doc(`users/${uid}`);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    return {
      ...EMPTY_COUNTS,
      memberNumber: null,
      students: null,
      percentile: null,
      inviteCode: '',
      inviteUrl: getPublicAppUrl(),
      limited: false,
    };
  }

  let inviteCode = '';
  let inviteUrl = getPublicAppUrl();
  try {
    const invite = await ensureReferralCode(uid);
    inviteCode = invite.code;
    inviteUrl = `${getPublicAppUrl()}/signup?ref=${invite.code}`;
  } catch (error) {
    console.error('Study card invite skipped:', error);
  }

  const storedMember = positive(userSnap.data()?.memberNumber);
  if (!refresh) {
    return {
      ...EMPTY_COUNTS,
      memberNumber: storedMember,
      students: null,
      percentile: null,
      inviteCode,
      inviteUrl,
      limited: true,
    };
  }

  const semester = currentSemester();
  const today = lagosDayKey();
  const start = Timestamp.fromDate(new Date(`${semester.startKey}T00:00:00+01:00`));
  const end = Timestamp.fromDate(new Date(`${semester.endKey}T23:59:59+01:00`));
  const school = schoolOfProfile(userSnap.data());
  const personal = (kind: string) => db.collection(schoolPath(school,`users/${uid}/${kind}`));
  const opened = personal('opened_papers');
  const downloads = personal('downloaded_papers');
  const bookmarks = personal('bookmarks');
  const courses = personal('recent_courses');

  const safe = async (run: () => Promise<number>) => {
    try {
      return await run();
    } catch (error) {
      console.error('Study card count skipped:', error);
      return 0;
    }
  };

  const [papersSemester, papersAll, downloadsSemester, downloadsAll, bookmarksSemester, bookmarksAll, coursesSemester, coursesAll] = await Promise.all([
    safe(() => countOf(opened.where('semesterKey', '==', semester.key))),
    safe(() => countOf(opened)),
    safe(() => countOf(downloads.where('downloadedAt', '>=', start).where('downloadedAt', '<=', end))),
    safe(() => countOf(downloads)),
    safe(() => countOf(bookmarks.where('savedAt', '>=', start).where('savedAt', '<=', end))),
    safe(() => countOf(bookmarks)),
    safe(() => countOf(courses.where('viewedAt', '>=', start).where('viewedAt', '<=', end))),
    safe(() => countOf(courses)),
  ]);

  let stackySemester = 0;
  let stackyAll = 0;
  try {
    const usage = await db.collection('ai_usage').where('uid', '==', uid).select('used', 'day').get();
    usage.forEach((item) => {
      const used = Math.max(0, Math.round(Number(item.data().used) || 0));
      stackyAll += used;
      const day = dayFromUsage(item.id, item.data().day);
      if (day && inSemester(day, semester)) stackySemester += used;
    });
  } catch (error) {
    console.error('Study card Stacky count skipped:', error);
  }

  let dayKeys: string[] = [];
  try {
    const days = await db.collection(`users/${uid}/study_days`).get();
    dayKeys = days.docs.map((item) => item.id).filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(id));
  } catch (error) {
    console.error('Study card days skipped:', error);
  }
  const activeDaysSemester = dayKeys.filter((day) => inSemester(day, semester) && day <= today).length;
  const streak = currentStreak(dayKeys, today);

  let memberNumber = storedMember;
  let students: number | null = null;
  try {
    students = await countOf(db.collection('users').where('createdAt', '>', Timestamp.fromMillis(1)));
    if (!memberNumber) {
      const createdAt = userSnap.data()?.createdAt;
      if (createdAt) {
        const before = await countOf(db.collection('users').where('createdAt', '<', createdAt));
        memberNumber = before + 1;
        await userRef.set({ memberNumber }, { merge: true });
      }
    }
  } catch (error) {
    console.error('Study card member number skipped:', error);
  }

  const departmentId = String(userSnap.data()?.departmentId || '').trim();
  const ranked = departmentId && departmentId !== 'General' && !departmentId.includes('/') && departmentId.length <= 80;
  const score = studyScore({
    papers: papersSemester,
    downloads: downloadsSemester,
    stacky: stackySemester,
    activeDays: activeDaysSemester,
    bookmarks: bookmarksSemester,
  });
  let percentile: { topPercent: number; cohort: number } | null = null;
  try {
    const rankRef = db.doc(`study_ranks/${uid}`);
    if (!ranked) {
      await rankRef.delete().catch(() => undefined);
    } else {
      await rankRef.set({
        departmentId,
        semesterKey: semester.key,
        score,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const base = db.collection('study_ranks')
        .where('departmentId', '==', departmentId)
        .where('semesterKey', '==', semester.key);
      const cohort = await countOf(base);
      const higher = await countOf(base.where('score', '>', score));
      percentile = percentileFromScores(higher, cohort);
    }
  } catch (error) {
    console.error('Study card percentile skipped:', error);
    percentile = null;
  }

  return {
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
    activeDaysSemester,
    streak,
    memberNumber,
    students: students && students > 0 ? students : null,
    percentile,
    inviteCode,
    inviteUrl,
    limited: false,
  };
}
