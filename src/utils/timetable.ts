import { format } from 'date-fns';
import type { Exam } from '@/hooks/useData';

const LAGOS_TZ = 'Africa/Lagos';

export function todayKey(timeZone = LAGOS_TZ): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

export function examDateKey(date: string | undefined): string {
    return (date || '').slice(0, 10);
}

export interface StudentTimetableContext {
    level?: string;
    programme?: string | null;
    option?: string | null;
    semester?: string | null;
}

function normalizeAcademicValue(value?: string | null) {
    return String(value || '').trim().toLowerCase();
}

export function examMatchesLevel(exam: Exam, userLevel?: string): boolean {
    if (!exam.level || exam.level === 'all') return true;
    if (!userLevel) return true;
    return exam.level === userLevel;
}

export function getPersonalizedExams(exams: Exam[] | undefined, context: StudentTimetableContext | string | undefined): Exam[] {
    if (!exams?.length) return [];
    const profile = typeof context === 'string' ? { level: context } : (context || {});
    return exams.filter(exam => {
        if (!examMatchesLevel(exam, profile.level)) return false;
        if (exam.programme && normalizeAcademicValue(profile.programme) !== normalizeAcademicValue(exam.programme)) return false;
        if (exam.semester && profile.semester && normalizeAcademicValue(exam.semester) !== normalizeAcademicValue(profile.semester)) return false;
        // A general departmental course intentionally has no option restriction.
        if (exam.option && normalizeAcademicValue(profile.option) !== normalizeAcademicValue(exam.option)) return false;
        return true;
    });
}

function compareExamTime(a: Exam, b: Exam): number {
    return (a.time || '').localeCompare(b.time || '');
}

export interface ExamDay {
    date: string;
    exams: Exam[];
    isToday: boolean;
    isPast: boolean;
}

export function groupExamsByDate(exams: Exam[]): ExamDay[] {
    const today = todayKey();
    const groups = new Map<string, Exam[]>();

    for (const exam of exams) {
        const key = examDateKey(exam.date);
        if (!key) continue;
        const list = groups.get(key) || [];
        list.push(exam);
        groups.set(key, list);
    }

    return [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, dayExams]) => ({
            date,
            exams: [...dayExams].sort(compareExamTime),
            isToday: date === today,
            isPast: date < today,
        }));
}

export type TimetableWidgetState =
    | { kind: 'empty' }
    | { kind: 'today'; date: string; exams: Exam[]; daysLeft: 0 }
    | { kind: 'upcoming'; date: string; exams: Exam[]; daysLeft: number };

export function getTimetableWidgetState(
    exams: Exam[] | undefined,
    context: StudentTimetableContext | string | undefined
): TimetableWidgetState {
    const days = groupExamsByDate(getPersonalizedExams(exams, context));
    const today = days.find(day => day.isToday);
    if (today) {
        return { kind: 'today', date: today.date, exams: today.exams, daysLeft: 0 };
    }

    const next = days.find(day => !day.isPast);
    if (!next) return { kind: 'empty' };

    const todayDate = todayKey();
    const [ty, tm, td] = todayDate.split('-').map(Number);
    const [ny, nm, nd] = next.date.split('-').map(Number);
    const start = Date.UTC(ty, tm - 1, td);
    const end = Date.UTC(ny, nm - 1, nd);
    const daysLeft = Math.max(0, Math.round((end - start) / 86400000));

    return { kind: 'upcoming', date: next.date, exams: next.exams, daysLeft };
}

export function formatExamDateLabel(dateKey: string, pattern = 'EEE, MMM d'): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    if (!year || !month || !day) return dateKey;
    return format(new Date(year, month - 1, day), pattern);
}

export function formatExamTime(time: string | undefined): string {
    if (!time) return '';
    const [hourStr, minuteStr] = time.split(':');
    const hour = Number(hourStr);
    const minute = Number(minuteStr || 0);
    if (Number.isNaN(hour)) return time;

    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = ((hour + 11) % 12) + 1;
    return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatExamTimeRange(exam: { time?: string; endTime?: string }): string {
    const start = formatExamTime(exam.time);
    const end = formatExamTime(exam.endTime);
    if (start && end) return `${start} – ${end}`;
    return start;
}
