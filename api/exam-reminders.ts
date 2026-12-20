import {levelKey} from '../src/lib/campus.js';
import {schoolPath,schoolOfProfile} from '../src/lib/campus.js';
import { createHash } from 'node:crypto';
import { bearerSecretOk, applyCors } from '../lib/http.js';
import { processDeletionRequests } from '../lib/accountDeletion.js';
import { adminDb, assertAdminRequest } from '../lib/firebaseAdmin.js';
import { sendPushToTokens } from '../lib/push.js';
import { isPremiumActive } from '../lib/premium.js';
import { refreshSocialProof } from '../lib/socialProof.js';
import { getActivityStats } from '../lib/activityStats.js';
import { markStudyPushDay, sendDueStudyPush, studyPushesAllowed } from '../lib/studyCampaigns.js';
import { pickNextExam } from '../src/lib/nextExam.js';

const APP_TIME_ZONE = 'Africa/Lagos';

function isAuthorizedCron(req: any) {
  const authHeader = String(req.headers?.authorization || '');
  return bearerSecretOk(authHeader, process.env.CRON_SECRET);
}

function getDateKeyInTimeZone(date = new Date(), timeZone = APP_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

function normalizeExamDateKey(rawDate: unknown) {
  if (typeof rawDate !== 'string') return '';
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return getDateKeyInTimeZone(parsed);
}

function normalizeLevelNumber(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = levelKey(String(value)).match(/(100|200|300|400|500)/);
  return match ? Number(match[1]) : null;
}

function getExamLevelNumbers(exam: any): number[] {
  const rawList: unknown[] = [];
  if (Array.isArray(exam?.levels)) rawList.push(...exam.levels);
  if (exam?.level) {
    rawList.push(...String(exam.level).split(/[,/&+]/));
  }
  const nums = rawList.map(normalizeLevelNumber).filter((n): n is number => n !== null);
  return [...new Set(nums)];
}

function normalizeOptionKey(value: unknown): string {
  if (typeof value !== 'string') return '';
  const stripped = value
    .replace(/^option\s*(?:\d+|[a-z])\s*[:.-]?\s*/i, '')
    .replace(/electricity/gi, 'electrical')
    .replace(/&/g, ' and ')
    .replace(/\//g, ' and ')
    .replace(/\btechnology\b/gi, '')
    .replace(/\beducation\b/gi, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!stripped || stripped === 'general' || stripped === 'all' || stripped === 'none' || stripped === '—' || stripped === '-') {
    return '';
  }
  if (stripped.includes('building') || stripped.includes('woodwork')) return 'ite_building_woodwork';
  if (stripped.includes('electrical') || stripped.includes('electronic')) return 'ite_electrical_electronics';
  if (stripped.includes('metalwork') || stripped.includes('automechanic') || stripped.includes('automobile') || stripped.includes('mechanical')) {
    return 'ite_metalwork_automechanics';
  }
  if (stripped.includes('plant science') || stripped.includes('botany') || stripped.includes('biotechnology')) {
    return 'bio_plant_botany';
  }
  if (stripped.includes('zoology') || stripped.includes('environmental biology')) {
    return 'bio_zoology_environmental';
  }
  if (stripped.includes('ceramic')) return 'faa_ceramic_design';
  if (stripped.includes('art history')) return 'faa_art_history';
  if (stripped === 'art' || value.toLowerCase().includes('art education')) return 'faa_art_education';
  if (stripped.includes('fashion')) return 'faa_fashion_design';
  if (stripped.includes('painting')) return 'faa_painting';
  if (stripped.includes('sculpture')) return 'faa_sculpture';
  if (stripped.includes('textile')) return 'faa_textile_design';
  if (stripped.includes('visual communication') || stripped.includes('graphics')) return 'faa_visual_communication';
  return stripped;
}

function getExamOptionKeys(exam: any): string[] {
  const rawOptions: string[] = [];
  if (Array.isArray(exam?.options) && exam.options.length > 0) {
    rawOptions.push(...exam.options);
  } else if (typeof exam?.option === 'string' && exam.option.trim()) {
    rawOptions.push(...exam.option.split(/\r?\n|;/));
  }
  const keys = rawOptions
    .map(line => line.trim())
    .filter(line => line && !/listed in 2\+|level differs from pdf|no time printed|ced day/i.test(line))
    .map(normalizeOptionKey)
    .filter(Boolean);
  return [...new Set(keys)];
}

export function examMatchesStudentForReminder(exam: any, user: any): boolean {
  if (!exam || exam.unassignedDepartment || exam.scope === 'unclassified') {
    return false;
  }

  const examLevels = getExamLevelNumbers(exam);
  const userLevel = normalizeLevelNumber(user?.level);
  if (userLevel && examLevels.length > 0 && !examLevels.includes(userLevel)) {
    return false;
  }

  const examOptionKeys = getExamOptionKeys(exam);
  if (examOptionKeys.length === 0) {
    // Department-wide exam
    return true;
  }

  const userOptionKey = normalizeOptionKey(user?.option);
  if (!userOptionKey) {
    return false;
  }

  return examOptionKeys.some(
    optKey => optKey === userOptionKey || optKey.includes(userOptionKey) || userOptionKey.includes(optKey)
  );
}

function formatExamLine(exam: any) {
  const code = String(exam?.courseCode || 'Course').trim();
  const title = String(exam?.title || '').trim();
  const time = String(exam?.time || exam?.startTime || '').trim();
  const endTime = String(exam?.endTime || '').trim();
  const venue = String(exam?.venue || '').trim();
  const timeRange = time && endTime ? `${time} - ${endTime}` : time;
  const base = `${code}${title ? ` (${title})` : ''}${timeRange ? ` at ${timeRange}` : ''}`;
  return venue ? `${base} [${venue}]` : base;
}

function getUserReminderDocId(dateKey: string, userId: string, exams: any[]) {
  const signature = exams
    .map(exam => `${exam?.courseCode || ''}:${exam?.title || ''}:${exam?.time || exam?.startTime || ''}:${exam?.endTime || ''}:${exam?.venue || ''}`)
    .sort()
    .join('|');
  const hash = createHash('sha256').update(`${dateKey}:${userId}:${signature}`).digest('hex').slice(0, 20);
  return `exam_${dateKey}_${userId}_${hash}`;
}

export default async function handler(req: any, res: any) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!isAuthorizedCron(req)) {
      await assertAdminRequest(req);
    }

    const deletionRequests = await processDeletionRequests();
    const db = adminDb();
    const requestedDate = req.query?.date || req.body?.date;
    const targetDateKey = normalizeExamDateKey(requestedDate) || getDateKeyInTimeZone();

    const campuses = await db.collection('schools').where('published','==',true).get();
    const schools = ['unn', ...campuses.docs.map(d=>d.id)];
    async function load(kind:string) {
      const snaps = await Promise.all(schools.map(id=>db.collection(schoolPath(id,kind)).get()));
      return {docs:snaps.flatMap(snap=>snap.docs)};
    }
    const [timetablesSnap,deptsSnap] = await Promise.all([load('timetables'),load('departments')]);

    const departmentNameMap: Record<string, string> = {};
    deptsSnap.docs.forEach(docSnap => {
      const data = docSnap.data() || {};
      departmentNameMap[docSnap.id] = data.name || data.code || docSnap.id;
    });

    const departmentAllExams: Record<string, any[]> = {};

    timetablesSnap.docs.forEach(docSnap => {
      const data = docSnap.data() || {};
      const departmentId = data.departmentId || docSnap.id;
      const exams = Array.isArray(data.exams) ? data.exams : [];
      if (exams.length > 0) {
        departmentAllExams[departmentId] = exams;
      }
    });

    const usersSnap = await db.collection('users').get();
    let notificationsCreated = 0;
    let pushTokensTargeted = 0;
    let pushSuccessCount = 0;
    let skippedAlreadySent = 0;
    const matchedDepartments = new Set<string>();

    for (const userDoc of usersSnap.docs) {
      const userData = userDoc.data() || {};
      const deptId = userData.departmentId;
      const premium = isPremiumActive(userData);
      if (!deptId || !premium) {
        await sendDueStudyPush(userDoc.id, userData, null);
        continue;
      }

      const deptExams = departmentAllExams[deptId] || [];

      // Load student's personal overrides and personal exams so reminders respect personal customizations
      const [overridesSnap, personalEventsSnap] = await Promise.all([
        db.collection(schoolPath(schoolOfProfile(userData),`users/${userDoc.id}/timetable_overrides`)).get(),
        db.collection(schoolPath(schoolOfProfile(userData),`users/${userDoc.id}/personal_timetable_events`)).get(),
      ]);

      const overridesByKey: Record<string, any> = {};
      overridesSnap.docs.forEach(d => {
        const data = d.data();
        const key = data.examKey || d.id;
        overridesByKey[key] = data;
      });

      const effectiveTodayExams: any[] = [];

      deptExams.forEach((exam, idx) => {
        if (!examMatchesStudentForReminder(exam, userData)) return;
        const examKey =
          exam.id ||
          `${String(exam.courseCode || '').trim().toUpperCase()}__${exam.date || ''}__${exam.time || ''}`.replace(
            /[^a-zA-Z0-9_-]/g,
            '_'
          ) ||
          `EXAM_${idx}`;
        const override = overridesByKey[examKey];
        if (override?.hidden) return;

        const effectiveDate = normalizeExamDateKey(override?.customDate || exam.date);
        if (effectiveDate !== targetDateKey) return;

        effectiveTodayExams.push({
          ...exam,
          title: override?.customTitle || exam.title,
          date: effectiveDate,
          time: override?.customTime || exam.time,
          endTime: override?.customEndTime !== undefined ? override.customEndTime : exam.endTime,
          venue: override?.customVenue !== undefined ? override.customVenue : exam.venue,
        });
      });

      personalEventsSnap.docs.forEach(d => {
        const evt = d.data();
        if (evt.category !== 'exam') return;
        if (normalizeExamDateKey(evt.date) !== targetDateKey) return;
        effectiveTodayExams.push({
          courseCode: evt.courseCode || 'EXAM',
          title: evt.title,
          date: targetDateKey,
          time: evt.startTime || '09:00',
          endTime: evt.endTime,
          venue: evt.venue,
        });
      });

      if (effectiveTodayExams.length === 0) {
        const personalExams = personalEventsSnap.docs.map((d) => d.data());
        const nextExam = pickNextExam({
          now: new Date(),
          student: { level: userData.level, option: userData.option },
          exams: deptExams,
          overrides: Object.values(overridesByKey),
          personalExams,
        });
        await sendDueStudyPush(userDoc.id, userData, nextExam);
        continue;
      }

      // Sort chronologically by start time
      effectiveTodayExams.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      matchedDepartments.add(deptId);

      const reminderId = getUserReminderDocId(targetDateKey, userDoc.id, effectiveTodayExams);
      const reminderRef = db.collection('exam_reminders').doc(reminderId);
      const existingReminder = await reminderRef.get();
      if (existingReminder.exists) {
        skippedAlreadySent += 1;
        continue;
      }

      const userSummary = effectiveTodayExams.map(formatExamLine).join(', ');
      const userTitle =
        effectiveTodayExams.length === 1
          ? `Exam Reminder: ${effectiveTodayExams[0].courseCode || 'Today'}`
          : `Exam Reminder: ${effectiveTodayExams.length} Papers Today`;
      const userBody = `Scheduled for today (${targetDateKey}): ${userSummary}. Good luck with your paper!`;
      const deptName = departmentNameMap[deptId] || deptId;

      await db.collection(schoolPath(schoolOfProfile(userData),'notifications')).add({
        title: userTitle,
        body: userBody,
        message: userBody,
        type: 'alert',
        target: 'user',
        targetId: userDoc.id,
        targetName: deptName,
        source: 'exam_reminder',
        examDate: targetDateKey,
        createdAt: new Date(),
      });
      notificationsCreated += 1;

      let userPushSuccess = 0;
      let userTokensCount = 0;

      if (studyPushesAllowed(userData)) {
        const userTokens = Array.isArray(userData.fcmTokens)
          ? userData.fcmTokens.filter((token: unknown): token is string => typeof token === 'string' && token.length > 0)
          : [];
        const uniqueTokens = Array.from(new Set(userTokens));
        userTokensCount = uniqueTokens.length;

        if (uniqueTokens.length > 0) {
          pushTokensTargeted += uniqueTokens.length;
          try {
            const pushResult = await sendPushToTokens(
              uniqueTokens,
              userTitle,
              userBody,
              {
                type: 'alert',
                target: 'user',
                targetId: userDoc.id,
                departmentId: deptId,
                examDate: targetDateKey,
              }
            );

            userPushSuccess = pushResult.successCount;
            pushSuccessCount += pushResult.successCount;
            if (pushResult.successCount > 0) {
              await markStudyPushDay(userDoc.id);
              userData.lastStudyPushOn = getDateKeyInTimeZone();
            }

            if (pushResult.invalidTokens && pushResult.invalidTokens.length > 0) {
              const validTokens = (userData.fcmTokens || []).filter((token: string) => !pushResult.invalidTokens.includes(token));
              await db.collection('users').doc(userDoc.id).update({ fcmTokens: validTokens });
            }
          } catch (pushErr) {
            console.error(`[Exam Reminders] Push delivery failed for user ${userDoc.id}:`, pushErr);
          }
        }
      }

      if (userPushSuccess < 1) {
        const personalExams = personalEventsSnap.docs.map((d) => d.data());
        await sendDueStudyPush(userDoc.id, userData, pickNextExam({
          now: new Date(),
          student: { level: userData.level, option: userData.option },
          exams: deptExams,
          overrides: Object.values(overridesByKey),
          personalExams,
        }));
      }

      await reminderRef.set({
        date: targetDateKey,
        userId: userDoc.id,
        departmentId: deptId,
        departmentName: deptName,
        title: userTitle,
        body: userBody,
        examsCount: effectiveTodayExams.length,
        tokensTargeted: userTokensCount,
        pushSuccessCount: userPushSuccess,
        sentAt: new Date(),
      });
    }

    try {
      await refreshSocialProof();
    } catch (proofError) {
      console.error('[Exam Reminders] Social proof refresh failed:', proofError);
    }

    try {
      await getActivityStats(true);
    } catch (activityError) {
      console.error('[Exam Reminders] Activity rollup failed:', activityError);
    }

    return res.status(200).json({
      success: true,
      date: targetDateKey,
      departmentsMatched: matchedDepartments.size,
      notificationsCreated,
      skippedAlreadySent,
      pushTokensTargeted,
      pushSuccessCount,
      deletionRequests,
    });
  } catch (error: any) {
    console.error('[Exam Reminders] Error:', error);
    return res.status(error?.statusCode || 500).json({
      error: error?.statusCode ? error.message : 'Internal Server Error',
    });
  }
}
