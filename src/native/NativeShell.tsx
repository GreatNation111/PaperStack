import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useAuth } from '@/app/context/AuthContext';
import { nativePathFromUrl, pathFromPushData } from './deepLinks';
import { configureStoreBilling, logOutStoreBilling, storeBillingEnabled } from './billing';
import { isNativeApp } from './platform';
import { listenForNativePush, registerNativePush, setNativePushUid } from './push';

const LIGHT_BACKGROUND = '#FAFAFA';
const DARK_BACKGROUND = '#0F0F0F';

function themeIsDark(): boolean {
    return document.documentElement.classList.contains('dark');
}

async function applyStatusBar(): Promise<void> {
    const dark = themeIsDark();
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: dark ? DARK_BACKGROUND : LIGHT_BACKGROUND });
    await StatusBar.setOverlaysWebView({ overlay: false });
}

/**
 * Native-only shell. On the web this renders nothing and does not call plugins.
 * Splash, status bar, Android back, deep links, keyboard, network, push, and
 * store billing identity all stay here so the screens themselves stay shared.
 */
export function NativeShell() {
    const native = isNativeApp();
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const [offline, setOffline] = useState(false);

    useEffect(() => {
        if (!native) return;
        let removed = false;
        const openUrl = (raw: string | undefined) => {
            if (!raw || removed) return;
            const path = nativePathFromUrl(raw);
            if (path) navigate(path);
        };

        void SplashScreen.hide().catch(() => undefined);
        void applyStatusBar().catch(() => undefined);
        void Keyboard.setResizeMode({ mode: KeyboardResize.Body }).catch(() => undefined);
        void listenForNativePush((data) => {
            const path = pathFromPushData(data);
            if (path) navigate(path);
        });

        const observer = new MutationObserver(() => {
            void applyStatusBar().catch(() => undefined);
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        const back = App.addListener('backButton', ({ canGoBack }) => {
            const exitReader = document.querySelector<HTMLButtonElement>('[data-exit-reader]');
            if (exitReader) { exitReader.click(); return; }
            if (canGoBack) window.history.back();
            else void App.exitApp();
        });
        const links = App.addListener('appUrlOpen', (event) => openUrl(event.url));
        void App.getLaunchUrl().then((launch) => openUrl(launch?.url)).catch(() => undefined);

        const mark = (connected: boolean) => {
            if (removed) return;
            setOffline(!connected);
            window.dispatchEvent(new Event(connected ? 'online' : 'offline'));
        };
        void Network.getStatus().then((status) => mark(status.connected)).catch(() => undefined);
        const network = Network.addListener('networkStatusChange', (status) => mark(status.connected));

        return () => {
            removed = true;
            observer.disconnect();
            void back.then((handle) => handle.remove());
            void links.then((handle) => handle.remove());
            void network.then((handle) => handle.remove());
        };
    }, [native, navigate]);

    useEffect(() => {
        if (!native) return;
        setNativePushUid(userProfile?.notificationSettings?.pushEnabled === false ? null : user?.uid || null);
        if (!user) {
            void logOutStoreBilling();
            return;
        }
        if (userProfile?.notificationSettings?.pushEnabled !== false) {
            void registerNativePush(user.uid).catch((error) => {
                console.error('Native push registration failed:', error);
            });
        }
        if (storeBillingEnabled()) {
            void configureStoreBilling(user.uid).catch((error) => {
                console.error('Store billing setup failed:', error);
            });
        }
    }, [native, user, userProfile?.notificationSettings?.pushEnabled]);

    if (!native || !offline) return null;

    return (
        <div
            role="status"
            className="fixed inset-x-0 top-0 z-[90] bg-[#0A2540] px-4 py-2 text-center text-xs font-semibold text-white"
            style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        >
            You’re offline. Saved papers in your library still open.
        </div>
    );
}
