import { isNativeApp } from '@/native/platform';

/** Light tap. Uses the system vibrator, and the Capacitor haptic engine inside the store app. */
export function lightHaptic(duration = 10): void {
    if (isNativeApp()) {
        void import('@/native/haptics').then(({ tapHaptic }) => tapHaptic()).catch(() => undefined);
        return;
    }
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(duration);
        }
    } catch {
        // A few browsers expose vibrate and then throw.
    }
}
