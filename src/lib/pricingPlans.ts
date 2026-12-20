import {levelKey} from './campus.js';
/**
 * PaperStack Pro plans. Shared by the app, admin, and Paystack server code.
 * Firestore `config/pricing` can override every number. Missing `plans` keeps
 * the approved defaults so checkout and the page never disagree.
 * Existing Pro access is a user field (`isPremium` + `premiumExpiresAt`), not this document.
 */

export const PAYSTACK_FLAT_FEE_FROM = 2500;
export const LEGACY_PREMIUM_DAYS = 90;
export const STACKY_RESET_TIMEZONE = 'Africa/Lagos';
export const PLAN_IDS = ['exam_week', 'semester', 'full_session'] as const;

export type PlanId = (typeof PLAN_IDS)[number];
export type DurationMode = 'fixed_days' | 'until_semester_exams' | 'until_session_exams';

export interface ProPlan {
    id: PlanId;
    name: string;
    amount: number;
    durationMode: DurationMode;
    /** Fixed length, or the length used when this student has no exam dates yet. */
    durationDays: number;
    highlight: boolean;
    tagline: string;
    detail: string;
}

export interface StackyLimits {
    freeDailyLimit: number;
    proDailyLimit: number;
    resetTimezone: string;
}

export interface PricingOption {
    amount: number;
    label: string;
}

export interface ResolvedPricing {
    /** Price of the default plan. Kept so older readers of `amount` still see Semester. */
    amount: number;
    label: string;
    title: string;
    description: string;
    options: PricingOption[];
    defaultPlanId: PlanId;
    plans: ProPlan[];
    stacky: StackyLimits;
    /** Previous single price, used only to finish a checkout that started before plans existed. */
    legacyAmount: number | null;
    plansPersisted: boolean;
}

export interface ExamDateHint {
    date?: string | null;
    semester?: string | null;
    academicSession?: string | null;
    level?: string | null;
    levels?: Array<string | number> | null;
    option?: string | null;
    options?: string[] | null;
}

export interface StudentExamProfile {
    level?: string | null;
    option?: string | null;
}

const DEFAULT_PLANS: ProPlan[] = [
    {
        id: 'exam_week',
        name: 'Exam Week',
        amount: 1000,
        durationMode: 'fixed_days',
        durationDays: 7,
        highlight: false,
        tagline: 'Quick 7-day pass',
        detail: '7 days. Good for a single CA test week or last-minute cramming.',
    },
    {
        id: 'semester',
        name: 'Semester',
        amount: 2400,
        durationMode: 'until_semester_exams',
        durationDays: 120,
        highlight: true,
        tagline: 'Most students pick this',
        detail: 'Covers CA tests, daily Stacky study, offline papers, and every exam this semester.',
    },
    {
        id: 'full_session',
        name: 'Full Session',
        amount: 4000,
        durationMode: 'until_session_exams',
        durationDays: 300,
        highlight: false,
        tagline: 'Both semesters \u00B7 Save \u20A6800',
        detail: 'Covers both 1st and 2nd semester: CA tests, revision, and all exams this academic year.',
    },
];

const DEFAULT_STACKY: StackyLimits = {
    freeDailyLimit: 3,
    proDailyLimit: 30,
    resetTimezone: STACKY_RESET_TIMEZONE,
};

export const DEFAULT_PRICING_CONFIG: ResolvedPricing = buildResolved(DEFAULT_PLANS, DEFAULT_STACKY, {
    title: 'PaperStack Pro',
    description: 'Your exam days, a reminder on the morning of each paper, and more Stacky help.',
    defaultPlanId: 'semester',
    legacyAmount: null,
    plansPersisted: false,
});

function buildResolved(
    plans: ProPlan[],
    stacky: StackyLimits,
    extra: Pick<ResolvedPricing, 'title' | 'description' | 'defaultPlanId' | 'legacyAmount' | 'plansPersisted'>
): ResolvedPricing {
    const defaultPlan = plans.find((plan) => plan.id === extra.defaultPlanId) || plans.find((plan) => plan.id === 'semester') || plans[0];
    return {
        amount: defaultPlan.amount,
        label: `${formatNaira(defaultPlan.amount)} for ${defaultPlan.name}`,
        title: extra.title,
        description: extra.description,
        options: plans.map((plan) => ({ amount: plan.amount, label: plan.name })),
        defaultPlanId: defaultPlan.id,
        plans,
        stacky,
        legacyAmount: extra.legacyAmount,
        plansPersisted: extra.plansPersisted,
    };
}

