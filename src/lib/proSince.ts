export function coerceDate(value: unknown): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === 'string' || typeof value === 'number') {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }
    if (typeof value === 'object') {
        const stamped = value as { toDate?: () => Date; seconds?: number };
        if (typeof stamped.toDate === 'function') {
            const date = stamped.toDate();
            return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
        }
        if (typeof stamped.seconds === 'number' && Number.isFinite(stamped.seconds)) {
            return new Date(stamped.seconds * 1000);
        }
    }
    return null;
}

export function earliestInstant(values: Array<Date | null | undefined>): Date | null {
    let best: Date | null = null;
    for (const value of values) {
        if (!value || Number.isNaN(value.getTime())) continue;
        if (!best || value.getTime() < best.getTime()) best = value;
    }
    return best;
}

export function paymentStartDate(data: {
    status?: unknown;
    paidAt?: unknown;
    createdAt?: unknown;
    initializedAt?: unknown;
} | null | undefined): Date | null {
    if (!data || data.status !== 'success') return null;
    return coerceDate(data.paidAt) || coerceDate(data.createdAt) || coerceDate(data.initializedAt);
}

export function formatProSince(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'Africa/Lagos',
    }).format(date);
}

export function proSinceLine(dates: Array<Date | null | undefined>): string | null {
    const earliest = earliestInstant(dates);
    if (!earliest) return null;
    return `Pro since ${formatProSince(earliest)}`;
}
