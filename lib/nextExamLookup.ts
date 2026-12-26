import {schoolPath,schoolOfProfile} from '../src/lib/campus.js';
import { adminDb } from './firebaseAdmin.js';
import { pickNextExam, type ExamHint, type ExamOverrideHint, type PersonalExamHint } from '../src/lib/nextExam.js';

export async function lookupNextExam(uid: string) {
    const db = adminDb();
    const userSnap = await db.doc(`users/${uid}`).get();
    const user = userSnap.data() || {};
    const departmentId = typeof user.departmentId === 'string' ? user.departmentId.trim() : '';
    let exams: ExamHint[] = [];
    if (departmentId && !departmentId.includes('/')) {
        const timetableSnap = await db.doc(schoolPath(schoolOfProfile(user),`timetables/${departmentId}`)).get();
        const raw = timetableSnap.data()?.exams;
        if (Array.isArray(raw)) exams = raw as ExamHint[];
    }

    const [overridesSnap, personalSnap] = await Promise.all([
        db.collection(schoolPath(schoolOfProfile(user),`users/${uid}/timetable_overrides`)).get(),
        db.collection(schoolPath(schoolOfProfile(user),`users/${uid}/personal_timetable_events`)).get(),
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

    return pickNextExam({
        exams,
        overrides,
        personalExams,
        student: {
            level: typeof user.level === 'string' ? user.level : null,
            option: typeof user.option === 'string' ? user.option : null,
        },
    });
}