export function formatNaira(amount: number): string {
    const rounded = Math.round(Number(amount) || 0);
    const body = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${rounded < 0 ? '-' : ''}\u20A6${body}`;
}

export function isPlanId(value: unknown): value is PlanId {
    return value === 'exam_week' || value === 'semester' || value === 'full_session';
}

export function planById(pricing: ResolvedPricing, planId: unknown): ProPlan | null {
    if (!isPlanId(planId)) return null;
    return pricing.plans.find((plan) => plan.id === planId) || null;
}

export function defaultPlan(pricing: ResolvedPricing): ProPlan {
    return planById(pricing, pricing.defaultPlanId) || pricing.plans[1] || pricing.plans[0];
}

/** Exam Week and Semester stay under the Paystack flat fee. Full Session is the anchor above it. */
export function planPriceAllowed(plan: ProPlan): boolean {
    if (!Number.isInteger(plan.amount) || plan.amount < 100) return false;
    if (plan.id === 'full_session') return true;
    return plan.amount < PAYSTACK_FLAT_FEE_FROM;
}

export function validatePricingDraft(pricing: ResolvedPricing): string | null {
    const seen = new Set<PlanId>();
    for (const plan of pricing.plans) {
        if (!isPlanId(plan.id) || seen.has(plan.id)) return 'Each Pro plan should appear once.';
        seen.add(plan.id);
        if (!plan.name.trim()) return 'Every plan needs a name.';
        if (!planPriceAllowed(plan)) {
            if (plan.id === 'full_session') return 'Full Session needs a price of at least ₦100.';
            return `Keep ${plan.name} under ₦2,500. Paystack adds a ₦100 fee from ₦2,500 up.`;
        }
        if (!Number.isInteger(plan.durationDays) || plan.durationDays < 1 || plan.durationDays > 400) {
            return `${plan.name} needs a length between 1 and 400 days.`;
        }
    }
    if (seen.size !== PLAN_IDS.length) return 'Exam Week, Semester, and Full Session are all required.';
    const freeDaily = pricing.stacky.freeDailyLimit;
    const proDaily = pricing.stacky.proDailyLimit;
    if (!Number.isInteger(freeDaily) || freeDaily < 0 || freeDaily > 100) {
        return 'Free Stacky explanations must be from 0 to 100 a day.';
    }
    if (!Number.isInteger(proDaily) || proDaily < 1 || proDaily > 500) {
        return 'Pro Stacky explanations must be from 1 to 500 a day.';
    }
    if (proDaily < freeDaily) return 'Pro should include at least as many Stacky explanations as Free.';
    return null;
}

export function pricingDocumentFromConfig(pricing: ResolvedPricing): Record<string, unknown> {
    const chosen = defaultPlan(pricing);
    return {
        amount: chosen.amount,
        label: `${formatNaira(chosen.amount)} for ${chosen.name}`,
        title: pricing.title.trim() || DEFAULT_PRICING_CONFIG.title,
        description: pricing.description.trim() || DEFAULT_PRICING_CONFIG.description,
        defaultPlanId: chosen.id,
        options: pricing.plans.map((plan) => ({ amount: plan.amount, label: plan.name })),
        plans: pricing.plans.map((plan) => ({
            id: plan.id,
            name: plan.name.trim(),
            amount: plan.amount,
            durationMode: modeFor(plan.id),
            durationDays: plan.durationDays,
            highlight: plan.id === chosen.id,
            tagline: plan.tagline,
            detail: plan.detail,
        })),
        stacky: {
            freeDailyLimit: pricing.stacky.freeDailyLimit,
            proDailyLimit: pricing.stacky.proDailyLimit,
            resetTimezone: STACKY_RESET_TIMEZONE,
        },
    };
}

function modeFor(id: PlanId): DurationMode {
    if (id === 'exam_week') return 'fixed_days';
    if (id === 'full_session') return 'until_session_exams';
    return 'until_semester_exams';
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    const rounded = Math.round(Number(value));
    if (!Number.isFinite(rounded)) return fallback;
    return Math.min(max, Math.max(min, rounded));
}

const LEGACY_PLAN_TAGLINES = new Set([
    'The exam window',
    'Both semesters',
    'Both semesters \u00B7 Save \u20A6800',
]);

const LEGACY_PLAN_DETAILS = new Set([
    '14 days. For the two weeks you are actually writing.',
    'Stays on until your last paper this semester.',
    'Covers this session through your last paper.',
    'Covers both 1st and 2nd semester \u2014 CA tests, revision, and all exams this academic year.',
]);

/** Repairs UTF-8-as-Windows-1252 mojibake (e.g. Â·, â‚¦, Â¦, â€”) if stored in Firestore. */
function repairMojibakeText(input: string): string {
    return input
        .replace(/\u00E2\u201A\u00A6|\u00C2\u201A\u00A6|\u00C2\u00A6|\u00E2\u0082\u00A6/g, '\u20A6')
        .replace(/\u00C2\u00B7/g, '\u00B7')
        .replace(/\u00E2\u20AC\u201D|\u00E2\u20AC\u201C|\u00E2\u0080\u0094|\u00E2\u0080\u0093|\u2014/g, ':')
        .replace(/\u00E2\u20AC\u2122|\u00E2\u0080\u0099/g, "'")
        .replace(/:\s+CA tests/g, ': CA tests')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasCorruptedEncoding(input: string): boolean {
    return /[\u00C2\u00C3\u00E2]|\u00A6/.test(input);
}

function sanitizePlan(raw: unknown, fallback: ProPlan): ProPlan | null {
    if (!raw || typeof raw !== 'object') return null;
    const data = raw as Record<string, unknown>;
    if (data.id !== fallback.id) return null;
    const amount = Math.round(Number(data.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null;
    const durationMode = data.durationMode === 'fixed_days'
        || data.durationMode === 'until_semester_exams'
        || data.durationMode === 'until_session_exams'
        ? data.durationMode
        : fallback.durationMode;
    const rawTaglineOrig = String(data.tagline || '').trim().slice(0, 80);
    const rawDetailOrig = String(data.detail || '').trim().slice(0, 180);
    const repairedTagline = repairMojibakeText(rawTaglineOrig);
    const repairedDetail = repairMojibakeText(rawDetailOrig);
    const useFallbackTagline =
        !repairedTagline ||
        hasCorruptedEncoding(repairedTagline) ||
        hasCorruptedEncoding(rawTaglineOrig) ||
        LEGACY_PLAN_TAGLINES.has(rawTaglineOrig) ||
        LEGACY_PLAN_TAGLINES.has(repairedTagline);
    const useFallbackDetail =
        !repairedDetail ||
        hasCorruptedEncoding(repairedDetail) ||
        hasCorruptedEncoding(rawDetailOrig) ||
        LEGACY_PLAN_DETAILS.has(rawDetailOrig) ||
        LEGACY_PLAN_DETAILS.has(repairedDetail);
    return {
        id: fallback.id,
        name: repairMojibakeText(String(data.name || fallback.name)).slice(0, 40) || fallback.name,
        amount,
        durationMode,
        durationDays: clampInt(data.durationDays, 1, 400, fallback.durationDays),
        highlight: Boolean(data.highlight),
        tagline: useFallbackTagline ? fallback.tagline : repairedTagline,
        detail: useFallbackDetail ? fallback.detail : repairedDetail,
    };
}

function sanitizeStacky(raw: unknown): StackyLimits {
    const data = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    return {
        freeDailyLimit: clampInt(data.freeDailyLimit, 0, 100, DEFAULT_STACKY.freeDailyLimit),
        proDailyLimit: clampInt(data.proDailyLimit, 1, 500, DEFAULT_STACKY.proDailyLimit),
        resetTimezone: STACKY_RESET_TIMEZONE,
    };
}

export function resolvePricingConfig(data?: Record<string, unknown> | null): ResolvedPricing {
    const source = data || {};
    const rawPlans = Array.isArray(source.plans) ? source.plans : [];
    const plans = DEFAULT_PLANS.map((fallback) => {
        const raw = rawPlans.find((item) => item && typeof item === 'object' && (item as { id?: string }).id === fallback.id);
        return sanitizePlan(raw, fallback) || { ...fallback };
    });
    const plansPersisted = DEFAULT_PLANS.every((fallback) => {
        const raw = rawPlans.find((item) => item && typeof item === 'object' && (item as { id?: string }).id === fallback.id);
        return Boolean(sanitizePlan(raw, fallback));
    });
    const legacyRaw = Math.round(Number(source.amount));
    const legacyAmount = Number.isFinite(legacyRaw) && legacyRaw > 0 ? legacyRaw : null;
    const title = String(source.title || '').trim();
    const description = String(source.description || '').trim();
    const legacyCopy = `${title} ${description}`.toLowerCase();
    const isOldVoteCopy = legacyCopy.includes('fair price') || legacyCopy.includes('vote') || legacyCopy.includes('next semester');
    const requestedDefault = isPlanId(source.defaultPlanId) ? source.defaultPlanId : 'semester';
    return buildResolved(plans, sanitizeStacky(source.stacky), {
        title: !title || isOldVoteCopy ? DEFAULT_PRICING_CONFIG.title : title,
        description: !description || isOldVoteCopy ? DEFAULT_PRICING_CONFIG.description : description,
        defaultPlanId: requestedDefault,
        legacyAmount,
        plansPersisted,
    });
}

export function stackyDailyLimit(isPro: boolean, pricing: Pick<ResolvedPricing, 'stacky'>): number {
    return isPro ? pricing.stacky.proDailyLimit : pricing.stacky.freeDailyLimit;
}

/** Calendar day in Africa/Lagos. Free Stacky explanations refill when this changes. */
export function stackyDayKey(now = new Date(), timeZone = STACKY_RESET_TIMEZONE): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);
}

export function planPeriodLabel(plan: ProPlan): string {
    if (plan.durationMode === 'fixed_days') {
        return `${plan.durationDays} days`;
    }
    if (plan.durationMode === 'until_session_exams') return '1st & 2nd semester';
    return 'Full semester';
}

export function planFallbackNote(plan: ProPlan): string | null {
    if (plan.durationMode === 'fixed_days') {
        return `Ends after ${plan.durationDays} days. If your exams span 2 to 3 weeks or dates shift, you would need to renew.`;
    }
    if (plan.durationMode === 'until_session_exams') {
        return `Active through your final 2nd-semester paper (or ${plan.durationDays} days if your timetable isn't posted yet). Saves \u20A6800 vs two semesters.`;
    }
    return `Active through your very last paper this semester (or ${plan.durationDays} days if your timetable isn't posted yet), even if exam dates shift.`;
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
        if (part.type !== 'literal') map[part.type] = part.value;
    }
    const asUtc = Date.UTC(
        Number(map.year),
        Number(map.month) - 1,
        Number(map.day),
        Number(map.hour),
        Number(map.minute),
        Number(map.second)
    );
    return asUtc - Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
        date.getUTCHours(),
        date.getUTCMinutes(),
        date.getUTCSeconds()
    );
}

