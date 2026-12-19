import { useEffect, useState } from 'react';
import { isNativeShell } from '../lib/authHint';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

type Listener = () => void;

let updateAvailableState = false;
let isCheckingState = false;
let isUpdatingState = false;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateError = false;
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
    if (swRegistration?.waiting) {
      setUpdateAvailable(true);
      return true;
    }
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

// Wait until the new worker controls this tab. Workbox owns its precache:
// deleting it while installation is in flight can strand a running app.
async function activateUpdate() {
  const registration = swRegistration;
  if (!registration) return;
  if (!registration.waiting && !registration.installing) await registration.update();
  const worker = registration.waiting || registration.installing ||
    (registration.active?.state === 'activating' ? registration.active : null);
  if (!worker) return;

  await new Promise<void>((resolve, reject) => {
    const finish = (failed = false) => {
      window.clearTimeout(timer);
      worker.removeEventListener('statechange', check);
      navigator.serviceWorker.removeEventListener('controllerchange', check);
      if (failed) reject(new Error('Update did not activate'));
      else resolve();
    };
    const check = () => {
      if (worker.state === 'redundant') return finish(true);
      if (worker.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' });
      if (worker.state === 'activated' && (!navigator.serviceWorker.controller ||
          navigator.serviceWorker.controller === worker)) finish();
    };
    const timer = window.setTimeout(() => finish(true), 9500);
    worker.addEventListener('statechange', check);
    navigator.serviceWorker.addEventListener('controllerchange', check);
    check();
  });
}

export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined' || isUpdatingState || isNativeShell()) return;
  isUpdatingState = true;
  updateError = false;
  notifyListeners();
  let deadline: number | undefined;
  try {
    if (!navigator.onLine) throw new Error('Offline');
    await Promise.race([
      activateUpdate(),
      new Promise<never>((_, reject) => {
        deadline = window.setTimeout(() => reject(new Error('Update timed out')), 10000);
      }),
    ]);
    window.location.reload();
  } catch {
    isUpdatingState = false;
    updateError = true;
    notifyListeners();
  } finally {
    window.clearTimeout(deadline);
  }
}

export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined' || isNativeShell()) return;
  initialized = true;

  // Clean up the temporary `_updated` query param from the address bar after a forced update reload
  if (window.location.search.includes('_updated=')) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('_updated');
    window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
  }

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
      swRegistration = registration;
      if (registration.waiting) setUpdateAvailable(true);
      const watchInstall = () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdateAvailable(true);
        });
      };
      watchInstall();
      registration.addEventListener('updatefound', watchInstall);
    }).catch(() => {
      // Some private browsing modes only support ordinary page refreshes.
    }).finally(() => void checkForAppUpdate());
  }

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
    updateError,
    checkForAppUpdate,
    applyAppUpdate,
  };
}
