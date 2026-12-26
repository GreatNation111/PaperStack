import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PRICING_CONFIG } from '../src/lib/pricingPlans.ts';
import { isGiftSend } from '../src/lib/giftCharge.ts';
import {
    EXAM_LEAD_DAYS,
    GIFT_CODE_LENGTH,
    HERO,
    HERO_ALTERNATIVES,
    NUDGE_DAYS,
    PAYSTACK_CHANNELS,
    REFERRAL_ONBOARDING_DAYS,
    REFERRAL_PAID_DAYS,
    extendExpiry,
    giftCodeOk,
    inQuietHours,
    inviteShareText,
    isSelfReferral,
    lagosDaysSince,
    makeCode,
    normalizeNgPhone,
    onboardingComplete,
    parseGiftRecipient,
    pickStudyCampaign,
    planGiftRedeem,
    planReferralReward,
    referralCodeOk,
    socialProofItems,
    visibleSocialProof,
} from '../src/lib/growth.ts';

const root = dirname(fileURLToPath(import.meta.url));
const project = join(root, '..');
const now = new Date('2026-06-01T08:30:00.000Z');
const examWeek = DEFAULT_PRICING_CONFIG.plans.find((plan) => plan.id === 'exam_week');
assert.ok(examWeek);

const invitee = {
    id: 'student-b',
    email: 'ada@school.edu',
    phone: '08031234567',
    referredByCode: 'abcd2345',
    name: 'Ada',
    departmentId: 'biology',
    level: '200L',
    profileIncomplete: false,
};
const inviter = {
    id: 'student-a',
    email: 'bola@school.edu',
    phone: '08039999999',
    premiumExpiresAt: null as Date | null,
};

assert.equal(referralCodeOk(invitee.referredByCode), true);
assert.equal(referralCodeOk('short'), false);
assert.equal(makeCode(GIFT_CODE_LENGTH, () => 0).length, GIFT_CODE_LENGTH);
assert.equal(giftCodeOk(makeCode(GIFT_CODE_LENGTH, () => 0)), true);

assert.equal(normalizeNgPhone('0803 123 4567'), '2348031234567');
assert.equal(normalizeNgPhone('+2348031234567'), '2348031234567');
assert.equal(isSelfReferral(
    { id: 'student-b', phone: '08031234567' },
    { id: 'student-a', phone: '+234 803 123 4567' },
), true);
assert.equal(isSelfReferral(invitee, inviter), false);
assert.equal(isSelfReferral(invitee, { ...inviter, id: invitee.id }), true);
assert.equal(isSelfReferral(invitee, { ...inviter, email: 'Ada@school.edu' }), true);

const onboarding = planReferralReward({
    invitee,
    inviter,
    grant: null,
    kind: 'onboarding',
    now,
});
assert.equal(onboarding.ok, true);
if (onboarding.ok) {
    assert.equal(onboarding.days, REFERRAL_ONBOARDING_DAYS);
    assert.equal(onboarding.days, 3);
    assert.equal(onboarding.joinedDelta, 1);
    assert.equal(onboarding.expiresAt.toISOString(), extendExpiry(null, now, 3).toISOString());
    assert.equal(onboarding.grant.onboardingGranted, true);
    assert.equal(onboarding.grant.paidGranted, false);
}

const repeat = planReferralReward({
    invitee,
    inviter,
    grant: { onboardingGranted: true, paidGranted: false },
    kind: 'onboarding',
    now,
});
assert.deepEqual(repeat, { ok: false, reason: 'already' });

const paid = planReferralReward({
    invitee,
    inviter: { ...inviter, premiumExpiresAt: extendExpiry(null, now, 3) },
    grant: { onboardingGranted: true, paidGranted: false },
    kind: 'paid',
    now,
});
assert.equal(paid.ok, true);
if (paid.ok) {
    assert.equal(paid.days, REFERRAL_PAID_DAYS);
    assert.equal(paid.days, 7);
    assert.equal(paid.joinedDelta, 0);
    assert.equal(paid.expiresAt.getTime() - extendExpiry(null, now, 3).getTime(), 7 * 24 * 60 * 60 * 1000);
}

