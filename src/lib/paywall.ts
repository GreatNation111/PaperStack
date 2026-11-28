import { formatNaira } from './pricingPlans';
import { displayCourseCode } from './nextExam';

export type PaywallReason = 'stacky' | 'repeats' | 'countdown' | 'saves' | 'downloads' | 'general';

const REASONS: PaywallReason[] = ['stacky', 'repeats', 'countdown', 'saves', 'downloads', 'general'];

export interface PaywallIntro {
    kicker: string;
    title: string;
    body: string;
}

export interface NextExamLineInput {
    courseCode?: string | null;
    daysAway?: number | null;
}

export function parsePaywallReason(value: string | null | undefined): PaywallReason {
    if (value && REASONS.includes(value as PaywallReason)) return value as PaywallReason;
    return 'general';
}

/** Exam Week is the right first pick only when a real paper is under 7 days away. */
export function preferExamWeek(daysAway: number | null | undefined): boolean {
    return typeof daysAway === 'number' && Number.isInteger(daysAway) && daysAway >= 0 && daysAway < 7;
}

export function nextExamLine(exam: NextExamLineInput | null | undefined): string | null {
    const code = displayCourseCode(exam?.courseCode || '');
    const days = exam?.daysAway;
    if (!code || typeof days !== 'number' || !Number.isInteger(days) || days < 0) return null;
    if (days === 0) return `${code} is today`;
    if (days === 1) return `${code} is tomorrow`;
    return `${code} is in ${days} days`;
}

export function paywallIntro(
    reason: PaywallReason,
    freeDaily: number,
    proDaily: number,
    examLine: string | null,
): PaywallIntro {
    if (reason === 'stacky') {
        return {
            kicker: 'Stacky',
            title: `That's your ${freeDaily} for today.`,
            body: `They come back tomorrow. Pro gives you ${proDaily} a day. Past questions stay free.`,
        };
    }
    if (reason === 'repeats') {
        return {
            kicker: 'Repeated questions',
            title: 'These repeats stay locked.',
            body: 'You can see the course. Pro opens the full groups and the papers they came from.',
        };
    }
    if (reason === 'countdown') {
        return {
            kicker: 'Exams',
            title: examLine || 'Your next paper is getting close.',
            body: 'Pro keeps your timetable and a reminder on the morning of each paper.',
        };
    }
    if (reason === 'saves') {
        return {
            kicker: 'Saved courses',
            title: "You've saved 3 courses.",
            body: 'You can still read every paper. Pro lets you save the rest of your courses, plus your exam timetable.',
        };
    }
    if (reason === 'downloads') {
        return {
            kicker: 'Offline papers',
            title: "You've saved 3 papers for offline.",
            body: 'You can still read papers online. Pro lets you keep more of them for when data is slow.',
        };
    }
    return {
        kicker: 'PaperStack Pro',
        title: 'Free gives you the papers. Pro helps you prepare around them.',
        body: `Your exam days, a reminder on the morning of each paper, and ${proDaily} Stacky explanations a day.`,
    };
}

export function giftAskText(planName: string, amount: number, url: string): string {
    const name = planName.trim() || 'Pro';
    return `Hi. Can you pay for my PaperStack Pro? ${name} is ${formatNaira(amount)}. ${url}`;
}
