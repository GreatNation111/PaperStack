import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

type Listener = () => void;

let updateAvailableState = false;
let isCheckingState = false;
let isUpdatingState = false;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let initialized = false;

const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

function setUpdateAvailable(next: boolean) {
  if (updateAvailableState !== next) {
    updateAvailableState = next;
    notifyListeners();
  }
}

export async function checkForAppUpdate(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return updateAvailableState;
  if (isCheckingState) return updateAvailableState;

  isCheckingState = true;
  notifyListeners();

  try {
    // 1. Ask Service Worker registration to check for a new sw.js on the server
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        setUpdateAvailable(true);
        return true;
      }
    }

    // 2. Fetch live /version.json bypassing all browser and SW caches
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (response.ok) {
      const data = (await response.json()) as { buildId?: string };
      if (data?.buildId && CURRENT_BUILD_ID !== 'dev' && data.buildId !== CURRENT_BUILD_ID) {
        setUpdateAvailable(true);
        return true;
      }
    }
  } catch {
    // Ignore transient network errors during background version check
  } finally {
    isCheckingState = false;
    notifyListeners();
  }

  return updateAvailableState;
}

/**
 * Forces the PWA / browser to activate the latest Service Worker, purge outdated
 * Workbox asset caches, and reload directly into the latest deployed build.
 */
export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined' || isUpdatingState) return;
  isUpdatingState = true;
  notifyListeners();

  try {
    if (swRegistration) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }

    if (updateSWFn) {
      await updateSWFn(false).catch(() => {});
    }

    // Clear Workbox precache & asset caches so stale JS/CSS chunks cannot be served
    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys
          .filter(key => key.includes('workbox') || key.includes('precache') || key.includes('vite'))
          .map(key => caches.delete(key))
      );
    }
  } catch {
    // Proceed to hard reload even if cache cleanup partially fails
  }

  // Reload with a cache-busting search param that cleans itself up or refreshes index.html
  const url = new URL(window.location.href);
  url.searchParams.set('_updated', String(Date.now()));
  window.location.replace(url.toString());
}

export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Clean up the temporary `_updated` query param from the address bar after a forced update reload
  if (window.location.search.includes('_updated=')) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('_updated');
    window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
  }

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      setUpdateAvailable(true);
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      if (registration?.waiting) {
        setUpdateAvailable(true);
      }
      if (registration) {
        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;
          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker?.controller) {
              setUpdateAvailable(true);
            }
          });
        });
      }
      void checkForAppUpdate();
    },
  });

  // Check for updates whenever the user switches back to the PWA or focuses the window
  window.addEventListener('focus', () => {
    void checkForAppUpdate();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  });

  // Periodically check every 60 seconds while the app is open
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, 60_000);
}

export function useAppUpdater() {
  const [, setTick] = useState(0);

  useEffect(() => {
    initPwaUpdater();
    const listener = () => setTick(value => value + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return {
    updateAvailable: updateAvailableState,
    isChecking: isCheckingState,
    isUpdating: isUpdatingState,
    checkForAppUpdate,
    applyAppUpdate,
  };
}
