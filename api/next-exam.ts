import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { pickNextExam, type ExamHint, type ExamOverrideHint, type PersonalExamHint } from '../src/lib/nextExam.js';

export default async function handler(req: any, res: any) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers?.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
        if (!token) {
            return res.status(401).json({ error: 'Please sign in.' });
        }

        const decoded = await verifyActiveIdToken(token);
        const db = adminDb();
        const userSnap = await db.doc(`users/${decoded.uid}`).get();
        const user = userSnap.data() || {};
        const departmentId = typeof user.departmentId === 'string' ? user.departmentId.trim() : '';
        let exams: ExamHint[] = [];
        if (departmentId && !departmentId.includes('/')) {
            const timetableSnap = await db.doc(`timetables/${departmentId}`).get();
            const raw = timetableSnap.data()?.exams;
            if (Array.isArray(raw)) exams = raw as ExamHint[];
        }

        const [overridesSnap, personalSnap] = await Promise.all([
            db.collection('users').doc(decoded.uid).collection('timetable_overrides').get(),
            db.collection('users').doc(decoded.uid).collection('personal_timetable_events').get(),
        ]);
        const overrides: ExamOverrideHint[] = overridesSnap.docs.map((item) => {
            const data = item.data() || {};
            return {
                examKey: typeof data.examKey === 'string' ? data.examKey : item.id,
                courseCode: data.courseCode,
                customDate: data.customDate,
                hidden: data.hidden === true,
                baseOfficialDate: data.baseOfficialDate,
            };
        });
        const personalExams: PersonalExamHint[] = personalSnap.docs.map((item) => {
            const data = item.data() || {};
            return {
                category: data.category,
                courseCode: data.courseCode,
                date: data.date,
            };
        });

        const next = pickNextExam({
            exams,
            overrides,
            personalExams,
            student: {
                level: typeof user.level === 'string' ? user.level : null,
                option: typeof user.option === 'string' ? user.option : null,
            },
        });

        return res.status(200).json({
            courseCode: next?.courseCode ?? null,
            daysAway: next?.daysAway ?? null,
        });
    } catch (error: any) {
        console.error('Next exam lookup error:', error);
        if (error.code === 'auth/email-not-verified') {
            return res.status(403).json({ error: 'Please verify your email.' });
        }
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message || 'Could not check your timetable.' });
        }
        return res.status(500).json({ error: 'Could not check your timetable.' });
    }
}
