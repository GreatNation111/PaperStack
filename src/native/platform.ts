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

/** iPhone/iPad browser, installed PWA or iOS store shell. Desktop Safari
 * (including touchless Mac) and Android keep their normal scrollbar chrome. */
export function usesIOSStudentScrollChrome(
    platform = nativePlatform(),
    userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
    navigatorPlatform = typeof navigator !== 'undefined' ? navigator.platform : '',
    maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
): boolean {
    return platform === 'ios' || (platform === 'web' && (
        /\b(iPhone|iPad|iPod)\b/i.test(userAgent) ||
        (navigatorPlatform === 'MacIntel' && maxTouchPoints > 1)
    ));
}
