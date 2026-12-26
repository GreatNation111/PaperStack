import { EnrollmentDirectoryCache, reconcileEnrollmentRows, selectedSchoolName } from '../src/lib/profileEnrollment.ts';
import assert from 'node:assert/strict';
import { paymentSchool, schoolPath } from '../src/lib/campus';
import { effectivePricing, validatePolicy } from '../src/lib/schoolPolicy';
import { resolvePricingConfig, assessPaidPlan } from '../src/lib/pricingPlans';
import { summarizeSchools, lagosMonth } from '../src/lib/schoolMetrics';
import { pointsFromGrade, gradeFromScore, selectGradeScale, calculateTargetGpa } from '../src/utils/academic';
const pricing = resolvePricingConfig();
assert.deepEqual(effectivePricing(pricing), pricing);
const patch = validatePolicy(
  { semester: 1300, freeDailyLimit: 0, scale: 4, currentSession: '2026/2027', contributions: false },
  pricing,
);
const custom = effectivePricing(pricing, patch);
assert.equal(custom.plans.find((p) => p.id === 'semester')?.amount, 1300);
assert.equal(custom.stacky.freeDailyLimit, 0);
assert.equal(custom.stacky.proDailyLimit, pricing.stacky.proDailyLimit);
assert.deepEqual(pricing, resolvePricingConfig());
for (const raw of [
  { scale: 3 },
  { semester: 0 },
  { semester: 2500 },
  { proDailyLimit: -1 },
  { repeated: 0 },
  { currentSession: '2026/2028' },
  { isPremium: true },
])
  assert.throws(() => validatePolicy(raw, pricing));
const charge = { storedPlanId: 'semester', storedAmount: 1300, amountKobo: 130000, pricing };
assert.equal(assessPaidPlan(charge).ok, true);
assert.equal(assessPaidPlan({ ...charge, amountKobo: 125000 }).ok, false);
const profile = { departmentId: 'industrial_tech' };
const school = paymentSchool(profile)!;
assert.equal(school, 'unn');
assert.equal(paymentSchool({ departmentId: 'General' }), null);
profile.departmentId = 'campus:yabatech-epe:industrial-tech';
const now = paymentSchool(profile)!;
assert.equal(now, 'yabatech-epe');
assert.equal(schoolPath(now, 'users'), 'users');
assert.equal(schoolPath(now, 'papers'), 'schools/yabatech-epe/papers');
const p = {
  id: '1',
  date: '2026-09-30T23:01:00Z',
  plan: 'Semester',
  provider: 'paystack',
  currency: 'NGN',
  amount: 1300,
  status: 'success',
  school,
};
assert.equal(lagosMonth(p.date), '2026-10');
const rows = summarizeSchools(
  [{ id: school, papers: 3, contributors: 1 }],
  [{ school: now, active: true }],
  [
    p,
    { ...p, school: ':none' },
    { ...p, status: 'failed' },
    { ...p, provider: 'revenuecat' },
    { ...p, date: '2026-09-30T22:55:00Z' },
  ],
  '2026-10',
);
assert.deepEqual(
  rows.map((r) => [r.id, r.students, r.pro, r.gross]),
  [
    ['unn', 0, 0, 1300],
    [now, 1, 1, 0],
    [':none', 0, 0, 1300],
  ],
);
selectGradeScale(4);
assert.equal(pointsFromGrade('A'), 4);
assert.equal(gradeFromScore(44)?.grade, 'F');
assert.equal(gradeFromScore(45)?.points, 1);
assert.equal(calculateTargetGpa([4], 4, 1).achievable, true);
selectGradeScale(5);
assert.equal(pointsFromGrade('A'), 5);
assert.equal(gradeFromScore(44)?.grade, 'E');
console.log('Passed school policy, checkout, reporting and grading checks.');

import { paymentLedger } from '../src/lib/schoolMetrics';
const ledger = Array.from({ length: 55 }, (_, i) => ({ ...p, id: 'checkout-' + i }));
const list = paymentLedger(
  [...ledger, { ...p, status: 'failed' }, { ...p, provider: 'revenuecat' }, { ...p, school: now }],
  { filter: school, page: 1, status: 'success', search: 'CHECKOUT' },
);
assert.equal(list.total, 55);
assert.equal(list.payments.length, 5);
assert.equal(list.summary.count, 57);
assert.equal(list.summary.gross, 55 * p.amount);
assert.equal(paymentLedger(ledger, { search: 'checkout-54' }).payments[0].id, 'checkout-54');
assert.equal(paymentLedger(ledger, { status: 'failed' }).total, 0);

// Profile shows the selected campus immediately, not the transient directory row.
const unn = { id: 'unn', name: 'UNN (Epe Campus)' };
const yaba = { id: 'yabatech-epe', name: 'YABATECH (Epe Campus)' };
assert.equal(selectedSchoolName('Computer Science', unn), unn.name);
assert.equal(selectedSchoolName('campus:yabatech-epe:computer-science', yaba), yaba.name);
assert.equal(selectedSchoolName('campus:yabatech-epe:computer-science', unn), '');
assert.equal(selectedSchoolName('campus:yabatech-epe:computer-science', unn, { id: 'Computer Science', schoolName: unn.name }), '');
assert.equal(selectedSchoolName('Computer Science', unn, { id: 'Computer Science', schoolName: 'UNN renamed' }), 'UNN renamed');
assert.equal(selectedSchoolName('General', unn), '');
assert.equal(selectedSchoolName(undefined, unn), '');
const directoryCache = new EnrollmentDirectoryCache<string>();
directoryCache.write('alice', new Map([['unn', ['old UNN']], ['yabatech-epe', ['old Yaba']]]));
assert.deepEqual([...directoryCache.read('alice').values()].flat(), ['old UNN', 'old Yaba']);
assert.equal(directoryCache.read('bob').size, 0);
assert.equal(directoryCache.read().size, 0);
const refreshed = reconcileEnrollmentRows(directoryCache.read('alice'), [['unn', ['new UNN']], ['yabatech-epe', null]], true);
assert.deepEqual([...refreshed.values()].flat(), ['new UNN', 'old Yaba']);
assert.deepEqual([...reconcileEnrollmentRows(refreshed, [['unn', ['new UNN']]], true).keys()], ['unn']);
assert.deepEqual([...reconcileEnrollmentRows(refreshed, [['unn', null]], false).values()].flat(), ['new UNN', 'old Yaba']);
