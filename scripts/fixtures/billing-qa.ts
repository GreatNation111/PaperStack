// Prelaunch characterization: executes the ACTUAL payment grant and refund logic
// against an isolated in-memory DB. A failing check is a launch blocker, not an
// assertion that the observed buggy behavior is the desired behavior.
import { adminDb } from '../../lib/firebaseAdmin';
import { grantPremiumFromPayment, isPremiumActive } from '../../lib/premium';
import { applyRevenueCatEvent, readRevenueCatEvent } from '../../lib/revenueCat';
import { DEFAULT_PRICING_CONFIG } from '../../src/lib/pricingPlans';

const db = adminDb();
const RealDate = Date;
let now = RealDate.parse('2026-12-26T12:00:00Z');
class FrozenDate extends RealDate {
    constructor(...args: any[]) { super(...(args.length ? args : [now]) as [any]); }
    static now() { return now; }
}
globalThis.Date = FrozenDate as DateConstructor;
globalThis.fetch = async () => { throw Error('External network forbidden in billing fixture'); };
delete process.env.REVENUECAT_ALLOW_SANDBOX;

const day = 86400000;
const examWeek = DEFAULT_PRICING_CONFIG.plans.find(p => p.id === 'exam_week')!;
const semester = DEFAULT_PRICING_CONFIG.plans.find(p => p.id === 'semester')!;
const results: Array<{ check: string; actual: unknown; expected: unknown; result: 'PASS' | 'BLOCKED' }> = [];
const data = async (path: string) => (await db.doc(path).get()).data();
function check(name: string, actual: unknown, expected: unknown) {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ check: name, actual, expected, result: pass ? 'PASS' : 'BLOCKED' });
}
async function seed(uid: string, extra: Record<string, unknown> = {}) {
    await db.doc('users/' + uid).set({ name: 'Fixture student', departmentId: 'General', level: '100L', isPremium: false, ...extra });
    await db.doc('contributors/' + uid).set({ name: 'Fixture user', isPremium: false });
}
const rc = (uid: string, txn: string, type = 'NON_RENEWING_PURCHASE', opts: Record<string, unknown> = {}) =>
    readRevenueCatEvent({ event: {
        id: 'event-' + txn + '-' + type, type, app_user_id: uid, transaction_id: txn,
        product_id: 'exam_week', store: 'PLAY_STORE', environment: 'PRODUCTION',
        purchased_at_ms: now, cancel_reason: type === 'CANCELLATION' ? 'CUSTOMER_SUPPORT' : '', ...opts,
    } })!;
const web = (uid: string, ref: string, plan = examWeek, extra: Partial<Parameters<typeof grantPremiumFromPayment>[0]> = {}) =>
    grantPremiumFromPayment({ userId: uid, reference: ref, amount: plan.amount, plan, ...extra });
async function status(uid: string) {
    const u = await data('users/' + uid);
    return {
        active: isPremiumActive(u),
        days: u?.premiumExpiresAt?.toDate ? (u.premiumExpiresAt.toDate().getTime() - now) / day : null,
        badge: (await data('contributors/' + uid))?.isPremium,
        plan: u?.premiumPlanId,
        autoRenew: u?.autoRenew,
    };
}

