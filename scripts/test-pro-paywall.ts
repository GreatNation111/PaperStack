import assert from 'node:assert/strict';
import { DEFAULT_PRICING_CONFIG } from '../src/lib/pricingPlans.ts';
import { pickNextExam } from '../src/lib/nextExam.ts';
import { giftAskText, nextExamLine, parsePaywallReason, paywallIntro, preferExamWeek } from '../src/lib/paywall.ts';
import { earliestInstant, formatProSince, paymentStartDate, proSinceLine } from '../src/lib/proSince.ts';
import { isGiftCharge } from '../src/lib/giftCharge.ts';

const examWeek = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'exam_week');
assert.equal(examWeek?.amount, 1000);
assert.equal(examWeek?.durationDays, 7);
assert.equal(examWeek?.durationMode, 'fixed_days');

assert.equal(parsePaywallReason('stacky'), 'stacky');
assert.equal(parsePaywallReason('repeats'), 'repeats');
assert.equal(parsePaywallReason('countdown'), 'countdown');
assert.equal(parsePaywallReason('nope'), 'general');
assert.equal(parsePaywallReason(null), 'general');

assert.equal(preferExamWeek(0), true);
assert.equal(preferExamWeek(6), true);
assert.equal(preferExamWeek(7), false);
assert.equal(preferExamWeek(null), false);

assert.equal(nextExamLine({ courseCode: 'GSP101', daysAway: 3 }), 'GSP 101 is in 3 days');
assert.equal(nextExamLine({ courseCode: 'GSP 101', daysAway: 1 }), 'GSP 101 is tomorrow');
assert.equal(nextExamLine({ courseCode: 'GSP 101', daysAway: 0 }), 'GSP 101 is today');
assert.equal(nextExamLine(null), null);

const stacky = paywallIntro('stacky', 3, 30, 'GSP 101 is in 3 days');
assert.equal(stacky.title, "That's your 3 for today.");
assert.match(stacky.body, /30 a day/);
const countdown = paywallIntro('countdown', 3, 30, 'GSP 101 is in 3 days');
assert.equal(countdown.title, 'GSP 101 is in 3 days');
const repeats = paywallIntro('repeats', 3, 30, null);
assert.match(repeats.title, /locked/);

const now = new Date('2026-05-01T10:00:00.000Z');
const next = pickNextExam({
    now,
    student: { level: '200L', option: 'Software' },
    exams: [
        { id: 'old', courseCode: 'MTH 101', date: '2026-04-01', level: '200' },
        { id: 'other-level', courseCode: 'PHY 201', date: '2026-05-02', level: '300' },
        { id: 'other-option', courseCode: 'CSC 201', date: '2026-05-03', level: '200', options: ['Hardware'] },
        { id: 'soon', courseCode: 'GSP101', date: '2026-05-04', level: '200' },
        { id: 'later', courseCode: 'GST 102', date: '2026-05-20', level: '200' },
    ],
});
assert.deepEqual(next, { courseCode: 'GSP 101', daysAway: 3 });

const hidden = pickNextExam({
    now,
    student: { level: '200L' },
    exams: [{ id: 'soon', courseCode: 'GSP 101', date: '2026-05-04', level: '200' }],
    overrides: [{ examKey: 'soon', courseCode: 'GSP 101', hidden: true, baseOfficialDate: '2026-05-04' }],
});
assert.equal(hidden, null);

const moved = pickNextExam({
    now,
    student: { level: '200L' },
    exams: [{ id: 'soon', courseCode: 'GSP 101', date: '2026-05-20', level: '200' }],
    overrides: [{ examKey: 'soon', courseCode: 'GSP 101', customDate: '2026-05-02', baseOfficialDate: '2026-05-20' }],
    personalExams: [{ category: 'study', courseCode: 'LIB', date: '2026-05-01' }],
});
assert.deepEqual(moved, { courseCode: 'GSP 101', daysAway: 1 });

const personal = pickNextExam({
    now,
    student: { level: '200L' },
    exams: [{ courseCode: 'GST 102', date: '2026-05-10', level: '200' }],
    personalExams: [{ category: 'exam', courseCode: 'COS 201', date: '2026-05-02' }],
});
assert.deepEqual(personal, { courseCode: 'COS 201', daysAway: 1 });

const message = giftAskText('Semester', 2400, 'https://checkout.paystack.com/abc');
assert.match(message, /Semester/);
assert.match(message, /2,400/);
assert.match(message, /https:\/\/checkout\.paystack\.com\/abc/);
assert.doesNotMatch(message, /uid|userId/i);

const earlier = new Date('2025-03-02T00:00:00.000Z');
const later = new Date('2026-01-01T00:00:00.000Z');
assert.equal(earliestInstant([later, earlier])?.toISOString(), earlier.toISOString());
assert.equal(proSinceLine([later, earlier]), `Pro since ${formatProSince(earlier)}`);
assert.equal(formatProSince(new Date('2026-03-01T00:30:00.000Z')), 'March 2026');
assert.equal(paymentStartDate({ status: 'initialized', paidAt: '2024-01-01T00:00:00.000Z' }), null);
assert.equal(paymentStartDate({ status: 'success', paidAt: '2024-01-01T00:00:00.000Z' })?.toISOString(), '2024-01-01T00:00:00.000Z');

assert.equal(isGiftCharge({ gift: true }, false), true);
assert.equal(isGiftCharge({ gift: '1' }, false), true);
assert.equal(isGiftCharge({}, true), true);
assert.equal(isGiftCharge({}, false), false);

console.log('pro paywall checks passed');
