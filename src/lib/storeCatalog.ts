/**
 * Play and App Store product ids. These are one-time purchases.
 * Web Paystack prices stay on the pricing config. Store list prices are higher
 * because the stores take a cut. The server grants Pro from the product id,
 * using the same plan length as the web plan, not from the price the client claims.
 */

export const STORE_PLAN_IDS = ['exam_week', 'semester', 'full_session'] as const;

export type StorePlanId = (typeof STORE_PLAN_IDS)[number];

export interface StorePlanListing {
    id: StorePlanId;
    name: string;
    /** Display price in naira. The store's local price is what the student is charged. */
    amount: number;
    period: string;
    detail: string;
    highlight: boolean;
}

export const STORE_PLANS: StorePlanListing[] = [
    {
        id: 'exam_week',
        name: 'Exam Week',
        amount: 1200,
        period: '7 days',
        detail: '7 days. One-time pass for a test week.',
        highlight: false,
    },
    {
        id: 'semester',
        name: 'Semester',
        amount: 2900,
        period: 'This semester',
        detail: 'Covers this semester’s tests, reminders, and exams. One-time. It does not renew.',
        highlight: true,
    },
    {
        id: 'full_session',
        name: 'Full Session',
        amount: 4900,
        period: 'This session',
        detail: 'Both semesters this academic year. One-time. It does not renew.',
        highlight: false,
    },
];

export function isStorePlanId(value: string): value is StorePlanId {
    return (STORE_PLAN_IDS as readonly string[]).includes(value);
}

export function storePriceNgn(planId: StorePlanId): number {
    const plan = STORE_PLANS.find((item) => item.id === planId);
    return plan ? plan.amount : 0;
}

/**
 * RevenueCat may send the store product id, a package id, or a prefixed id.
 * `exam_week`, `paperstack_exam_week`, and `custom:exam_week` all map to Exam Week.
 */
export function planIdFromStoreProduct(productId: unknown): StorePlanId | null {
    if (typeof productId !== 'string') return null;
    const tail = productId.trim().toLowerCase().split(/[:/]/).pop() || '';
    const normalized = tail.replace(/^paperstack_/, '').replace(/_ngn$/, '').replace(/-/g, '_');
    if (normalized === 'exam_week' || normalized === 'examweek') return 'exam_week';
    if (normalized === 'semester') return 'semester';
    if (normalized === 'full_session' || normalized === 'fullsession') return 'full_session';
    return null;
}
