import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../lib/firebaseAdmin.js';
import { runAutoRenewals } from '../lib/autoRenew.js';
import { isPremiumActive } from '../lib/premium.js';
import { sendPushToTokens } from '../lib/push.js';

type Exam = {
    courseCode?: string;
    title?: string;
    date?: string;
    time?: string;
    level?: string;
};

function todayKey(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

function examMatchesLevel(exam: Exam, userLevel?: string): boolean {
    if (!exam.level || exam.level === 'all') return true;
    if (!userLevel) return true;
    return exam.level === userLevel;
}

function formatTime(time?: string): string {
    if (!time) return '';
    const [hourStr, minuteStr] = time.split(':');
    const hour = Number(hourStr);
    const minute = Number(minuteStr || 0);
    if (Number.isNaN(hour)) return time;
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = ((hour + 11) % 12) + 1;
    return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
}

function isAuthorized(req: { headers?: Record<string, unknown> }): boolean {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return process.env.NODE_ENV !== 'production';

    const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
    return authHeader === `Bearer ${cronSecret}`;
}

function buildReminderCopy(exams: Exam[]) {
    const labeled = exams.map((exam) => {
        const code = exam.courseCode || 'Exam';
        const time = formatTime(exam.time);
        return time ? `${code} at ${time}` : code;
    });

    if (labeled.length === 1) {
        const exam = exams[0];
        const title = exam.title ? `${exam.courseCode}: ${exam.title}` : (exam.courseCode || 'Exam day');
        return {
            title: `${exam.courseCode || 'Exam'} is today`,
            body: exam.time
                ? `You have ${title} today at ${formatTime(exam.time)}. Good luck!`
                : `You have ${title} today. Open your timetable for details.`,
        };
    }

    return {
        title: `You have ${labeled.length} exams today`,
        body: `${labeled.join(', ')}. Open your timetable for the full schedule.`,
    };
}

export default async function handler(req: any, res: any) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    if (!isAuthorized(req)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        const dryRun = ['1', 'true', 'yes'].includes(
            String(req.query?.dryRun ?? req.body?.dryRun ?? '').toLowerCase()
        );
        const today = todayKey();
        const db = adminDb();
        const timetablesSnap = await db.collection('timetables').get();

        let departmentsNotified = 0;
        let usersNotified = 0;
        let pushesSent = 0;
        const departmentSummaries: Array<{ departmentId: string; examCount: number; courseCodes: string[] }> = [];

        for (const timetableDoc of timetablesSnap.docs) {
            const departmentId = timetableDoc.id;
            const exams = ((timetableDoc.data()?.exams || []) as Exam[])
                .filter((exam) => (exam.date || '').slice(0, 10) === today)
                .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

            if (!exams.length) continue;
            departmentsNotified += 1;
            departmentSummaries.push({
                departmentId,
                examCount: exams.length,
                courseCodes: exams.map((exam) => exam.courseCode || 'Exam'),
            });

            if (!dryRun) {
                const inAppRef = db.doc(`exam_reminders/${departmentId}_${today}_inapp`);
                const inAppSnap = await inAppRef.get();
                if (!inAppSnap.exists) {
                    await db.collection('notifications').add({
                        title: 'Exam day',
                        body: 'You have an exam today. Open your timetable for course, time, and details.',
                        type: 'alert',
                        target: 'department',
                        targetId: departmentId,
                        createdAt: FieldValue.serverTimestamp(),
                        source: 'exam-reminder',
                        status: 'sent',
                    });
                    await inAppRef.set({
                        departmentId,
                        date: today,
                        createdAt: FieldValue.serverTimestamp(),
                        kind: 'inapp',
                    });
                }
            }

            const usersSnap = await db.collection('users').where('departmentId', '==', departmentId).get();

            for (const userDoc of usersSnap.docs) {
                const user = userDoc.data() as {
                    isPremium?: boolean;
                    premiumExpiresAt?: { toDate?: () => Date };
                    level?: string;
                    fcmTokens?: string[];
                    notificationSettings?: { pushEnabled?: boolean };
                };

                if (!isPremiumActive(user)) continue;
                if (user.notificationSettings?.pushEnabled === false) continue;

                const userExams = exams.filter((exam) => examMatchesLevel(exam, user.level));
                if (!userExams.length) continue;

                const reminderRef = db.doc(`exam_reminders/${userDoc.id}_${today}`);
                const alreadySent = await reminderRef.get();
                if (alreadySent.exists) continue;

                const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens : [];
                const copy = buildReminderCopy(userExams);
                let pushResult = { successCount: 0, failureCount: 0, tokenCount: 0 };

                if (!dryRun && tokens.length) {
                    pushResult = await sendPushToTokens(tokens, copy.title, copy.body, {
                        target: 'department',
                        targetId: departmentId,
                        route: '/timetable',
                        kind: 'exam-reminder',
                    });
                    pushesSent += pushResult.successCount;
                }

                if (!dryRun) {
                    await reminderRef.set({
                        userId: userDoc.id,
                        departmentId,
                        date: today,
                        examCount: userExams.length,
                        title: copy.title,
                        body: copy.body,
                        push: pushResult,
                        createdAt: FieldValue.serverTimestamp(),
                    });
                }
                usersNotified += 1;
            }
        }

        const autoRenew = await runAutoRenewals(dryRun);

        return res.status(200).json({
            success: true,
            dryRun,
            date: today,
            departmentsNotified,
            usersNotified,
            pushesSent: dryRun ? 0 : pushesSent,
            departmentSummaries,
            autoRenew,
        });
    } catch (error: any) {
        console.error('Exam reminder error:', error);
        return res.status(500).json({ error: 'Failed to send exam reminders', details: error.message });
    }
}
