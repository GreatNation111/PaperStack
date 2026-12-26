import { Capacitor } from '@capacitor/core';
import { SITE_ORIGIN } from '@/lib/siteConfig';
import { installNativeShare } from './share';
import { nativePlatform, usesAndroidNavigation } from './platform';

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
 * Set navigation presentation before the first React render. Native bridges are a no-op on the web.
 * Button taps use lightHaptic, which calls the Capacitor engine on a store build.
 */
export function installNativeBridges(): void {
    installNativeApiBase();
    installNativeShare();
    if (typeof document !== 'undefined' && usesAndroidNavigation()) {
        document.documentElement.dataset.psAndroidNav = '';
    }
    if (Capacitor.isNativePlatform()) {
        // Identify the store shell before the first render. Never style the public website as native.
        document.documentElement.dataset.psNative = nativePlatform();
        try {
            const stored = localStorage.getItem('paperstack_theme');
            document.documentElement.classList.toggle('dark', stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
        } catch { /* A restricted store must still open PaperStack. */ }
        // Registers the store review sheet on the Capacitor bridge before Rate us is tapped.
        void import('@capacitor-community/in-app-review');
    }
}