const activeProExpiry = new Date('2026-12-01T00:00:00.000Z');
const onActivePro = planReferralReward({
    invitee,
    inviter: { ...inviter, premiumExpiresAt: activeProExpiry },
    grant: null,
    kind: 'onboarding',
    now,
});
assert.equal(onActivePro.ok, true);
if (onActivePro.ok) {
    assert.equal(onActivePro.days, REFERRAL_ONBOARDING_DAYS);
    assert.equal(onActivePro.expiresAt.toISOString(), extendExpiry(activeProExpiry, now, REFERRAL_ONBOARDING_DAYS).toISOString());
    assert.equal(onActivePro.expiresAt.getTime() - activeProExpiry.getTime(), REFERRAL_ONBOARDING_DAYS * 24 * 60 * 60 * 1000);
}

const lapsedExpiry = new Date(now.getTime() - 24 * 60 * 60 * 1000);
const afterLapse = planReferralReward({
    invitee,
    inviter: { ...inviter, premiumExpiresAt: lapsedExpiry },
    grant: null,
    kind: 'paid',
    now,
});
assert.equal(afterLapse.ok, true);
if (afterLapse.ok) {
    assert.equal(afterLapse.expiresAt.toISOString(), extendExpiry(lapsedExpiry, now, REFERRAL_PAID_DAYS).toISOString());
    assert.equal(afterLapse.expiresAt.getTime(), now.getTime() + REFERRAL_PAID_DAYS * 24 * 60 * 60 * 1000);
}

assert.deepEqual(planReferralReward({
    invitee: { ...invitee, departmentId: 'General' },
    inviter,
    grant: null,
    kind: 'onboarding',
    now,
}), { ok: false, reason: 'incomplete' });

assert.equal(planReferralReward({
    invitee: { ...invitee, departmentId: 'General' },
    inviter,
    grant: null,
    kind: 'paid',
    now,
}).ok, true);

assert.deepEqual(planReferralReward({
    invitee,
    inviter: { ...inviter, id: invitee.id },
    grant: null,
    kind: 'paid',
    now,
}), { ok: false, reason: 'self' });

assert.deepEqual(planReferralReward({
    invitee: { ...invitee, referredByCode: 'nope' },
    inviter,
    grant: null,
    kind: 'onboarding',
    now,
}), { ok: false, reason: 'missing' });

assert.equal(onboardingComplete(invitee), true);
for (const level of ['ND1','HND 2','400L']) assert.equal(onboardingComplete({...invitee,level}),true);
assert.equal(onboardingComplete({...invitee,level:'ND3'}),false);
assert.equal(onboardingComplete({ ...invitee, profileIncomplete: true }), false);

const openGift = planGiftRedeem({
    gift: {
        status: 'unredeemed',
        purchaserId: 'buyer',
        plan: examWeek,
    },
    recipient: { id: 'friend', email: 'friend@school.edu', premiumExpiresAt: null },
    purchaserEmail: 'buyer@school.edu',
    now,
});
assert.equal(openGift.ok, true);
if (openGift.ok) {
    assert.equal(openGift.expiresAt.toISOString(), extendExpiry(null, now, examWeek.durationDays).toISOString());
}

assert.deepEqual(planGiftRedeem({
    gift: { status: 'unredeemed', purchaserId: 'buyer', plan: examWeek },
    recipient: { id: 'buyer', email: 'buyer@school.edu' },
    purchaserEmail: 'buyer@school.edu',
    now,
}), { ok: false, reason: 'self' });

assert.deepEqual(planGiftRedeem({
    gift: { status: 'redeemed', purchaserId: 'buyer', plan: examWeek },
    recipient: { id: 'friend', email: 'friend@school.edu' },
    purchaserEmail: 'buyer@school.edu',
    now,
}), { ok: false, reason: 'used' });

assert.deepEqual(planGiftRedeem({
    gift: {
        status: 'unredeemed',
        purchaserId: 'buyer',
        recipientEmail: 'friend@school.edu',
        plan: examWeek,
    },
    recipient: { id: 'other', email: 'other@school.edu' },
    purchaserEmail: 'buyer@school.edu',
    now,
}), { ok: false, reason: 'email' });

