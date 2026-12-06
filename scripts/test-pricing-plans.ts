import assert from 'node:assert/strict';
import {
    DEFAULT_PRICING_CONFIG,
    LEGACY_PREMIUM_DAYS,
    addDays,
    assessPaidPlan,
    computePlanExpiry,
    endOfLagosDay,
    examAppliesToStudent,
    formatNaira,
    planPriceAllowed,
    resolvePricingConfig,
    selectExamEndDate,
    stackyDailyLimit,
    stackyDayKey,
    validatePricingDraft,
    type ProPlan,
} from '../src/lib/pricingPlans.ts';

const now = new Date('2026-01-15T10:00:00.000Z');
const semester = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'semester') as ProPlan;
const examWeek = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'exam_week') as ProPlan;
const session = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'full_session') as ProPlan;

function daysFrom(start: Date, end: Date) {
    return Math.round((end.getTime() - start.getTime()) / 86400000);
}

assert.equal(formatNaira(2400), '\u20A62,400');
assert.equal(formatNaira(700), '\u20A6700');
assert.equal(stackyDailyLimit(false, DEFAULT_PRICING_CONFIG), 3);
assert.equal(stackyDailyLimit(true, DEFAULT_PRICING_CONFIG), 30);
assert.equal(stackyDayKey(new Date('2026-03-01T22:30:00.000Z')), '2026-03-01');
assert.equal(stackyDayKey(new Date('2026-03-01T23:30:00.000Z')), '2026-03-02');
assert.equal(stackyDayKey(endOfLagosDay('2026-07-15')), '2026-07-15');
assert.equal(stackyDayKey(new Date(endOfLagosDay('2026-07-15').getTime() + 1)), '2026-07-16');

const legacy = resolvePricingConfig({ amount: 2000, label: '₦2,000 for 3 months', title: 'PaperStack Pro' });
assert.equal(legacy.plansPersisted, false);
assert.equal(legacy.legacyAmount, 2000);
assert.equal(legacy.plans.find((plan) => plan.id === 'semester')?.amount, 2400);
assert.equal(legacy.amount, 2400);

const saved = resolvePricingConfig({
    amount: 2400,
    plans: [
        { id: 'exam_week', name: 'Exam Week', amount: 650, durationMode: 'fixed_days', durationDays: 14 },
        { id: 'semester', name: 'Semester', amount: 2400, durationMode: 'until_semester_exams', durationDays: 100 },
        { id: 'full_session', name: 'Full Session', amount: 4000, durationMode: 'until_session_exams', durationDays: 300 },
    ],
    stacky: { freeDailyLimit: 4, proDailyLimit: 20 },
});
assert.equal(saved.plansPersisted, true);
assert.equal(saved.plans[0].amount, 650);
assert.equal(saved.plans[1].durationDays, 100);
assert.equal(saved.stacky.freeDailyLimit, 4);
assert.equal(saved.stacky.resetTimezone, 'Africa/Lagos');
assert.equal(resolvePricingConfig({ plans: [{ id: 'exam_week', amount: 700 }] }).plansPersisted, false);

const mojibakeSaved = resolvePricingConfig({
    amount: 2400,
    plans: [
        { id: 'exam_week', name: 'Exam Week', amount: 1000, durationMode: 'fixed_days', durationDays: 7 },
        { id: 'semester', name: 'Semester', amount: 2400, durationMode: 'until_semester_exams', durationDays: 120 },
        {
            id: 'full_session',
            name: 'Full Session',
            amount: 4000,
            durationMode: 'until_session_exams',
            durationDays: 300,
            tagline: 'Both semesters \u00C2\u00B7 Save \u00C2,\u00A6800',
            detail: 'Covers both 1st and 2nd semester \u00E2\u20AC\u201D CA tests, revision, and all exams this academic year.',
        },
    ],
});
const healedFullSession = mojibakeSaved.plans.find((plan) => plan.id === 'full_session')!;
assert.equal(healedFullSession.tagline, 'Both semesters \u00B7 Save \u20A6800');
assert.doesNotMatch(healedFullSession.tagline, /[\u00C2\u00E2\u00A6]/);
assert.doesNotMatch(healedFullSession.detail, /[\u00C2\u00E2\u2014]/);

const tooHigh = structuredClone(DEFAULT_PRICING_CONFIG);
tooHigh.plans = tooHigh.plans.map((plan) => plan.id === 'semester' ? { ...plan, amount: 2500 } : plan);
assert.match(validatePricingDraft(tooHigh) || '', /under ₦2,500/);
assert.equal(planPriceAllowed(semester), true);
assert.equal(planPriceAllowed({ ...semester, amount: 2500 }), false);
assert.equal(planPriceAllowed(session), true);
assert.equal(validatePricingDraft(DEFAULT_PRICING_CONFIG), null);

assert.equal(examAppliesToStudent({ date: '2026-02-10', level: '200L', option: 'Electrical' }, { level: '200', option: 'Electrical' }), true);
assert.equal(examAppliesToStudent({ date: '2026-02-10', level: '400L' }, { level: '200', option: 'Electrical' }), false);
assert.equal(examAppliesToStudent({ date: '2026-02-10', level: '200L', options: ['Mechanical'] }, { level: '200', option: 'Electrical' }), false);
assert.equal(examAppliesToStudent({ date: '2026-02-10', level: '200L' }, { level: '200' }), true);