export function endOfLagosDay(dateKey: string, timeZone = STACKY_RESET_TIMEZONE): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) return new Date(NaN);
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const noon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const offset = timeZoneOffsetMs(noon, timeZone);
    return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - offset);
}

export function addDays(from: Date, days: number): Date {
    return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export function normalizeLevelNumber(value?: string | number | null): number | null {
    if (value === null || value === undefined || value === '') return null;
    const match = levelKey(String(value)).match(/(100|200|300|400|500)/);
    return match ? Number(match[1]) : null;
}

function normalizeSemester(value?: string | null): 'First' | 'Second' | null {
    const text = String(value || '').trim().toLowerCase();
    if (!text) return null;
    if (text.startsWith('1') || text.includes('first')) return 'First';
    if (text.startsWith('2') || text.includes('second')) return 'Second';
    return null;
}

function normalizeSession(value?: string | null): string | null {
    const match = String(value || '').match(/(20\d{2})\D+(20\d{2})/);
    if (!match) return null;
    return `${match[1]}/${match[2]}`;
}

function normalizeDateKey(value?: string | null): string | null {
    const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${match[1]}-${match[2]}-${match[3]}`;
}

function normalizeOption(value?: string | null): string {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function optionsLooselyMatch(leftRaw?: string | null, rightRaw?: string | null): boolean {
    const left = normalizeOption(leftRaw);
    const right = normalizeOption(rightRaw);
    if (!left || !right) return false;
    if (left === right) return true;
    const short = left.length < right.length ? left : right;
    const long = left.length < right.length ? right : left;
    return short.length >= 4 && long.includes(short);
}

function examLevels(exam: ExamDateHint): number[] {
    const raw: Array<string | number> = [];
    if (Array.isArray(exam.levels)) raw.push(...exam.levels);
    if (exam.level) raw.push(...String(exam.level).split(/[,/&+]/));
    return [...new Set(raw.map((value) => normalizeLevelNumber(value)).filter((value): value is number => value !== null))];
}

function examOptions(exam: ExamDateHint): string[] {
    const raw: string[] = [];
    if (Array.isArray(exam.options)) raw.push(...exam.options);
    if (exam.option) raw.push(exam.option);
    return raw.map((value) => value.trim()).filter(Boolean);
}

export function examAppliesToStudent(exam: ExamDateHint, student?: StudentExamProfile | null): boolean {
    const studentLevel = normalizeLevelNumber(student?.level);
    const levels = examLevels(exam);
    if (studentLevel && levels.length > 0 && !levels.includes(studentLevel)) return false;
    const options = examOptions(exam);
    if (options.length === 0) return true;
    const studentOption = String(student?.option || '').trim();
    if (!studentOption) return false;
    return options.some((option) => optionsLooselyMatch(studentOption, option));
}

interface DatedExam {
    date: string;
    semester: 'First' | 'Second' | null;
    session: string | null;
}

function daysBetween(earlier: string, later: string): number {
    const [ay, am, ad] = earlier.split('-').map(Number);
    const [by, bm, bd] = later.split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

function lastItem(values: string[]): string | null {
    return values.length > 0 ? values[values.length - 1] : null;
}

function clusterDates(dates: string[]): string[][] {
    const sorted = [...new Set(dates)].sort();
    const clusters: string[][] = [];
    for (const date of sorted) {
        const current = clusters[clusters.length - 1];
        if (!current || daysBetween(current[current.length - 1], date) > 45) clusters.push([date]);
        else current.push(date);
    }
    return clusters;
}

function toDatedExams(hints: ExamDateHint[], todayKey: string, student?: StudentExamProfile | null): DatedExam[] {
    const dated: DatedExam[] = [];
    for (const hint of hints) {
        if (!examAppliesToStudent(hint, student)) continue;
        const date = normalizeDateKey(hint.date);
        if (!date || date < todayKey) continue;
        dated.push({
            date,
            semester: normalizeSemester(hint.semester),
            session: normalizeSession(hint.academicSession),
        });
    }
    return dated;
}

export function selectExamEndDate(
    hints: ExamDateHint[],
    options: {
        mode: 'semester' | 'session';
        now: Date;
        currentSemester?: string | null;
        currentSession?: string | null;
        student?: StudentExamProfile | null;
    }
): string | null {
    const todayKey = stackyDayKey(options.now);
    const dated = toDatedExams(hints, todayKey, options.student);
    if (dated.length === 0) return null;
    const currentSemester = normalizeSemester(options.currentSemester);
    const currentSession = normalizeSession(options.currentSession);

    let pool = dated;
    if (currentSession) {
        const strict = dated.filter((exam) => exam.session === currentSession);
        if (strict.length > 0) pool = strict;
        else if (dated.some((exam) => exam.session)) return null;
    }

    if (options.mode === 'session') {
        return lastItem(pool.map((exam) => exam.date).sort());
    }

    if (!currentSemester) {
        const clusters = clusterDates(pool.map((exam) => exam.date));
        return lastItem(clusters[0] || []);
    }
    const taggedMatch = pool.filter((exam) => exam.semester === currentSemester);
    if (taggedMatch.length > 0) {
        return lastItem(taggedMatch.map((exam) => exam.date).sort());
    }
    const untagged = pool.filter((exam) => !exam.semester);
    if (untagged.length === 0) return null;
    const clusters = clusterDates(untagged.map((exam) => exam.date));
    return lastItem(clusters[0] || []);
}

export function computePlanExpiry(input: {
    plan: ProPlan;
    now: Date;
    currentExpiry?: Date | null;
    exams?: ExamDateHint[];
    currentSemester?: string | null;
    currentSession?: string | null;
    student?: StudentExamProfile | null;
    fixedDays?: number;
}): Date {
    const base = input.currentExpiry && input.currentExpiry.getTime() > input.now.getTime()
        ? input.currentExpiry
        : input.now;
    const days = input.fixedDays && input.fixedDays > 0
        ? input.fixedDays
        : input.plan.durationDays;
    if (input.fixedDays || input.plan.durationMode === 'fixed_days') {
        return addDays(base, days);
    }
    const endKey = selectExamEndDate(input.exams || [], {
        mode: input.plan.durationMode === 'until_session_exams' ? 'session' : 'semester',
        now: input.now,
        currentSemester: input.currentSemester,
        currentSession: input.currentSession,
        student: input.student,
    });
    if (!endKey) return addDays(base, input.plan.durationDays);
    const examEnd = endOfLagosDay(endKey);
    if (Number.isNaN(examEnd.getTime()) || examEnd.getTime() <= base.getTime()) {
        return addDays(base, input.plan.durationDays);
    }
    return examEnd;
}

function koboMatchesQuoted(amountKobo: number, requestedKobo: number, feesKobo: number, quotedNaira: number): boolean {
    const expected = Math.round(quotedNaira * 100);
    if (!Number.isInteger(expected) || expected <= 0) return false;
    if (amountKobo === expected) return true;
    return requestedKobo === expected && feesKobo > 0 && amountKobo === expected + feesKobo;
}

function positiveNaira(value: unknown): number | null {
    const amount = Math.round(Number(value));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return amount;
}

export type PaidPlanDecision =
    | { ok: true; plan: ProPlan; amount: number; fixedDays?: number }
    | { ok: false };

/**
 * The amount Paystack collected has to match the plan we quoted.
 * A stored payment document (written by our server at checkout) wins over a later price edit.
 */
export function assessPaidPlan(input: {
    currency?: string | null;
    amountKobo?: number | null;
    requestedAmountKobo?: number | null;
    feesKobo?: number | null;
    metadataPlanId?: string | null;
    metadataPlanAmount?: number | null;
    storedPlanId?: string | null;
    storedAmount?: number | null;
    pricing: ResolvedPricing;
}): PaidPlanDecision {
    if (String(input.currency || 'NGN').toUpperCase() !== 'NGN') return { ok: false };
    const amountKobo = Math.round(Number(input.amountKobo) || 0);
    const requestedKobo = Math.round(Number(input.requestedAmountKobo) || 0);
    const feesKobo = Math.round(Number(input.feesKobo) || 0);
    const metadataPlanId = isPlanId(input.metadataPlanId) ? input.metadataPlanId : null;
    const storedPlanId = isPlanId(input.storedPlanId) ? input.storedPlanId : null;
    const planId = metadataPlanId || storedPlanId;
    const metadataAmount = positiveNaira(input.metadataPlanAmount);
    const storedAmount = positiveNaira(input.storedAmount);

    if (planId) {
        if (metadataPlanId && storedPlanId && metadataPlanId !== storedPlanId) return { ok: false };
        const plan = planById(input.pricing, planId);
        if (!plan) return { ok: false };
        const quoted = storedAmount ?? metadataAmount ?? plan.amount;
        if (storedAmount && metadataAmount && storedAmount !== metadataAmount) return { ok: false };
        if (!storedAmount && quoted !== plan.amount) return { ok: false };
        if (!storedAmount && !planPriceAllowed(plan)) return { ok: false };
        if (!koboMatchesQuoted(amountKobo, requestedKobo, feesKobo, quoted)) return { ok: false };
        return { ok: true, plan, amount: quoted };
    }

    const quoted = storedAmount ?? metadataAmount;
    if (!quoted || !koboMatchesQuoted(amountKobo, requestedKobo, feesKobo, quoted)) return { ok: false };
    const matched = input.pricing.plans.find((plan) => plan.amount === quoted && planPriceAllowed(plan));
    if (matched) return { ok: true, plan: matched, amount: quoted };
    if (input.pricing.legacyAmount && quoted === input.pricing.legacyAmount) {
        return { ok: true, plan: defaultPlan(input.pricing), amount: quoted, fixedDays: LEGACY_PREMIUM_DAYS };
    }
    return { ok: false };
}