assert.equal(planGiftRedeem({
    gift: {
        status: 'unredeemed',
        purchaserId: 'buyer',
        recipientPhone: '2348031111111',
        plan: examWeek,
    },
    recipient: { id: 'friend', email: 'friend@school.edu', phone: '08031111111' },
    purchaserEmail: 'buyer@school.edu',
    now,
}).ok, true);

assert.deepEqual(planGiftRedeem({
    gift: {
        status: 'unredeemed',
        purchaserId: 'buyer',
        recipientPhone: '2348031111111',
        plan: examWeek,
    },
    recipient: { id: 'friend', email: 'friend@school.edu', phone: '08032222222' },
    purchaserEmail: 'buyer@school.edu',
    now,
}), { ok: false, reason: 'phone' });

assert.deepEqual(parseGiftRecipient('ada@school.edu'), { email: 'ada@school.edu' });
assert.deepEqual(parseGiftRecipient(''), { open: true });
assert.equal('error' in parseGiftRecipient('123'), true);

const hidden = visibleSocialProof({ students: 12, papers: 4, questionsAnswered: 9 });
assert.deepEqual(socialProofItems(hidden), []);
const shown = visibleSocialProof({ students: 50, papers: 19, questionsAnswered: 40 });
assert.deepEqual(shown, { students: 50, papers: null, questionsAnswered: 40 });
assert.equal(visibleSocialProof({ students: 49.5 as unknown as number, papers: -3, questionsAnswered: 100 }).questionsAnswered, 100);

assert.deepEqual([...PAYSTACK_CHANNELS], ['bank_transfer', 'ussd', 'card']);
assert.equal(PAYSTACK_CHANNELS[0], 'bank_transfer');
assert.equal(PAYSTACK_CHANNELS.at(-1), 'card');
assert.equal(isGiftSend({ giftSend: true }, false), true);
assert.equal(isGiftSend({}, false), false);

assert.equal(inQuietHours(new Date('2026-06-01T21:30:00.000Z')), true);
assert.equal(inQuietHours(new Date('2026-06-01T04:30:00.000Z')), true);
assert.equal(inQuietHours(new Date('2026-06-01T06:30:00.000Z')), false);
assert.equal(inQuietHours(new Date('2026-06-01T07:00:00.000Z')), false);

const created = new Date('2026-05-31T10:00:00.000Z');
assert.equal(lagosDaysSince(created, now), 1);
const nudge = pickStudyCampaign({
    now,
    createdAt: created,
    nextExam: null,
    sentIds: [],
});
assert.equal(nudge?.id, 'nudge_1');
assert.equal(pickStudyCampaign({
    now,
    createdAt: created,
    nextExam: { courseCode: 'GSP 101', daysAway: 14 },
    sentIds: [],
})?.id, 'lead_14_gsp101');
assert.equal(pickStudyCampaign({
    now,
    createdAt: created,
    nextExam: { courseCode: 'GSP 101', daysAway: 14 },
    sentIds: ['lead_14_gsp101'],
})?.id, 'nudge_1');
assert.equal(pickStudyCampaign({
    now: new Date('2026-06-01T21:30:00.000Z'),
    createdAt: created,
    nextExam: { courseCode: 'GSP 101', daysAway: 1 },
    sentIds: [],
}), null);
assert.equal(pickStudyCampaign({
    now,
    createdAt: created,
    nextExam: { courseCode: 'GSP 101', daysAway: 2 },
    sentIds: ['nudge_1'],
    remindersEnabled: false,
}), null);
assert.ok(NUDGE_DAYS.includes(1) && EXAM_LEAD_DAYS.includes(14));

assert.match(HERO.sub, /Past questions for students across Nigeria/);
assert.match(HERO.titleAccent, /Read it before you write it/);
assert.equal(HERO_ALTERNATIVES.length, 2);
for (const line of [HERO.titleAccent, HERO.sub, ...HERO_ALTERNATIVES.flatMap((item) => [item.title, item.sub])]) {
    assert.doesNotMatch(line, /firebase|webhook|serverless|api\b|token/i);
    assert.doesNotMatch(line, /adult tertiary students|aged 18|18\+/i);
}
assert.match(inviteShareText('https://paperstack.ng/signup?ref=abcd2345'), /paperstack\.ng/);

