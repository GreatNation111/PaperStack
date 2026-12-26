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
export function usesAndroidNavigation(
    platform = nativePlatform(),
    userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
): boolean {
    return platform === 'android' || (platform === 'web' && /\bAndroid\b/i.test(userAgent));
}
