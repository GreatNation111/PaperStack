import { examAppliesToStudent, stackyDayKey, type ExamDateHint, type StudentExamProfile } from './pricingPlans.js';

export interface ExamHint extends ExamDateHint {
    id?: string | null;
    courseCode?: string | null;
}

export interface ExamOverrideHint {
    examKey?: string | null;
    courseCode?: string | null;
    customDate?: string | null;
    hidden?: boolean | null;
    baseOfficialDate?: string | null;
}

export interface PersonalExamHint {
    category?: string | null;
    courseCode?: string | null;
    date?: string | null;
}

export interface NextExam {
    courseCode: string;
    daysAway: number;
}

function compactCode(value?: string | null): string {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
}

export function displayCourseCode(code: string): string {
    const cleaned = String(code || '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!cleaned) return '';
    if (/\s/.test(cleaned)) return cleaned;
    return cleaned.replace(/^([A-Z]{2,})(\d)/, '$1 $2');
}

function dateKey(value?: string | null): string | null {
    const match = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
}

export function calendarDaysUntil(date: string, now = new Date()): number | null {
    const target = dateKey(date);
    if (!target) return null;
    const today = stackyDayKey(now);
    const [ay, am, ad] = today.split('-').map(Number);
    const [by, bm, bd] = target.split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

function findOverride(exam: ExamHint, overrides: ExamOverrideHint[]): ExamOverrideHint | null {
    const id = String(exam.id || '').trim();
    if (id) {
        const byId = overrides.find((item) => String(item.examKey || '').trim() === id);
        if (byId) return byId;
    }
    const code = compactCode(exam.courseCode);
    const officialDate = dateKey(exam.date);
    if (!code) return null;
    const sameCode = overrides.filter((item) => compactCode(item.courseCode) === code);
    if (officialDate) {
        const dated = sameCode.find((item) => dateKey(item.baseOfficialDate) === officialDate);
        if (dated) return dated;
    }
    return sameCode.length === 1 ? sameCode[0] : null;
}

function consider(
    candidates: NextExam[],
    courseCode: string | null | undefined,
    date: string | null | undefined,
    now: Date,
) {
    const code = displayCourseCode(courseCode || '');
    const daysAway = date ? calendarDaysUntil(date, now) : null;
    if (!code || daysAway === null || daysAway < 0) return;
    candidates.push({ courseCode: code, daysAway });
}

/** The student's next paper. Official exams are filtered to their level and option. */
export function pickNextExam(input: {
    exams?: ExamHint[] | null;
    overrides?: ExamOverrideHint[] | null;
    personalExams?: PersonalExamHint[] | null;
    student?: StudentExamProfile | null;
    now?: Date;
}): NextExam | null {
    const now = input.now || new Date();
    const overrides = Array.isArray(input.overrides) ? input.overrides : [];
    const candidates: NextExam[] = [];

    for (const exam of input.exams || []) {
        if (!exam || !examAppliesToStudent(exam, input.student)) continue;
        const override = findOverride(exam, overrides);
        if (override?.hidden) continue;
        consider(candidates, exam.courseCode, dateKey(override?.customDate) || exam.date, now);
    }

    for (const event of input.personalExams || []) {
        if (!event || event.category !== 'exam') continue;
        consider(candidates, event.courseCode, event.date, now);
    }

    candidates.sort((a, b) => a.daysAway - b.daysAway || a.courseCode.localeCompare(b.courseCode));
    return candidates[0] || null;
}