const rules = readFileSync(join(project, 'firestore.rules'), 'utf8');
const createBlock = rules.slice(rules.indexOf('function userCreateFields()'), rules.indexOf('function userSelfUpdateFields()'));
const updateBlock = rules.slice(rules.indexOf('function userSelfUpdateFields()'), rules.indexOf('function callerUser()'));
for (const field of ['isPremium', 'premiumExpiresAt', 'referralCode', 'referralJoined', 'referredByCode', 'studyPushIds', 'lastStudyPushOn']) {
    assert.equal(updateBlock.includes(`'${field}'`), false, `${field} must stay off the client update list`);
}
assert.match(createBlock, /'referredByCode'/);
assert.match(rules, /request\.resource\.data\.isPremium == false/);
assert.match(rules, /referredByCode\.matches\('\^\[a-hjkmnp-z2-9\]\{8\}\$'\)/);
assert.match(rules, /match \/referral_grants\/\{grantId\} \{\s*allow read, write: if false;/);
assert.match(rules, /match \/referral_codes\/\{code\} \{\s*allow read, write: if false;/);
assert.match(rules, /match \/gifts\/\{giftId\} \{\s*allow read: if isAdmin\(\);\s*allow write: if false;/);

const premium = readFileSync(join(project, 'lib/premium.ts'), 'utf8');
assert.match(premium, /channels: \[\.\.\.PAYSTACK_CHANNELS\]/);
const webhook = readFileSync(join(project, 'api/paystack-webhook.ts'), 'utf8');
assert.match(webhook, /isGiftSend\(/);
assert.match(webhook, /fulfillGiftPurchase\(/);
assert.match(webhook, /applyReferralReward\(userId, 'paid', reference\)/);
const verify = readFileSync(join(project, 'api/paystack-verify.ts'), 'utf8');
assert.match(verify, /giftSent: true/);
assert.match(verify, /applyReferralReward\(userId, 'paid', reference\)/);
const referralServer = readFileSync(join(project, 'lib/referralGrant.ts'), 'utf8');
assert.match(referralServer, /planReferralReward\(/);
const giftServer = readFileSync(join(project, 'lib/giftGrant.ts'), 'utf8');
assert.match(giftServer, /planGiftRedeem\(/);
assert.match(giftServer, /isPremium: true/);

const appShell = readFileSync(join(project, 'src/app/App.tsx'), 'utf8');
assert.doesNotMatch(appShell, /\/preview\/receipt/);
assert.doesNotMatch(appShell, /Play again/);
assert.doesNotMatch(appShell, /Show reminder/);
const publicRoutes = readFileSync(join(project, 'src/public/PublicRoutes.tsx'), 'utf8');
const mainEntry = readFileSync(join(project, 'src/main.tsx'), 'utf8');
assert.match(publicRoutes, /import\.meta\.env\?\.DEV[\s\S]*ReceiptPreview/);
assert.match(mainEntry, /import\.meta\.env\.DEV && \(pathname === "\/preview\/paywall"/);
const receiptPreview = readFileSync(join(project, 'src/app/components/ReceiptPreview.tsx'), 'utf8');
assert.match(receiptPreview, /import\.meta\.env\?\.DEV !== true/);
assert.match(receiptPreview, /Play again/);
assert.match(receiptPreview, /Show reminder/);
for (const file of ['src/app/components/PaymentReceipt.tsx', 'src/app/components/PaymentCallback.tsx', 'src/app/components/ProPaywall.tsx', 'src/app/components/GiftRedeem.tsx']) {
    const source = readFileSync(join(project, file), 'utf8');
    assert.doesNotMatch(source, /Play again/);
    assert.doesNotMatch(source, /Show reminder/);
}

const vercel = readFileSync(join(project, 'vercel.json'), 'utf8');
assert.match(vercel, /"schedule": "0 7 \* \* \*"/);
assert.match(vercel, /\/api\/growth/);
assert.doesNotMatch(vercel, /api\/growth\.ts/);

console.log('growth checks passed');
