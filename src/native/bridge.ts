import { Capacitor } from '@capacitor/core';
import { SITE_ORIGIN } from '@/lib/siteConfig';
import { installNativeShare } from './share';

/**
 * The store build serves local files, so `/api/*` would hit the webview.
 * Send those calls to paperstack.ng. The API allows the Capacitor origins.
 */
export function installNativeApiBase(): void {
    if (!Capacitor.isNativePlatform() || typeof window === 'undefined') return;
    const original = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        if (typeof input === 'string' && input.startsWith('/api/')) {
            return original(`${SITE_ORIGIN}${input}`, init);
        }
        return original(input, init);
    };
}

/**
 * Feature-detect native bridges before the first React render. No-op on the web.
 * Button taps use lightHaptic, which calls the Capacitor engine on a store build.
 */
export function installNativeBridges(): void {
    installNativeApiBase();
    installNativeShare();
    if (Capacitor.isNativePlatform()) {
        // Registers the store review sheet on the Capacitor bridge before Rate us is tapped.
        void import('@capacitor-community/in-app-review');
    }
}
