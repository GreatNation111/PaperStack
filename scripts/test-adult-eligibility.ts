import assert from 'node:assert/strict';
import { classifyBirthDate, eligibilityStatus, AGE_POLICY_VERSION } from '../src/lib/adultEligibility';

const now = new Date('2026-12-25T23:00:00.000Z'); // Dec 26 in Lagos
assert.equal(classifyBirthDate('2008-12-26', now), 'adult');
assert.equal(classifyBirthDate('2008-12-27', now), 'not-eligible');
assert.equal(classifyBirthDate('2008-12-25', now), 'adult');
assert.equal(classifyBirthDate('2014-06-01', now), 'not-eligible');
assert.equal(classifyBirthDate('2008-02-30', now), 'invalid');
assert.equal(classifyBirthDate('2009-02-29', now), 'invalid');
assert.equal(classifyBirthDate('2031-01-01', now), 'invalid');
assert.equal(classifyBirthDate('0000-01-01', now), 'invalid');
assert.equal(classifyBirthDate('not-a-date', now), 'invalid');
assert.equal(classifyBirthDate({ year: 2000 }, now), 'invalid');
assert.equal(eligibilityStatus(undefined), 'unconfirmed');
assert.equal(eligibilityStatus({ status: 'adult', policyVersion: 0 }), 'unconfirmed');
assert.equal(eligibilityStatus({ status: 'adult', policyVersion: AGE_POLICY_VERSION }), 'adult');
assert.equal(eligibilityStatus({ status: 'not-eligible', policyVersion: AGE_POLICY_VERSION }), 'not-eligible');
assert.equal(eligibilityStatus({ status: 'admin', policyVersion: AGE_POLICY_VERSION }), 'unconfirmed');
console.log('Adult eligibility screening checks passed.');
