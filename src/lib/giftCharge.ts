export function isGiftCharge(metadata: { gift?: unknown } | null | undefined, storedGift?: unknown): boolean {
    const flagged = (value: unknown) => value === true || value === 1 || value === '1' || value === 'true';
    return flagged(metadata?.gift) || flagged(storedGift);
}
