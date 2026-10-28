import { createHash } from 'node:crypto';
import { adminDb, adminMessaging, assertAdminRequest } from '../lib/firebaseAdmin.js';
import { isPremiumActive } from '../lib/premium.js';

const APP_TIME_ZONE = 'Africa/Lagos';

function isAuthorizedCron(req: any) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = String(req.headers?.authorization || '');
  return Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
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

function normalizeLevel(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const match = String(value).toUpperCase().match(/(100|200|300|400|500)/);
  return match ? `${match[1]}L` : String(value).trim().toUpperCase();
}

function normalizeOptionTokens(value: unknown): string {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/^option\s*\d+\s*[:.-]?\s*/i, '')
    .replace(/&/g, ' and ')
    .replace(/\//g, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned || cleaned === 'general' || cleaned === 'all') return '';
  if (cleaned.includes('auto') || cleaned.includes('mech')) return 'automobile_mechanical';
  if (cleaned.includes('elect')) return 'electrical_electronics';
  if (cleaned.includes('build') || cleaned.includes('wood')) return 'building_woodwork';
  return cleaned.replace(/\s+/g, '_');
}

function examMatchesStudent(exam: any, user: any) {
  const examLevel = normalizeLevel(exam?.level);
  const userLevel = normalizeLevel(user?.level);
  if (examLevel && userLevel && examLevel !== userLevel) {
    return false;
  }

  const examOption = normalizeOptionTokens(exam?.option);
  const userOption = normalizeOptionTokens(user?.option);
  if (examOption && userOption && examOption !== userOption) {
    return false;
  }

  return true;
}

function formatExamLine(exam: any) {
  const code = String(exam?.courseCode || 'Course').trim();
  const title = String(exam?.title || '').trim();
  const time = String(exam?.time || '').trim();
  const endTime = String(exam?.endTime || '').trim();
  const venue = String(exam?.venue || '').trim();
  const timeRange = time && endTime ? `${time} - ${endTime}` : time;
  const base = `${code}${title ? ` (${title})` : ''}${timeRange ? ` at ${timeRange}` : ''}`;
  return venue ? `${base} [${venue}]` : base;
}

