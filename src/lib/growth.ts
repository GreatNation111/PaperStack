import { addDays, computePlanExpiry, type ProPlan } from './pricingPlans.js';

/** Free Pro days for the inviter when a new student finishes setting up their profile. */
export const REFERRAL_ONBOARDING_DAYS = 3;
/** Onboarding rewards one inviter can receive in a Lagos day. Paid rewards are not capped here. */
export const REFERRAL_ONBOARDING_DAILY_CAP = 12;
/** Extra free Pro days for the inviter when that student pays for any plan. */
export const REFERRAL_PAID_DAYS = 7;

export const REFERRAL_CODE_LENGTH = 8;
export const GIFT_CODE_LENGTH = 10;

/** Hide a stat until the real count clears this. Lower numbers stay off the page. */
export const SOCIAL_PROOF_MIN_STUDENTS = 50;
export const SOCIAL_PROOF_MIN_PAPERS = 20;
export const SOCIAL_PROOF_MIN_ANSWERS = 40;

/** Paystack checkout order. Transfer and USSD before card. */
export const PAYSTACK_CHANNELS = ['bank_transfer', 'ussd', 'card'] as const;

/** Africa/Lagos quiet window. 22:00 inclusive through 07:00 exclusive. */
export const QUIET_START_HOUR = 22;
export const QUIET_END_HOUR = 7;
export const PUSH_DAILY_CAP = 1;

/** Calendar days after signup. Day 0 is the day they joined. */
export const NUDGE_DAYS = [1, 3, 7] as const;
/** Days before a paper when a reminder can go out, on top of the morning-of reminder. */
export const EXAM_LEAD_DAYS = [14, 7, 3, 1] as const;

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const HERO = {
    titleLead: 'PaperStack Nigeria.',
    titleAccent: 'Read it before you write it.',
    sub: 'Past questions for adult tertiary students across Nigeria. Open your course, see what comes up, and walk in ready.',
};

export const HERO_ALTERNATIVES = [
    {
        title: "Don't meet the course for the first time in the hall.",
        sub: 'Past questions for adult tertiary students across Nigeria. Free to open, sorted by course code, for the weeks you are writing.',
    },
    {
        title: 'The questions that already came out.',
        sub: 'Past questions for adult tertiary students across Nigeria. Revise one paper tonight and walk in like you have seen it before.',
    },
] as const;

const REF_STORAGE_KEY = 'paperstack_ref';
const GIFT_STORAGE_KEY = 'paperstack_gift';
const VALUE_MOMENT_KEY = 'paperstack_value_moment';

export function referralCodeOk(value: unknown): value is string {
    return typeof value === 'string' && new RegExp(`^[${CODE_ALPHABET}]{${REFERRAL_CODE_LENGTH}}$`).test(value);
}

export function giftCodeOk(value: unknown): value is string {
    return typeof value === 'string' && new RegExp(`^[${CODE_ALPHABET}]{${GIFT_CODE_LENGTH}}$`).test(value);
}

function cryptoRandom(): number {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj?.getRandomValues) {
        const buf = new Uint32Array(1);
        cryptoObj.getRandomValues(buf);
        return buf[0] / 0x100000000;
    }
    return Math.random();
}

export function makeCode(length: number, random: () => number = cryptoRandom): string {
    let out = '';
    for (let i = 0; i < length; i += 1) {
        const index = Math.min(CODE_ALPHABET.length - 1, Math.floor(random() * CODE_ALPHABET.length));
        out += CODE_ALPHABET[index];
    }
    return out;
}

/** Gmail dots and plus-tags are the same mailbox. Other addresses stay as typed. */
export function canonicalEmail(raw: unknown): string | null {
    const email = normalizeEmail(raw);
    if (!email) return null;
    const at = email.lastIndexOf('@');
    const local = email.slice(0, at);
    const domain = email.slice(at + 1);
    const host = domain === 'googlemail.com' ? 'gmail.com' : domain;
    if (host !== 'gmail.com') return email;
    const base = local.split('+')[0].replace(/\./g, '');
    return base ? `${base}@gmail.com` : null;
}

export function normalizeNgPhone(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    let digits = raw.replace(/\D/g, '');
    if (!digits) return null;
    if (digits.startsWith('0') && digits.length === 11) digits = `234${digits.slice(1)}`;
    else if (digits.length === 10) digits = `234${digits}`;
    if (!digits.startsWith('234') || digits.length < 12 || digits.length > 13) return null;
    return digits;
}

