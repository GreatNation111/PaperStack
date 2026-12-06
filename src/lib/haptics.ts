/** Light tap. No-ops when the device has no vibration API. */
export function lightHaptic(duration = 10): void {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(duration);
        }
    } catch {
        // A few browsers expose vibrate and then throw.
    }
}