const hints = [
    { date: '2026-02-02', semester: 'First', academicSession: '2025/2026', level: '200L' },
    { date: '2026-02-10', semester: 'First', academicSession: '2025/2026', level: '200L' },
    { date: '2026-07-20', semester: 'Second', academicSession: '2025/2026', level: '200L' },
    { date: '2026-07-28', semester: 'Second', academicSession: '2025/2026', level: '400L' },
    { date: '2026-02-12', semester: 'First', academicSession: '2025/2026', level: '200L', option: 'Mechanical' },
];
assert.equal(selectExamEndDate(hints, {
    mode: 'semester',
    now,
    currentSemester: 'First',
    currentSession: '2025/2026',
    student: { level: '200', option: 'Electrical' },
}), '2026-02-10');
assert.equal(selectExamEndDate(hints, {
    mode: 'session',
    now,
    currentSemester: 'First',
    currentSession: '2025/2026',
    student: { level: '200', option: 'Electrical' },
}), '2026-07-20');

const untagged = [
    { date: '2026-02-04' },
    { date: '2026-02-18' },
    { date: '2026-07-22' },
];
assert.equal(selectExamEndDate(untagged, { mode: 'semester', now, currentSemester: 'First' }), '2026-02-18');
assert.equal(selectExamEndDate(untagged, { mode: 'session', now, currentSemester: 'First' }), '2026-07-22');
assert.equal(selectExamEndDate([
    { date: '2026-07-20', semester: 'Second' },
], { mode: 'semester', now, currentSemester: 'First' }), null);
assert.equal(selectExamEndDate([
    { date: '2026-07-20', academicSession: '2024/2025', semester: 'Second' },
], { mode: 'session', now, currentSession: '2025/2026' }), null);

const weekEnd = computePlanExpiry({ plan: examWeek, now });
assert.equal(daysFrom(now, weekEnd), 7);
assert.equal(examWeek.amount, 1000);

const untilExam = computePlanExpiry({
    plan: semester,
    now,
    exams: hints,
    currentSemester: 'First',
    currentSession: '2025/2026',
    student: { level: '200', option: 'Electrical' },
});
assert.equal(stackyDayKey(untilExam), '2026-02-10');

const fallback = computePlanExpiry({ plan: semester, now, exams: [], currentSemester: 'First' });
assert.equal(daysFrom(now, fallback), 120);

const existing = addDays(now, 40);
const kept = computePlanExpiry({
    plan: semester,
    now,
    currentExpiry: existing,
    exams: [{ date: '2026-01-20', semester: 'First', level: '200L' }],
    currentSemester: 'First',
    student: { level: '200' },
});
assert.equal(kept.getTime(), addDays(existing, 120).getTime());

const paidAfterExams = new Date('2026-12-06T04:05:00.000Z');
const afterPastExams = computePlanExpiry({
    plan: semester,
    now: paidAfterExams,
    exams: [{ date: '2026-06-30', semester: 'First', level: '200L' }],
    currentSemester: 'First',
    student: { level: '200' },
});
assert.ok(afterPastExams.getTime() > paidAfterExams.getTime());
assert.equal(daysFrom(paidAfterExams, afterPastExams), semester.durationDays);

const quoted = assessPaidPlan({
    currency: 'NGN',
    amountKobo: 240000,
    metadataPlanId: 'semester',
    metadataPlanAmount: 2400,
    storedPlanId: 'semester',
    storedAmount: 2400,
    pricing: legacy,
});
assert.equal(quoted.ok && quoted.amount, 2400);
assert.equal(quoted.ok && quoted.plan.id, 'semester');

const underpay = assessPaidPlan({
    currency: 'NGN',
    amountKobo: 70000,
    metadataPlanId: 'semester',
    metadataPlanAmount: 2400,
    storedPlanId: 'semester',
    storedAmount: 2400,
    pricing: legacy,
});
assert.equal(underpay.ok, false);

const feeAdded = assessPaidPlan({
    currency: 'NGN',
    amountKobo: 400000 + 10000,
    requestedAmountKobo: 400000,
    feesKobo: 10000,
    metadataPlanId: 'full_session',
    metadataPlanAmount: 4000,
    storedAmount: 4000,
    pricing: legacy,
});
assert.equal(feeAdded.ok && feeAdded.plan.id, 'full_session');

const oldCheckout = assessPaidPlan({
    currency: 'NGN',
    amountKobo: 200000,
    metadataPlanAmount: 2000,
    pricing: legacy,
});
assert.equal(oldCheckout.ok && oldCheckout.fixedDays, LEGACY_PREMIUM_DAYS);
assert.equal(oldCheckout.ok && oldCheckout.plan.id, 'semester');

const switchedPlan = assessPaidPlan({
    currency: 'NGN',
    amountKobo: 70000,
    metadataPlanId: 'semester',
    metadataPlanAmount: 700,
    storedPlanId: 'exam_week',
    storedAmount: 700,
    pricing: legacy,
});
assert.equal(switchedPlan.ok, false);

console.log('pricing plan tests passed');