export function normalizeEmail(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const email = raw.trim().toLowerCase();
    if (!email || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email;
}

export function rememberReferralCode(raw: string | null | undefined): void {
    if (typeof sessionStorage === 'undefined') return;
    const code = String(raw || '').trim().toLowerCase();
    if (!referralCodeOk(code)) return;
    sessionStorage.setItem(REF_STORAGE_KEY, code);
}

export function clearReferralCode() {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(REF_STORAGE_KEY);
}

export function storedReferralCode(): string | null {
    if (typeof sessionStorage === 'undefined') return null;
    const code = sessionStorage.getItem(REF_STORAGE_KEY) || '';
    return referralCodeOk(code) ? code : null;
}

export function referralCreateFields(): { referredByCode?: string } {
    const code = storedReferralCode();
    return code ? { referredByCode: code } : {};
}

export function rememberGiftCode(raw: string | null | undefined): void {
    if (typeof sessionStorage === 'undefined') return;
    const code = String(raw || '').trim().toLowerCase();
    if (!giftCodeOk(code)) return;
    sessionStorage.setItem(GIFT_STORAGE_KEY, code);
}

export function storedGiftCode(): string | null {
    if (typeof sessionStorage === 'undefined') return null;
    const code = sessionStorage.getItem(GIFT_STORAGE_KEY) || '';
    return giftCodeOk(code) ? code : null;
}

export function clearStoredGiftCode(): void {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(GIFT_STORAGE_KEY);
}

export function markValueMoment(): void {
    try {
        localStorage.setItem(VALUE_MOMENT_KEY, '1');
    } catch {
        // Private mode can block storage. The prompt can wait.
    }
}

export function hasValueMoment(): boolean {
    try {
        return localStorage.getItem(VALUE_MOMENT_KEY) === '1';
    } catch {
        return false;
    }
}

export interface ReferralParty {
    id: string;
    email?: string | null;
    phone?: string | null;
}

export function isSelfReferral(invitee: ReferralParty, inviter: ReferralParty): boolean {
    if (!invitee.id || !inviter.id || invitee.id === inviter.id) return true;
    const inviteeEmail = canonicalEmail(invitee.email || '');
    const inviterEmail = canonicalEmail(inviter.email || '');
    if (inviteeEmail && inviterEmail && inviteeEmail === inviterEmail) return true;
    const inviteePhone = normalizeNgPhone(invitee.phone || '');
    const inviterPhone = normalizeNgPhone(inviter.phone || '');
    if (inviteePhone && inviterPhone && inviteePhone === inviterPhone) return true;
    return false;
}

export function onboardingComplete(user: {
    name?: string | null;
    departmentId?: string | null;
    level?: string | null;
    profileIncomplete?: boolean | null;
} | null): boolean {
    if (!user || user.profileIncomplete === true) return false;
    const name = String(user.name || '').trim();
    const departmentId = String(user.departmentId || '').trim();
    const level = String(user.level || '');
    if (!name || !departmentId || departmentId.toLowerCase() === 'general') return false;
    return /^(?:[1-9]00L?|H?ND[12])$/i.test(level.trim().replace(/\s+/g, ''));
}

export function extendExpiry(current: Date | null | undefined, now: Date, days: number): Date {
    const base = current && current.getTime() > now.getTime() ? current : now;
    return addDays(base, days);
}

export interface RewardGrantState {
    onboardingGranted: boolean;
    paidGranted: boolean;
}

export type RewardKind = 'onboarding' | 'paid';

export interface RewardPlanInput {
    invitee: {
        id: string;
        email?: string | null;
        phone?: string | null;
        referredByCode?: string | null;
        name?: string | null;
        departmentId?: string | null;
        level?: string | null;
        profileIncomplete?: boolean | null;
    } | null;
    inviter: {
        id: string;
        email?: string | null;
        phone?: string | null;
        premiumExpiresAt?: Date | null;
    } | null;
    grant: RewardGrantState | null;
    kind: RewardKind;
    now: Date;
}

export type RewardPlan =
    | { ok: false; reason: 'missing' | 'self' | 'incomplete' | 'already' | 'limit' }
    | {
        ok: true;
        inviterId: string;
        days: number;
        expiresAt: Date;
        joinedDelta: number;
        grant: RewardGrantState;
    };

/**
 * One onboarding reward and one paid reward per new account.
 * The inviter is never the same person as the new student.
 */
export function planReferralReward(input: RewardPlanInput): RewardPlan {
    const code = input.invitee?.referredByCode;
    if (!input.invitee || !referralCodeOk(code) || !input.inviter) {
        return { ok: false, reason: 'missing' };
    }
    if (isSelfReferral(input.invitee, input.inviter)) {
        return { ok: false, reason: 'self' };
    }
    const previous = input.grant || { onboardingGranted: false, paidGranted: false };
    if (input.kind === 'onboarding') {
        if (!onboardingComplete(input.invitee)) return { ok: false, reason: 'incomplete' };
        if (previous.onboardingGranted) return { ok: false, reason: 'already' };
    } else if (previous.paidGranted) {
        return { ok: false, reason: 'already' };
    }
    const days = input.kind === 'onboarding' ? REFERRAL_ONBOARDING_DAYS : REFERRAL_PAID_DAYS;
    const firstReward = !previous.onboardingGranted && !previous.paidGranted;
    return {
        ok: true,
        inviterId: input.inviter.id,
        days,
        expiresAt: extendExpiry(input.inviter.premiumExpiresAt, input.now, days),
        joinedDelta: firstReward ? 1 : 0,
        grant: {
            onboardingGranted: previous.onboardingGranted || input.kind === 'onboarding',
            paidGranted: previous.paidGranted || input.kind === 'paid',
        },
    };
}

export interface GiftDraft {
    status: 'unredeemed' | 'redeemed' | string;
    purchaserId: string;
    recipientEmail?: string | null;
    recipientPhone?: string | null;
    plan: ProPlan;
}

export type GiftRedeemPlan =
    | { ok: false; reason: 'missing' | 'used' | 'self' | 'email' | 'phone' }
    | { ok: true; expiresAt: Date; plan: ProPlan };

export function planGiftRedeem(input: {
    gift: GiftDraft | null;
    recipient: {
        id: string;
        email?: string | null;
        phone?: string | null;
        premiumExpiresAt?: Date | null;
    } | null;
    purchaserEmail?: string | null;
    purchaserPhone?: string | null;
    now: Date;
}): GiftRedeemPlan {
    if (!input.gift || !input.recipient?.id || !input.gift.purchaserId || !input.gift.plan) {
        return { ok: false, reason: 'missing' };
    }
    if (input.gift.status === 'redeemed') return { ok: false, reason: 'used' };
    if (input.gift.status !== 'unredeemed') return { ok: false, reason: 'missing' };
    if (isSelfReferral(input.recipient, {
        id: input.gift.purchaserId,
        email: input.purchaserEmail,
        phone: input.purchaserPhone,
    })) {
        return { ok: false, reason: 'self' };
    }
    const boundEmail = normalizeEmail(input.gift.recipientEmail || '');
    if (boundEmail && normalizeEmail(input.recipient.email || '') !== boundEmail) {
        return { ok: false, reason: 'email' };
    }
    const boundPhone = normalizeNgPhone(input.gift.recipientPhone || '');
    if (boundPhone && normalizeNgPhone(input.recipient.phone || '') !== boundPhone) {
        return { ok: false, reason: 'phone' };
    }
    return {
        ok: true,
        plan: input.gift.plan,
        expiresAt: computePlanExpiry({
            plan: input.gift.plan,
            now: input.now,
            currentExpiry: input.recipient.premiumExpiresAt,
        }),
    };
}

export function parseGiftRecipient(raw: unknown): { email?: string; phone?: string } | { error: string } | { open: true } {
    if (raw == null || (typeof raw === 'string' && !raw.trim())) return { open: true };
    if (typeof raw !== 'string') return { error: 'Enter their email or phone.' };
    const text = raw.trim();
    if (text.includes('@')) {
        const email = normalizeEmail(text);
        if (!email) return { error: 'That email does not look right.' };
        return { email };
    }
    const phone = normalizeNgPhone(text);
    if (!phone) return { error: 'Enter a Nigerian phone number.' };
    return { phone };
}

export interface SocialCounts {
    students: number;
    papers: number;
    questionsAnswered: number;
}

export interface VisibleSocialProof {
    students: number | null;
    papers: number | null;
    questionsAnswered: number | null;
}

export function visibleSocialProof(counts: SocialCounts): VisibleSocialProof {
    const whole = (value: number) => (Number.isInteger(value) && value >= 0 ? value : 0);
    const students = whole(counts.students);
    const papers = whole(counts.papers);
    const questionsAnswered = whole(counts.questionsAnswered);
    return {
        students: students >= SOCIAL_PROOF_MIN_STUDENTS ? students : null,
        papers: papers >= SOCIAL_PROOF_MIN_PAPERS ? papers : null,
        questionsAnswered: questionsAnswered >= SOCIAL_PROOF_MIN_ANSWERS ? questionsAnswered : null,
    };
}

export function socialProofItems(visible: VisibleSocialProof): { value: number; label: string }[] {
    const items: { value: number; label: string }[] = [];
    if (visible.students != null) items.push({ value: visible.students, label: visible.students === 1 ? 'student' : 'students' });
    if (visible.papers != null) items.push({ value: visible.papers, label: visible.papers === 1 ? 'paper' : 'papers' });
    if (visible.questionsAnswered != null) {
        items.push({
            value: visible.questionsAnswered,
            label: visible.questionsAnswered === 1 ? 'question answered' : 'questions answered',
        });
    }
    return items;
}

export interface LagosParts {
    year: string;
    month: string;
    day: string;
    hour: number;
}

export function lagosParts(date: Date): LagosParts {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const read = (type: string) => parts.find((part) => part.type === type)?.value || '';
    return {
        year: read('year'),
        month: read('month'),
        day: read('day'),
        hour: Number(read('hour')),
    };
}

export function lagosDateKey(date: Date): string {
    const parts = lagosParts(date);
    return `${parts.year}-${parts.month}-${parts.day}`;
}

export function inQuietHours(date: Date): boolean {
    const hour = lagosParts(date).hour;
    if (!Number.isInteger(hour)) return true;
    return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

export function lagosDaysSince(createdAt: Date, now: Date): number | null {
    if (Number.isNaN(createdAt.getTime()) || Number.isNaN(now.getTime())) return null;
    const start = lagosDateKey(createdAt);
    const today = lagosDateKey(now);
    const [ay, am, ad] = start.split('-').map(Number);
    const [by, bm, bd] = today.split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export interface StudyCampaign {
    id: string;
    title: string;
    body: string;
    path: string;
}

export function pickStudyCampaign(input: {
    now: Date;
    createdAt?: Date | null;
    nextExam?: { courseCode: string; daysAway: number } | null;
    sentIds: string[];
    alreadyPushedToday?: boolean;
    remindersEnabled?: boolean;
    pushEnabled?: boolean;
}): StudyCampaign | null {
    if (input.pushEnabled === false || input.remindersEnabled === false) return null;
    if (inQuietHours(input.now) || input.alreadyPushedToday) return null;
    const sent = new Set(input.sentIds);
    const exam = input.nextExam;
    if (exam && exam.daysAway > 0 && (EXAM_LEAD_DAYS as readonly number[]).includes(exam.daysAway)) {
        const id = `lead_${exam.daysAway}_${exam.courseCode.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
        if (!sent.has(id)) {
            const when = exam.daysAway === 1 ? 'tomorrow' : `in ${exam.daysAway} days`;
            return {
                id,
                title: `${exam.courseCode} is ${when}`,
                body: exam.daysAway >= 7
                    ? 'Open one past question before the week gets loud.'
                    : 'Open a past question for it tonight.',
                path: '/past-questions',
            };
        }
    }
    if (input.createdAt) {
        const age = lagosDaysSince(input.createdAt, input.now);
        if (age != null && (NUDGE_DAYS as readonly number[]).includes(age)) {
            const id = `nudge_${age}`;
            if (!sent.has(id)) {
                const copy = age === 1
                    ? { title: 'One paper tonight', body: 'Open a past question for a course you are writing.' }
                    : age === 3
                        ? { title: 'Still on track?', body: 'Revise one question from a paper you already opened.' }
                        : { title: 'A week in', body: 'The questions that come back are the ones to read first.' };
                return { id, ...copy, path: '/home' };
            }
        }
    }
    return null;
}

export function inviteShareText(url: string): string {
    const code = /[?&]ref=([a-z2-9]{8})(?:&|$)/.exec(url)?.[1];
    return `I'm using PaperStack for past questions. It's free to join: ${url}` +
        (referralCodeOk(code) ? `\nIf the link doesn't fill it in, enter invite code ${code} at signup.` : '');

}

export function giftSendText(planName: string, url: string): string {
    const name = planName.trim() || 'Pro';
    return `I paid for your PaperStack Pro (${name}). Open this to start it: ${url}`;
}

export function formatCount(value: number): string {
    return Math.round(value).toLocaleString('en-NG');
}