function getReminderDocId(dateKey: string, departmentId: string, exams: any[]) {
  const signature = exams
    .map(exam => `${exam?.courseCode || ''}:${exam?.title || ''}:${exam?.time || ''}:${exam?.endTime || ''}:${exam?.level || ''}`)
    .sort()
    .join('|');
  const hash = createHash('sha256').update(`${dateKey}:${departmentId}:${signature}`).digest('hex').slice(0, 20);
  return `exam_${dateKey}_${departmentId}_${hash}`;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!isAuthorizedCron(req)) {
      await assertAdminRequest(req);
    }

    const db = adminDb();
    const messaging = adminMessaging();
    const requestedDate = req.query?.date || req.body?.date;
    const targetDateKey = normalizeExamDateKey(requestedDate) || getDateKeyInTimeZone();

    const timetablesSnap = await db.collection('timetables').get();
    const departmentExams: Record<string, any[]> = {};

    timetablesSnap.docs.forEach(docSnap => {
      const data = docSnap.data() || {};
      const departmentId = data.departmentId || docSnap.id;
      const exams = Array.isArray(data.exams) ? data.exams : [];
      const matching = exams.filter(exam => normalizeExamDateKey(exam?.date) === targetDateKey);
      if (matching.length > 0) {
        departmentExams[departmentId] = matching;
      }
    });

    const departmentIds = Object.keys(departmentExams);
    if (departmentIds.length === 0) {
      return res.status(200).json({
        success: true,
        date: targetDateKey,
        departmentsMatched: 0,
        notificationsCreated: 0,
        pushTokensTargeted: 0,
        pushSuccessCount: 0,
      });
    }

    const usersSnap = await db.collection('users').get();
    const usersByDepartment: Record<string, Array<{ id: string; data: any }>> = {};
    usersSnap.docs.forEach(docSnap => {
      const data = docSnap.data() || {};
      const deptId = data.departmentId;
      if (!deptId || !departmentExams[deptId] || !isPremiumActive(data)) return;
      if (!usersByDepartment[deptId]) usersByDepartment[deptId] = [];
      usersByDepartment[deptId].push({ id: docSnap.id, data });
    });

    let notificationsCreated = 0;
    let pushTokensTargeted = 0;
    let pushSuccessCount = 0;
    let skippedAlreadySent = 0;

    for (const departmentId of departmentIds) {
      const exams = departmentExams[departmentId];
      const reminderId = getReminderDocId(targetDateKey, departmentId, exams);
      const reminderRef = db.collection('exam_reminders').doc(reminderId);
      const existingReminder = await reminderRef.get();

      if (existingReminder.exists) {
        skippedAlreadySent += 1;
        continue;
      }

      const examSummary = exams.map(formatExamLine).join(', ');
      const title = exams.length === 1
        ? `Exam Reminder: ${exams[0].courseCode || 'Today'}`
        : `Exam Reminder: ${exams.length} Papers Today`;
      const body = `Scheduled for today (${targetDateKey}): ${examSummary}. Good luck with your paper!`;

      const deptUsers = usersByDepartment[departmentId] || [];
      let departmentTokensTargeted = 0;
      let departmentPushSuccess = 0;
      const cleanupPromises: Promise<any>[] = [];

      for (const userEntry of deptUsers) {
        const userExams = exams.filter(exam => examMatchesStudent(exam, userEntry.data));
        if (userExams.length === 0) continue;

        const userSummary = userExams.map(formatExamLine).join(', ');
        const userTitle = userExams.length === 1
          ? `Exam Reminder: ${userExams[0].courseCode || 'Today'}`
          : `Exam Reminder: ${userExams.length} Papers Today`;
        const userBody = `Scheduled for today (${targetDateKey}): ${userSummary}. Good luck with your paper!`;

        await db.collection('notifications').add({
          title: userTitle,
          body: userBody,
          message: userBody,
          type: 'alert',
          target: 'user',
          targetId: userEntry.id,
          source: 'exam_reminder',
          examDate: targetDateKey,
          createdAt: new Date(),
        });
        notificationsCreated += 1;

        if (userEntry.data?.notificationSettings?.pushEnabled === false) continue;
        const userTokens = Array.isArray(userEntry.data.fcmTokens)
          ? userEntry.data.fcmTokens.filter((token: unknown): token is string => typeof token === 'string' && token.length > 0)
          : [];
        if (userTokens.length === 0) continue;

        const uniqueTokens = Array.from(new Set(userTokens));
        pushTokensTargeted += uniqueTokens.length;
        departmentTokensTargeted += uniqueTokens.length;

        const response = await messaging.sendEachForMulticast({
          notification: { title: userTitle, body: userBody },
          data: {
            type: 'alert',
            target: 'user',
            targetId: userEntry.id,
            examDate: targetDateKey,
            click_action: 'FLUTTER_NOTIFICATION_CLICK',
          },
          tokens: uniqueTokens,
        });

        pushSuccessCount += response.successCount;
        departmentPushSuccess += response.successCount;

        const invalidTokens: string[] = [];
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const errorCode = resp.error?.code;
            if (
              errorCode === 'messaging/invalid-registration-token' ||
              errorCode === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push(uniqueTokens[idx]);
            }
          }
        });

        if (invalidTokens.length > 0) {
          const validTokens = (userEntry.data.fcmTokens || []).filter((token: string) => !invalidTokens.includes(token));
          cleanupPromises.push(db.collection('users').doc(userEntry.id).update({ fcmTokens: validTokens }));
        }
      }

      if (cleanupPromises.length > 0) {
        await Promise.all(cleanupPromises);
      }

      await reminderRef.set({
        date: targetDateKey,
        departmentId,
        title,
        body,
        examsCount: exams.length,
        tokensTargeted: departmentTokensTargeted,
        pushSuccessCount: departmentPushSuccess,
        sentAt: new Date(),
      });
    }

    return res.status(200).json({
      success: true,
      date: targetDateKey,
      departmentsMatched: departmentIds.length,
      notificationsCreated,
      skippedAlreadySent,
      pushTokensTargeted,
      pushSuccessCount,
    });
  } catch (error: any) {
    console.error('[Exam Reminders] Error:', error);
    return res.status(error?.statusCode || 500).json({
      error: error?.statusCode ? error.message : 'Internal Server Error',
    });
  }
}
