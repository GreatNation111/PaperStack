import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { runAutoRenewals } from '../lib/autoRenew.js';
import { isPremiumActive } from '../lib/premium.js';
import { sendPushToTokens } from '../lib/push.js';

type Exam = {
    courseCode?: string;
    title?: string;
    date?: string;
    time?: string;
    endTime?: string;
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

async function isAuthorized(req: { headers?: Record<string, unknown> }): Promise<boolean> {
    const headers = req.headers || {};
    const authHeader = String(headers.authorization || headers.Authorization || '');
    const userAgent = String(headers['user-agent'] || headers['User-Agent'] || '');
    const vercelCron = String(headers['x-vercel-cron'] || headers['X-Vercel-Cron'] || '');
    const cronSecret = process.env.CRON_SECRET;

    if (vercelCron === '1' || userAgent.toLowerCase().includes('vercel-cron')) {
        return true;
    }

    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
        return true;
    }

    if (authHeader.startsWith('Bearer ')) {
        try {
            const decoded = await verifyActiveIdToken(authHeader.slice(7));
            const adminSnap = await adminDb().doc(`admins/${decoded.uid}`).get();
            if (adminSnap.exists) return true;
        } catch (error) {
            console.warn('Exam reminder admin auth failed:', (error as Error).message);
        }
    }

    if (!cronSecret && process.env.NODE_ENV !== 'production') {
        return true;
    }

    return false;
}

function buildReminderCopy(exams: Exam[]) {
    const labeled = exams.map((exam) => {
        const code = exam.courseCode || 'Exam';
        const start = formatTime(exam.time);
        const end = formatTime(exam.endTime);
        const when = start && end ? `${start}–${end}` : start;
        return when ? `${code} at ${when}` : code;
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
    console.log('Exam reminders invoked', {
        method: req.method,
        hasAuth: Boolean(req.headers?.authorization || req.headers?.Authorization),
        userAgent: req.headers?.['user-agent'] || req.headers?.['User-Agent'] || '',
    });

    if (req.method !== 'GET' && req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    if (!(await isAuthorized(req))) {
        console.warn('Exam reminders unauthorized');
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const dryRun = ['1', 'true', 'yes'].includes(
        String(req.query?.dryRun ?? req.body?.dryRun ?? '').toLowerCase()
    );
    const force = ['1', 'true', 'yes'].includes(
        String(req.query?.force ?? req.body?.force ?? '').toLowerCase()
    );
    const today = todayKey();
    const db = adminDb();

    try {
        const timetablesSnap = await db.collection('timetables').get();

        let departmentsNotified = 0;
        let usersNotified = 0;
        let pushesSent = 0;
        const departmentSummaries: Array<{ departmentId: string; examCount: number; courseCodes: string[] }> = [];
        const examDates = new Set<string>();

        for (const timetableDoc of timetablesSnap.docs) {
            const departmentId = timetableDoc.id;
            const allExams = (timetableDoc.data()?.exams || []) as Exam[];
            for (const exam of allExams) {
                const key = (exam.date || '').slice(0, 10);
                if (key) examDates.add(key);
            }
            const exams = allExams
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
                if (force || !inAppSnap.exists) {
                    const copy = buildReminderCopy(exams);
                    await db.collection('notifications').add({
                        title: copy.title,
                        body: copy.body,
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
                        force,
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
                if (!force && alreadySent.exists) continue;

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
        const result = {
            success: true,
            dryRun,
            force,
            date: today,
            timetableCount: timetablesSnap.size,
            examDates: [...examDates].sort(),
            departmentsNotified,
            usersNotified,
            pushesSent: dryRun ? 0 : pushesSent,
            departmentSummaries,
            autoRenew,
            ranAt: new Date().toISOString(),
        };

        await db.doc('config/examReminders').set({
            ...result,
            lastRunAt: FieldValue.serverTimestamp(),
        }, { merge: true });

        console.log('Exam reminders finished', result);
        return res.status(200).json(result);
    } catch (error: any) {
        console.error('Exam reminder error:', error);
        try {
            await db.doc('config/examReminders').set({
                success: false,
                date: today,
                error: error.message,
                lastRunAt: FieldValue.serverTimestamp(),
            }, { merge: true });
        } catch (writeError) {
            console.error('Could not write exam reminder status:', writeError);
        }
        return res.status(500).json({ error: 'Failed to send exam reminders', details: error.message });
    }
}
