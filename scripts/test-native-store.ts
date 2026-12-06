import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addDays, computePlanExpiry, DEFAULT_PRICING_CONFIG } from '../src/lib/pricingPlans.ts';
import { planIdFromStoreProduct, STORE_PLANS, storePriceNgn } from '../src/lib/storeCatalog.ts';
import { decideRevenueCatAction, isValidRevenueCatAuthorization, readRevenueCatEvent } from '../lib/revenueCat.ts';
import { nativePathFromUrl, pathFromPushData } from '../src/native/deepLinks.ts';

assert.deepEqual(STORE_PLANS.map((plan) => plan.amount), [1200, 2900, 4900]);
assert.equal(storePriceNgn('semester'), 2900);
assert.equal(planIdFromStoreProduct('exam_week'), 'exam_week');
assert.equal(planIdFromStoreProduct('paperstack_full_session'), 'full_session');
assert.equal(planIdFromStoreProduct('custom:semester'), 'semester');
assert.equal(planIdFromStoreProduct('unknown'), null);

const secret = 'rc-secret';
assert.equal(isValidRevenueCatAuthorization('rc-secret', secret), true);
assert.equal(isValidRevenueCatAuthorization('Bearer rc-secret', secret), true);
assert.equal(isValidRevenueCatAuthorization('Bearer wrong', secret), false);
assert.equal(isValidRevenueCatAuthorization('rc-secret', ''), false);
assert.equal(isValidRevenueCatAuthorization(undefined, secret), false);

const grant = readRevenueCatEvent({
    event: {
        type: 'NON_RENEWING_PURCHASE',
        id: 'evt_1',
        app_user_id: 'student-1',
        product_id: 'semester',
        transaction_id: 'txn_1',
        store: 'PLAY_STORE',
        purchased_at_ms: Date.parse('2026-05-01T00:00:00.000Z'),
    },
});
assert.ok(grant);
const decision = decideRevenueCatAction(grant);
assert.equal(decision.action, 'grant');
if (decision.action === 'grant') {
    assert.equal(decision.planId, 'semester');
    assert.equal(decision.reference, 'rc_txn_1');
    assert.equal(decision.amount, 2900);
    assert.equal(decision.userId, 'student-1');
}

const again = decideRevenueCatAction({
    ...grant,
    type: 'INITIAL_PURCHASE',
    transactionId: 'txn_1',
});
assert.equal(again.action, 'grant');

assert.deepEqual(decideRevenueCatAction({ ...grant, type: 'TEST', appUserId: '', productId: '' }), { action: 'ignore', reason: 'test' });
assert.equal(decideRevenueCatAction({ ...grant, appUserId: '$RCAnonymousID:abc' }).action, 'ignore');
assert.equal(decideRevenueCatAction({ ...grant, productId: 'monthly_sub' }).action, 'ignore');

const refund = decideRevenueCatAction({ ...grant, type: 'CANCELLATION', cancelReason: 'CUSTOMER_SUPPORT' });
assert.equal(refund.action, 'revoke');
const unsubscribe = decideRevenueCatAction({ ...grant, type: 'CANCELLATION', cancelReason: 'UNSUBSCRIBE' });
assert.equal(unsubscribe.action, 'ignore');

const semester = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'semester');
const examWeek = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'exam_week');
assert.ok(semester && examWeek);
const now = new Date('2026-05-01T00:00:00.000Z');
const currentExpiry = new Date('2026-06-01T00:00:00.000Z');
const extended = computePlanExpiry({ plan: examWeek, now, currentExpiry });
assert.equal(extended.getTime() - currentExpiry.getTime(), addDays(currentExpiry, 7).getTime() - currentExpiry.getTime());
assert.equal(extended.getTime() - currentExpiry.getTime(), 7 * 24 * 60 * 60 * 1000);

assert.equal(nativePathFromUrl('https://paperstack.ng/share/CSC101'), '/view-paper/CSC101');
assert.equal(nativePathFromUrl('paperstack://share/CSC101'), '/view-paper/CSC101');
assert.equal(nativePathFromUrl('https://paperstack.ng/gift/abcd234567'), '/gift/abcd234567');
assert.equal(nativePathFromUrl('https://paperstack.ng/signup?ref=abcd2345'), '/signup?ref=abcd2345');
assert.equal(nativePathFromUrl('https://paperstack.ng/premium'), null);
assert.equal(nativePathFromUrl('https://paperstack.ng/share/bad id'), null);
assert.equal(pathFromPushData({ link: '/timetable' }), '/timetable');
assert.equal(pathFromPushData({ link: 'https://paperstack.ng/timetable' }), null);

const vercel = readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');
assert.match(vercel, /\/api\/revenuecat-webhook/);
assert.match(vercel, /paystack-webhook\?revenuecat=1/);
assert.match(vercel, /\/api\/delete-account/);
assert.match(vercel, /admin-delete-user\?self=1/);

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /accountDeletionRequested/);
assert.match(rules, /function deletionRequestOk\(\)/);

const pkg = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
assert.match(pkg, /"cap:sync": "cap sync"/);
assert.match(pkg, /"build:native": "npm run build && cap sync"/);

console.log('native store checks passed');
