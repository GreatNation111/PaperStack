import assert from 'node:assert/strict';
import { canonicalEmail, makeCode, REFERRAL_ONBOARDING_DAILY_CAP, isSelfReferral } from '../src/lib/growth.ts';
import { checkoutRecordMatches, storedGiftCode } from '../lib/premium.ts';
import { bearerSecretOk, isAllowedApiOrigin, publicErrorMessage } from '../lib/http.ts';
import { escapeHtml } from '../src/lib/paperShare.ts';

assert.equal(canonicalEmail('A.B+tag@gmail.com'), 'ab@gmail.com');
assert.equal(canonicalEmail('ab@googlemail.com'), 'ab@gmail.com');
assert.equal(canonicalEmail('Ada@school.edu'), 'ada@school.edu');
assert.equal(isSelfReferral(
    { id: 'a', email: 'ada.student+1@gmail.com' },
    { id: 'b', email: 'adastudent@gmail.com' },
), true);
assert.equal(isSelfReferral(
    { id: 'a', email: 'ada@school.edu' },
    { id: 'b', email: 'ada.other@school.edu' },
), false);

const code = makeCode(10);
assert.equal(code.length, 10);
assert.match(code, /^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/);
assert.ok(REFERRAL_ONBOARDING_DAILY_CAP >= 8);

assert.equal(checkoutRecordMatches({ userId: 'u', planId: 'semester', amount: 2400, status: 'initialized' }, 'u'), true);
assert.equal(checkoutRecordMatches(null, 'u'), false);
assert.equal(checkoutRecordMatches({ userId: 'other', planId: 'semester', amount: 2400, status: 'initialized' }, 'u'), false);
assert.equal(checkoutRecordMatches({ userId: 'u', planId: 'semester', amount: 2400, status: 'refunded' }, 'u'), false);
assert.equal(storedGiftCode({ giftCode: 'abcdefghij' }, 'abcdefghij'), 'abcdefghij');
assert.equal(storedGiftCode({ giftCode: 'abcdefghij' }, 'zzzzzzzzzz'), '');
assert.equal(storedGiftCode({}, 'abcdefghij'), '');

assert.equal(bearerSecretOk('Bearer secret-value', 'secret-value'), true);
assert.equal(bearerSecretOk('Bearer secret-value', 'other-value'), false);
assert.equal(bearerSecretOk('Bearer secret-value', ''), false);
assert.equal(isAllowedApiOrigin('https://paperstack.ng'), true);
assert.equal(isAllowedApiOrigin('https://www.paperstack.ng'), true);
assert.equal(isAllowedApiOrigin('https://admin.paperstack.ng'), true);
assert.equal(isAllowedApiOrigin('https://localhost'), true);
assert.equal(isAllowedApiOrigin('capacitor://localhost'), true);
assert.equal(isAllowedApiOrigin('http://localhost:5173'), true);
assert.equal(isAllowedApiOrigin('https://evil.example'), false);
process.env.VERCEL_ENV = 'production';
assert.equal(isAllowedApiOrigin('https://paperstack-git-preview.vercel.app'), false);
process.env.VERCEL_ENV = 'preview';
assert.equal(isAllowedApiOrigin('https://paperstack-git-preview.vercel.app'), true);
delete process.env.VERCEL_ENV;

assert.equal(publicErrorMessage(new Error('PAYSTACK_SECRET_KEY is not configured.'), 'fallback', 500), 'fallback');
assert.equal(publicErrorMessage(new Error('Pick a plan.'), 'fallback', 400), 'Pick a plan.');
assert.equal(escapeHtml(`<script>"'</script>`), '&lt;script&gt;&quot;&#39;&lt;/script&gt;');

console.log('security checks passed');
