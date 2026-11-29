function flagged(value: unknown): boolean {
    return value === true || value === 'true' || value === 1 || value === '1';
}

export function isGiftCharge(metadata: { gift?: unknown } | null | undefined, storedGift?: unknown): boolean {
    return flagged(metadata?.gift) || flagged(storedGift);
}

/** A student paying for someone else's plan. The buyer does not receive Pro. */
export function isGiftSend(metadata: { giftSend?: unknown } | null | undefined, storedGiftSend?: unknown): boolean {
    return flagged(metadata?.giftSend) || flagged(storedGiftSend);
}
