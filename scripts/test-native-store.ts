import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addDays, computePlanExpiry, DEFAULT_PRICING_CONFIG } from '../src/lib/pricingPlans.ts';
import { planIdFromStoreProduct, STORE_PLANS, storePriceNgn } from '../src/lib/storeCatalog.ts';
import { decideRevenueCatAction, firebaseUidOk, isValidRevenueCatAuthorization, readRevenueCatEvent } from '../lib/revenueCat.ts';
import { isSelfServiceDelete } from '../lib/accountDeletion.ts';
import { isAllowedApiOrigin } from '../lib/http.ts';
import { nativePathFromUrl, pathFromPushData } from '../src/native/deepLinks.ts';

import { androidSystemBarAppearance, clampPaperZoom, nativeBackAction, visibleViewportHeight } from '../src/native/experience.ts';
import { usesAndroidNavigation, usesIOSStudentScrollChrome } from '../src/native/platform.ts';

const viewport = { layoutHeight: 844, restingHeight: 844, keyboardHeight: 300 };
assert.equal(visibleViewportHeight(viewport), 544);
assert.equal(visibleViewportHeight({ ...viewport, layoutHeight: 544, visualHeight: 544 }), 544);
assert.equal(visibleViewportHeight({ ...viewport, keyboardHeight: 0, visualHeight: 422, visualScale: 2 }), 844);
assert.equal(visibleViewportHeight({ ...viewport, keyboardHeight: 0, visualHeight: 844 }), 844);
const detail = { keyboard: false, overlay: false, reader: false, canGoBack: false, path: '/stacky', signedIn: true };
assert.equal(nativeBackAction(detail), 'home');
assert.equal(nativeBackAction({ ...detail, path: '/home' }), 'minimize');
assert.equal(nativeBackAction({ ...detail, canGoBack: true }), 'history');
assert.equal(nativeBackAction({ ...detail, canGoBack: true, reader: true }), 'reader');
assert.equal(nativeBackAction({ ...detail, canGoBack: true, reader: true, overlay: true }), 'overlay');
assert.equal(nativeBackAction({ ...detail, canGoBack: true, reader: true, overlay: true, keyboard: true }), 'keyboard');
assert.equal(clampPaperZoom(0.1), 0.5);
assert.equal(clampPaperZoom(3), 2);
assert.equal(clampPaperZoom(1.234), 1.23);
assert.match(readFileSync('index.html', 'utf8'), /viewport-fit=cover/);
assert.doesNotMatch(readFileSync('index.html', 'utf8'), /user-scalable=no|maximum-scale=1/);
assert.match(readFileSync('src/styles/native-experience.css', 'utf8'), /data-ps-native/);
// Android presentation is shared by Android Chromium/PWA and the store shell;
// iOS (including an Android-looking UA inside its native shell) stays unchanged.
assert.equal(usesAndroidNavigation('android', ''), true);
assert.equal(usesAndroidNavigation('web', 'Mozilla/5.0 (Linux; Android 15; Pixel 8)'), true);
assert.equal(usesAndroidNavigation('web', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'), false);
assert.equal(usesAndroidNavigation('web', 'Mozilla/5.0 (X11; Linux x86_64)'), false);
assert.equal(usesAndroidNavigation('ios', 'Android'), false);
assert.equal(usesIOSStudentScrollChrome('ios', ''), true);
assert.equal(usesIOSStudentScrollChrome('web', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', 'iPhone', 5), true);
assert.equal(usesIOSStudentScrollChrome('web', 'Mozilla/5.0 (iPad; CPU OS 18_0)', 'iPad', 5), true);
assert.equal(usesIOSStudentScrollChrome('web', 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'MacIntel', 5), true);
assert.equal(usesIOSStudentScrollChrome('web', 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'MacIntel', 0), false);
assert.equal(usesIOSStudentScrollChrome('web', 'Mozilla/5.0 (X11; Linux x86_64)', 'Linux x86_64', 0), false);
assert.equal(usesIOSStudentScrollChrome('android', 'iPhone', 'iPhone', 5), false);
const studentNavSource = readFileSync('src/app/components/BottomNav.tsx', 'utf8');
assert.match(studentNavSource, /usesIOSStudentScrollChrome\(\)/);
assert.match(studentNavSource, /setAttribute\('data-ps-ios-student', ''\)/);
assert.match(studentNavSource, /removeAttribute\('data-ps-ios-student'\)/);
const nativeExperienceCss = readFileSync('src/styles/native-experience.css', 'utf8');
assert.match(nativeExperienceCss, /html\[data-ps-ios-student\] > body \{ scrollbar-width: none; \}/);
assert.match(nativeExperienceCss, /html\[data-ps-ios-student\] > body::-webkit-scrollbar\s*\{\s*display: none;/);
const capacitorView = readFileSync('ios/App/App/CapacitorView.swift', 'utf8');
assert.match(capacitorView, /webView\?\.scrollView\.showsVerticalScrollIndicator = false/);
assert.match(capacitorView, /PaperStackBridgeViewController\(\)/);
assert.doesNotMatch(capacitorView, /isScrollEnabled\s*=\s*false/);

assert.deepEqual(androidSystemBarAppearance('/home', false), { statusDark: false, navigationDark: false });
assert.deepEqual(androidSystemBarAppearance('/home', true), { statusDark: true, navigationDark: true });
assert.deepEqual(androidSystemBarAppearance('/timetable', false), { statusDark: true, navigationDark: false });
assert.deepEqual(androidSystemBarAppearance('/repeated-questions', false), { statusDark: true, navigationDark: false });
assert.deepEqual(androidSystemBarAppearance('/study-card', false), { statusDark: true, navigationDark: true });
const navigationCss = readFileSync('src/app/components/student-navigation.css', 'utf8');
assert.match(navigationCss, /\.ps-titlebar\[data-android=true\], \.ps-android-detail-bar\[data-android=true\]\s*\{\s*position:\s*sticky/);
assert.doesNotMatch(navigationCss, /\.ps-titlebar\[data-android=true\]\s*\{[^}]*position:\s*static/);
assert.match(navigationCss, /--ps-android-nav-space:\s*calc\(80px \+ env\(safe-area-inset-bottom, 0px\)\)/);
assert.match(navigationCss, /\.ps-titlebar\[data-compact=true\]\[data-android=false\]/);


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
assert.equal(firebaseUidOk('student-1'), true);
assert.equal(firebaseUidOk('$RCAnonymousID:abc'), false);
assert.equal(firebaseUidOk('users/victim'), false);

const sandbox = readRevenueCatEvent({
    event: {
        type: 'NON_RENEWING_PURCHASE',
        id: 'evt_sbx',
        app_user_id: 'student-1',
        product_id: 'semester',
        transaction_id: 'txn_sbx',
        environment: 'SANDBOX',
    },
});
assert.ok(sandbox);
assert.equal(decideRevenueCatAction(sandbox).action, 'ignore');
assert.equal(decideRevenueCatAction(sandbox, { allowSandbox: true }).action, 'grant');

assert.equal(isSelfServiceDelete({ querySelf: '1' }), true);
assert.equal(isSelfServiceDelete({ url: '/api/delete-account', querySelf: undefined }), true);
assert.equal(isSelfServiceDelete({ url: '/api/admin-delete-user', querySelf: undefined }), false);
assert.equal(isSelfServiceDelete({ url: '/api/admin-delete-user?self=0' }), false);
assert.equal(isAllowedApiOrigin('https://localhost'), true);
assert.equal(isAllowedApiOrigin('capacitor://localhost'), true);
assert.equal(isAllowedApiOrigin('https://evil.example'), false);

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
assert.equal(nativePathFromUrl('https://paperstack.ng/signup'), '/signup');
assert.equal(nativePathFromUrl('https://example.org/share/CSC101'), null);
assert.equal(nativePathFromUrl('http://paperstack.ng/share/CSC101'), null);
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
