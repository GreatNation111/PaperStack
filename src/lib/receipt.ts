import { formatNaira } from '@/lib/pricingPlans';

export interface ReceiptDetails {
    planName: string;
    amount: number;
    validUntil: string | null;
    reference: string;
    method: string | null;
    paidAt: string | null;
}

export function readReceipt(payload: {
    success?: boolean;
    planName?: unknown;
    amount?: unknown;
    expiresAt?: unknown;
    reference?: unknown;
    method?: unknown;
    paidAt?: unknown;
} | null | undefined, fallbackReference = ''): ReceiptDetails | null {
    if (!payload?.success) return null;
    const planName = typeof payload.planName === 'string' ? payload.planName.trim() : '';
    const amount = Number(payload.amount);
    const reference = (typeof payload.reference === 'string' ? payload.reference.trim() : '') || fallbackReference.trim();
    if (!planName || !reference || !Number.isFinite(amount)) return null;
    const expiresAt = typeof payload.expiresAt === 'string' ? payload.expiresAt : null;
    const paidAt = typeof payload.paidAt === 'string' ? payload.paidAt : null;
    const method = typeof payload.method === 'string' && payload.method.trim() ? payload.method.trim() : null;
    return {
        planName,
        amount,
        validUntil: expiresAt,
        reference,
        method,
        paidAt,
    };
}

export function formatLagosDate(iso: string | null | undefined): string {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(date);
}

export function formatLagosWhen(iso: string | null | undefined): string {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const day = formatLagosDate(iso);
    const time = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(date);
    return `${day} · ${time}`;
}

export function receiptShareText(details: ReceiptDetails): string {
    const lines = [
        'PaperStack',
        details.planName,
        formatNaira(details.amount),
        details.validUntil ? `Valid until ${formatLagosDate(details.validUntil)}` : '',
        `Ref ${details.reference}`,
        details.method || '',
        details.paidAt ? formatLagosWhen(details.paidAt) : '',
    ];
    return lines.filter(Boolean).join('\n');
}

/** Decorative bars derived from the payment reference. Not a scannable code. */
export function barcodeBars(value: string): number[] {
    let seed = 2166136261;
    const text = value || 'paperstack';
    for (let i = 0; i < text.length; i += 1) {
        seed ^= text.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }
    const bars: number[] = [];
    for (let i = 0; i < 48; i += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        bars.push((seed % 3) + 1);
    }
    return bars;
}

/**
 * Thermal-printer feed: quick jumps, then a short hold, over `duration` seconds.
 * Times start at 0 and end at 1 so motion can play them as stepped keyframes.
 */
export function paperFeedKeyframes(height: number, steps = 14): { height: number[]; times: number[] } {
    const safe = Math.max(0, Math.round(height));
    if (safe <= 0) return { height: [0], times: [0] };
    const heightFrames = [0];
    const times = [0];
    for (let step = 1; step <= steps; step += 1) {
        const slotEnd = step / steps;
        const jumpEnd = (step - 1) / steps + (1 / steps) * 0.3;
        const next = Math.round((safe * step) / steps);
        heightFrames.push(next);
        times.push(jumpEnd);
        if (step < steps) {
            heightFrames.push(next);
            times.push(slotEnd);
        }
    }
    times[times.length - 1] = 1;
    return { height: heightFrames, times };
}
