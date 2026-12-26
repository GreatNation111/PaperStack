import assert from 'node:assert/strict';
import { adultConfirmationValid, eligibilityStatus, AGE_POLICY_VERSION, validPendingAdultConfirmation, PENDING_ADULT_CONFIRMATION_MS } from '../src/lib/adultEligibility';

assert(adultConfirmationValid({ adultConfirmed: true, policyVersion: AGE_POLICY_VERSION }));
assert(adultConfirmationValid({ action: 'age-eligibility', adultConfirmed: true, policyVersion: AGE_POLICY_VERSION }));
for (const invalid of [
  null, false, [], {}, { adultConfirmed: false, policyVersion: 1 },
  { adultConfirmed: 'true', policyVersion: 1 }, { adultConfirmed: true, policyVersion: 2 },
  { confirmed: true, birthDate: '2014-06-01', policyVersion: 1 },
  { confirmed: true, birthDate: '2000-01-01', policyVersion: 1 },
  { adultConfirmed: true, birthDate: '2014-06-01', policyVersion: 1 },
  { adultConfirmed: true, confirmed: true, policyVersion: 1 },
]) assert.equal(adultConfirmationValid(invalid), false);
assert.equal(eligibilityStatus(undefined), 'unconfirmed');
assert.equal(eligibilityStatus({ status: 'adult', policyVersion: 0 }), 'unconfirmed');
assert.equal(eligibilityStatus({ status: 'adult', policyVersion: AGE_POLICY_VERSION, method: 'self-reported-age' }), 'adult');
assert.equal(eligibilityStatus({ status: 'adult', policyVersion: AGE_POLICY_VERSION, method: 'adult-self-attestation' }), 'adult');
assert.equal(eligibilityStatus({ status: 'not-eligible', policyVersion: AGE_POLICY_VERSION, method: 'self-reported-age' }), 'not-eligible');
assert.equal(eligibilityStatus({ status: 'not-eligible', policyVersion: 0 }), 'not-eligible');
assert.equal(eligibilityStatus({ status: 'admin', policyVersion: AGE_POLICY_VERSION }), 'unconfirmed');
const now = 1700000000000;
const pending = { uid: 'alice', acknowledgedAt: now, policyVersion: AGE_POLICY_VERSION };
assert(validPendingAdultConfirmation(pending, 'alice', now));
assert(!validPendingAdultConfirmation(pending, 'bob', now));
assert(!validPendingAdultConfirmation(pending, 'alice', now + PENDING_ADULT_CONFIRMATION_MS));
assert(!validPendingAdultConfirmation(pending, 'alice', now - 1));
assert(!validPendingAdultConfirmation({ ...pending, policyVersion: 2 }, 'alice', now));
assert(!validPendingAdultConfirmation(null, 'alice', now));
console.log('Adult attestation, legacy record and pending UID checks passed.');
