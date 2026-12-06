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
