import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle, SystemBarType, type PluginListenerHandle } from '@capacitor/core';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useAuth } from '@/app/context/AuthContext';
import { nativePathFromUrl, pathFromPushData } from './deepLinks';
import { configureStoreBilling, logOutStoreBilling, storeBillingEnabled } from './billing';
import { isNativeApp, nativePlatform } from './platform';
import { listenForNativePush, registerNativePush, setNativePushUid } from './push';
import { refreshNativeNotificationPermission } from '@/lib/notificationPrompt';
import { androidSystemBarAppearance, dismissNativeOverlay, nativeBackAction, visibleNativeOverlay, visibleViewportHeight } from './experience';

const LIGHT_BACKGROUND = '#FAFAFA';
const DARK_BACKGROUND = '#0F0F0F';
const AUTH_BACKGROUND = '#101454';
const AUTH_ROUTES = new Set(['/signin', '/signup', '/welcome', '/setup']);

async function applyStatusBar(path: string): Promise<void> {
    const auth = AUTH_ROUTES.has(path);
    const dark = auth || document.documentElement.classList.contains('dark');
    const color = auth ? AUTH_BACKGROUND : dark ? DARK_BACKGROUND : LIGHT_BACKGROUND;
    // Capacitor's SystemBars owns Android system-bar insets, including the
    // older WebView padding fallback. Style both bars without toggling layout.
    if (nativePlatform() === 'android') {
        const { statusDark, navigationDark } = androidSystemBarAppearance(path, document.documentElement.classList.contains('dark'));
        await Promise.all([
            SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: statusDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
                .catch(() => StatusBar.setStyle({ style: statusDark ? Style.Dark : Style.Light }).catch(() => undefined)),
            SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: navigationDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
                .catch(() => undefined),
        ]);
        return;
    }
    // Preserve the existing iOS status bar behavior and inset ownership.
    await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
    await StatusBar.setBackgroundColor({ color }).catch(() => undefined);
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
}

/**
 * One native-only shell for the entire app lifetime (including auth and campus
 * loading/error screens). Browser and PWA do not call plugins.
 */