async function main() {
    // Proposed policy: pay for a second seven-day pass, preserve the seven
    // paid days remaining when either provider refunds its one purchase.
    await seed('fixture-web-first');
    await web('fixture-web-first', 'ps_fixture_w1');
    await applyRevenueCatEvent(rc('fixture-web-first', 'fixture_r1'));
    check('Web → store, two distinct purchases stack', (await status('fixture-web-first')).days, 14);
    await applyRevenueCatEvent(rc('fixture-web-first', 'fixture_r1', 'CANCELLATION'));
    let s = await status('fixture-web-first');
    check('Refund latest store pass keeps valid web pass active', { active: s.active, days: s.days }, { active: true, days: 7 });
    check('Unrelated verified web receipt remains successful', (await data('payments/ps_fixture_w1'))?.status, 'success');
    await applyRevenueCatEvent(rc('fixture-web-first', 'fixture_r1', 'CANCELLATION'));
    check('Repeated refund cannot change paid access', (await status('fixture-web-first')).days, 7);
    await applyRevenueCatEvent(rc('fixture-web-first', 'fixture_r1', 'NON_RENEWING_PURCHASE', { id: 'fixture_retry' }));
    s = await status('fixture-web-first');
    check('Grant retry cannot desync contributor badge from access', s.badge, s.active);
    await applyRevenueCatEvent(rc('fixture-web-first', 'fixture_r1_rebuy'));
    check('New purchase never resurrects refunded days', (await status('fixture-web-first')).days, 14);

    await seed('fixture-rc-first');
    await applyRevenueCatEvent(rc('fixture-rc-first', 'fixture_r2'));
    await web('fixture-rc-first', 'ps_fixture_w2');
    check('Store → web, two distinct purchases stack', (await status('fixture-rc-first')).days, 14);
    await applyRevenueCatEvent(rc('fixture-rc-first', 'fixture_r2', 'CANCELLATION'));
    s = await status('fixture-rc-first');
    check('Refund older store pass removes just its entitlement', { active: s.active, days: s.days }, { active: true, days: 7 });

    // Duplicate transaction vs repeat purchase with distinct store receipt.
    await seed('fixture-repeat');
    await applyRevenueCatEvent(rc('fixture-repeat', 'fixture_r3'));
    await applyRevenueCatEvent(rc('fixture-repeat', 'fixture_r3', 'INITIAL_PURCHASE', { id: 'fixture_other_event_id' }));
    check('Same transaction, different webhook id does not extend twice', (await status('fixture-repeat')).days, 7);
    now += 8 * day;
    check('Timed pass no longer grants access after expiration', (await status('fixture-repeat')).active, false);
    await applyRevenueCatEvent(rc('fixture-repeat', 'fixture_r4'));
    check('Same SKU with different receipt after expiry grants fresh seven days', (await status('fixture-repeat')).days, 7);

    await seed('fixture-sandbox');
    const sandbox = await applyRevenueCatEvent(rc('fixture-sandbox', 'fixture_sb', 'NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));
    check('Sandbox skipped by default', sandbox, { action: 'ignore', reason: 'sandbox' });
    check('Default sandbox creates no receipt', Boolean(await data('payments/rc_fixture_sb')), false);
    check('Default sandbox creates no premium access', (await status('fixture-sandbox')).active, false);
    // This override is confined to this process and fake database. This verifies
    // the current flag marks receipts, NOT that a shared production backend is safe.
    process.env.REVENUECAT_ALLOW_SANDBOX = '1';
    await applyRevenueCatEvent(rc('fixture-sandbox', 'fixture_sb', 'NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));
    check('Explicit fixture-only sandbox marks its receipt', (await data('payments/rc_fixture_sb'))?.sandbox, true);
    delete process.env.REVENUECAT_ALLOW_SANDBOX;

    // A refund before its purchase or without a matched receipt must not revoke
    // an unrelated legacy/gift/reward/manual grant.
    await seed('fixture-unknown', { isPremium: true, premiumExpiresAt: new Date(now + 10 * day) });
    await applyRevenueCatEvent(rc('fixture-unknown', 'fixture_never_granted', 'CANCELLATION'));
    check('Unknown transaction refund does not revoke unrelated grant', (await status('fixture-unknown')).active, true);
    await applyRevenueCatEvent(rc('fixture-unknown', 'fixture_never_granted'));
    s = await status('fixture-unknown');
    check('Out-of-order refunded purchase must not extend unrelated valid days', { active: s.active, days: s.days }, { active: true, days: 10 });

    await seed('fixture-renew');
    await web('fixture-renew', 'ps_fixture_renew', semester, { authorization: { authorization_code: 'fixture-only', reusable: true }, autoRenew: true });
    await applyRevenueCatEvent(rc('fixture-renew', 'fixture_renew'));
    const renewed = await data('users/fixture-renew');
    // Current autoRenew.ts reads premiumPlanId; future solution must store and
    // use separate consented web renewal plan, not infer from displayed plan.
    const effectiveRenewalPlan = renewed?.renewalPlanId ?? renewed?.premiumPlanId;
    check('Native purchase does not change independently consented web renewal plan',
        { enabled: renewed?.autoRenew, plan: effectiveRenewalPlan }, { enabled: true, plan: 'semester' });

    await seed('fixture-owner');
    await seed('fixture-wrong', { isPremium: true, premiumExpiresAt: new Date(now + 5 * day) });
    await applyRevenueCatEvent(rc('fixture-owner', 'fixture_cross'));
    // In this intentionally mismatched, synthetic event, accept rejection or
    // ignore. Do not poison an existing receipt or debit the wrong account.
    try { await applyRevenueCatEvent(rc('fixture-wrong', 'fixture_cross', 'CANCELLATION')); } catch {}
    check('Mismatched refund event cannot replace recorded receipt owner',
        (await data('payments/rc_fixture_cross'))?.userId, 'fixture-owner');
    check('Mismatched refund cannot revoke unrelated student access', (await status('fixture-wrong')).active, true);

    console.table(results);
    const blocked = results.filter(row => row.result === 'BLOCKED');
    if (blocked.length) {
        console.error('STORE LAUNCH BLOCKED: ' + blocked.length + '/' + results.length +
            ' proposed security/accounting checks failed. Fixture only; no live billing calls.');
        process.exitCode = 2;
    } else {
        console.log('All isolated checks passed. Actual store, signed device and reconciliation tests remain required.');
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
