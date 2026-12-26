import { useEffect, useState } from 'react';
import { isNativeShell } from '../lib/authHint';
import { AppUpdateFailure, prepareAppUpdate, type UpdateFailure, type UpdateStage } from './pwaUpdateLifecycle';

declare const __APP_BUILD_ID__: string | undefined;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

type Listener = () => void;

let updateAvailableState = false;
let isCheckingState = false;
let isUpdatingState = false;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateError: UpdateFailure | null = null;
let updateStage: UpdateStage = 'preparing';
let initialController: ServiceWorker | null = null;
let registrationPromise: Promise<ServiceWorkerRegistration | undefined> | undefined;
let registrationUpdate: Promise<unknown> | undefined;

function refreshRegistration(registration: ServiceWorkerRegistration) {
  if (!registrationUpdate) {
    registrationUpdate = registration.update().finally(() => { registrationUpdate = undefined; });
  }
  return registrationUpdate;
}
let initialized = false;

const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

function announceReadyUpdate() {
  const wasPreparing = updateError === 'preparing' && !isUpdatingState;
  if (wasPreparing) updateError = null;
  setUpdateAvailable(true);
  if (wasPreparing) notifyListeners();
}

function setUpdateAvailable(next: boolean) {
  if (updateAvailableState !== next) {
    updateAvailableState = next;
    notifyListeners();
  }
}

export async function checkForAppUpdate(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return updateAvailableState;
  if (isCheckingState || isUpdatingState) return updateAvailableState;

  isCheckingState = true;
  notifyListeners();

  try {
    // 1. Ask Service Worker registration to check for a new sw.js on the server
    if (swRegistration?.waiting) {
      announceReadyUpdate();
      return true;
    }
    if (swRegistration && !swRegistration.installing) {
      // Do not delay the independent manifest probe behind a slow worker fetch.
      const registration = swRegistration;
      void refreshRegistration(registration).then(() => {
        if (registration.waiting) announceReadyUpdate();
      }).catch(() => {});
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

export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined' || isUpdatingState || isNativeShell()) return;
  isUpdatingState = true;
  updateError = null;
  updateStage = 'preparing';
  notifyListeners();
  try {
    if (!navigator.onLine) throw new AppUpdateFailure('offline');
    // Registration may still be resolving when the version manifest announces
    // a deployment. Wait briefly rather than reload through an older controller.
    let registration = swRegistration;
    if (!registration && registrationPromise) {
      let timeout: number | undefined;
      try {
        registration = await Promise.race([
          registrationPromise,
          new Promise<undefined>(resolve => { timeout = window.setTimeout(resolve, 5000); }),
        ]);
      } finally { window.clearTimeout(timeout); }
    }
    if (!registration && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
      throw new AppUpdateFailure('preparing');
    }
    await prepareAppUpdate({
      registration,
      initialController,
      getController: () => 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null,
      isOnline: () => navigator.onLine,
      updateRegistration: () => registration ? refreshRegistration(registration) : Promise.resolve(),
      onStage: stage => {
        if (updateStage !== stage) {
          updateStage = stage;
          notifyListeners();
        }
      },
    });
    if (!navigator.onLine) throw new AppUpdateFailure('offline');
    window.location.reload();
  } catch (error) {
    isUpdatingState = false;
    updateError = !navigator.onLine ? 'offline' :
      error instanceof AppUpdateFailure ? error.reason : 'failed';
    notifyListeners();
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
    initialController = navigator.serviceWorker.controller;
    // On a first visit, remember the initial worker once it claims this page.
    // Subsequent controller changes indicate a newer shell, not a first install.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!initialController && !isUpdatingState) initialController = navigator.serviceWorker.controller;
    });
    registrationPromise = navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
      swRegistration = registration;
      if (registration.waiting) announceReadyUpdate();
      const watchInstall = () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) announceReadyUpdate();
        });
      };
      watchInstall();
      registration.addEventListener('updatefound', watchInstall);
      return registration;
    }).catch(() => {
      // Some private browsing modes only support ordinary page refreshes.
      return undefined;
    }).finally(() => void checkForAppUpdate());
  }

  window.addEventListener('online', () => {
    if (updateError === 'offline' && !isUpdatingState) {
      updateError = null;
      notifyListeners();
    }
    void checkForAppUpdate();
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
    updateError,
    updateStage,
    checkForAppUpdate,
    applyAppUpdate,
  };
}
