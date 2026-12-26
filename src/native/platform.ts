import { Capacitor } from '@capacitor/core';

/** True inside the Capacitor Android or iOS shell. False in the browser and the installed PWA. */
export function isNativeApp(): boolean {
    return Capacitor.isNativePlatform();
}

export function nativePlatform(): 'ios' | 'android' | 'web' {
    const platform = Capacitor.getPlatform();
    if (platform === 'ios' || platform === 'android') return platform;
    return 'web';
}

/** Match Android navigation in the Capacitor app, mobile browser and installed PWA. */
export function usesAndroidNavigation(): boolean {
    const platform = nativePlatform();
    return platform === 'android' ||
        (platform === 'web' && typeof navigator !== 'undefined' && /\bAndroid\b/i.test(navigator.userAgent));
}