export function NativeShell() {
    const native = isNativeApp();
    const navigate = useNavigate();
    const location = useLocation();
    const { user, userProfile, ageStatus, isAdmin } = useAuth();
    // React Router's navigate identity may change on a route transition. Listener
    // registrations and cold-launch handling must not start again on each route.
    const current = useRef({ navigate, location, user });
    current.current = { navigate, location, user };

    useEffect(() => {
        if (!native) return;
        void applyStatusBar(location.pathname);
    }, [native, location.pathname]);

    useEffect(() => {
        if (!native) return;
        const root = document.documentElement;
        const isAndroid = nativePlatform() === 'android';
        let removed = false;
        let keyboardHeight = 0;
        let restingHeight = window.innerHeight;
        let restingWidth = window.innerWidth;
        let connected = navigator.onLine;
        const handles: Promise<PluginListenerHandle>[] = [];

        const openUrl = (raw: string | undefined) => {
            if (!raw || removed) return;
            const path = nativePathFromUrl(raw);
            if (path) current.current.navigate(path);
        };
        const frame = window.requestAnimationFrame(() => {
            void SplashScreen.hide().catch(() => undefined);
        });
        if (!isAndroid) void Keyboard.setResizeMode({ mode: KeyboardResize.Body }).catch(() => undefined);
        const cleanupPush = listenForNativePush((data) => {
            if (removed) return;
            const path = pathFromPushData(data);
            if (path) current.current.navigate(path);
        });

        let wasDark = root.classList.contains('dark');
        const observer = new MutationObserver(() => {
            const dark = root.classList.contains('dark');
            if (dark === wasDark) return;
            wasDark = dark;
            void applyStatusBar(current.current.location.pathname);
        });
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });

        const updateViewport = () => {
            const viewport = window.visualViewport;
            const shifted = Math.abs(window.innerWidth - restingWidth) > 20;
            if (shifted) {
                restingWidth = window.innerWidth;
                restingHeight = window.innerHeight;
            } else if (!keyboardHeight) {
                restingHeight = Math.max(restingHeight, window.innerHeight);
            }
            root.style.setProperty('--ps-viewport-height', visibleViewportHeight({
                layoutHeight: window.innerHeight,
                visualHeight: viewport?.height,
                visualScale: viewport?.scale,
                restingHeight,
                keyboardHeight,
            }) + 'px');
        };
        const keyboardShown = ({ keyboardHeight: height }: { keyboardHeight: number }) => {
            if (removed) return;
            keyboardHeight = Math.max(0, height);
            if (keyboardHeight > 0) root.dataset.psKeyboardOpen = '';
            updateViewport();
        };
        const keyboardHidden = () => {
            if (removed) return;
            keyboardHeight = 0;
            delete root.dataset.psKeyboardOpen;
            updateViewport();
        };
        handles.push(Keyboard.addListener('keyboardWillShow', keyboardShown));
        handles.push(Keyboard.addListener('keyboardDidShow', keyboardShown));
        handles.push(Keyboard.addListener('keyboardDidHide', keyboardHidden));
        window.addEventListener('resize', updateViewport);
        window.visualViewport?.addEventListener('resize', updateViewport);
        updateViewport();

        if (isAndroid) {
            handles.push(App.addListener('backButton', ({ canGoBack }) => {
                const overlay = visibleNativeOverlay();
                const exitReader = document.querySelector<HTMLButtonElement>('[data-exit-reader]');
                const action = nativeBackAction({
                    keyboard: keyboardHeight > 0,
                    overlay: Boolean(overlay),
                    reader: Boolean(exitReader),
                    canGoBack,
                    path: current.current.location.pathname,
                    signedIn: Boolean(current.current.user),
                });
                if (action === 'keyboard') {
                    const active = document.activeElement;
                    if (active instanceof HTMLElement) active.blur();
                    void Keyboard.hide().catch(() => undefined);
                } else if (action === 'overlay' && overlay) dismissNativeOverlay(overlay);
                else if (action === 'reader') exitReader?.click();
                else if (action === 'history') current.current.navigate(-1);
                else if (action === 'home') current.current.navigate('/home', { replace: true });
                else void App.minimizeApp().catch(() => App.exitApp().catch(() => undefined));
            }));
        }
        handles.push(App.addListener('appUrlOpen', (event) => openUrl(event.url)));
        void App.getLaunchUrl().then((launch) => openUrl(launch?.url)).catch(() => undefined);

        const mark = (next: boolean) => {
            if (removed) return;
            root.dataset.psNetwork = next ? 'online' : 'offline';
            if (connected === next) return;
            connected = next;
            // AppContent owns the single connectivity toast; no competing fixed banner.
            window.dispatchEvent(new Event(next ? 'online' : 'offline'));
        };
        const refreshNetwork = () => void Network.getStatus()
            .then((status) => mark(status.connected)).catch(() => undefined);
        refreshNetwork();
        handles.push(Network.addListener('networkStatusChange', (status) => mark(status.connected)));
        void refreshNativeNotificationPermission();
        handles.push(App.addListener('appStateChange', ({ isActive }) => {
            if (removed) return;
            // This lifecycle event also drives the signed-in study-day hook;
            // unlike visibilitychange alone it covers native app backgrounding.
            window.dispatchEvent(new CustomEvent('paperstack:app-state', { detail: isActive }));
            if (!isActive) return;
            void applyStatusBar(current.current.location.pathname);
            refreshNetwork();
            void refreshNativeNotificationPermission();
            updateViewport();
        }));

        // Register rejection handling immediately, not only when the component unmounts.
        handles.forEach((handle) => { void handle.catch(() => undefined); });
        return () => {
            removed = true;
            window.cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener('resize', updateViewport);
            window.visualViewport?.removeEventListener('resize', updateViewport);
            delete root.dataset.psKeyboardOpen;
            root.style.removeProperty('--ps-viewport-height');
            for (const handle of handles) void handle.then((value) => value.remove()).catch(() => undefined);
            void cleanupPush.then((cleanup) => cleanup()).catch(() => undefined);
        };
    }, [native]);

    useEffect(() => {
        if (!native) return;
        const optedOut = userProfile?.notificationSettings?.pushEnabled === false || (ageStatus !== 'adult' && !isAdmin);
        setNativePushUid(!userProfile || optedOut ? null : user?.uid || null);
        if (!user) {
            void logOutStoreBilling();
            return;
        }
        // Restore an already-granted permission quietly. Only a user's explicit
        // reminder/profile action is allowed to request the OS permission prompt.
        if (userProfile && !optedOut) {
            void registerNativePush(user.uid, { requestPermission: false }).catch((error) => {
                console.error('Native push registration failed:', error);
            });
        }
        if (storeBillingEnabled()) {
            void configureStoreBilling(user.uid).catch((error) => {
                console.error('Store billing setup failed:', error);
            });
        }
    }, [native, user?.uid, Boolean(userProfile), userProfile?.notificationSettings?.pushEnabled, ageStatus, isAdmin]);

    return null;
}
