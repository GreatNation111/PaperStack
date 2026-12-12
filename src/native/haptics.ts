import { isNativeApp } from './platform';

let lastTapAt = 0;

/** Light tap on native. No-op in the browser and the PWA. */
export async function tapHaptic(): Promise<void> {
    if (!isNativeApp()) return;
    const now = Date.now();
    if (now - lastTapAt < 45) return;
    lastTapAt = now;
    try {
        const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
        await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
        // A missing vibrator should not block the tap.
    }
}

export async function confirmHaptic(): Promise<void> {
    if (!isNativeApp()) return;
    try {
        const { Haptics, NotificationType } = await import('@capacitor/haptics');
        await Haptics.notification({ type: NotificationType.Warning });
    } catch {
        // Ignore.
    }
}

/** Presses on buttons and links get a light tap without editing each component. */
export function installPressHaptics(): void {
    if (!isNativeApp() || typeof document === 'undefined') return;
    document.addEventListener('pointerdown', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (!target.closest('button, a, [role="button"], [role="switch"]')) return;
        void tapHaptic();
    }, { passive: true });
}
