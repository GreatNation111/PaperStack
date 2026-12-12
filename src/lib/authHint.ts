/**
 * Returning signed-in sessions must not paint the marketing page.
 *
 * Firebase restores the user asynchronously, so the first React render sees
 * `user === null`. The homepage HTML is also prerendered with the landing
 * page already in `#root`, and that paints before any module runs.
 *
 * The inline script in `index.html` is a copy of `shouldSkipLanding` that runs
 * before first paint. Keep the storage key, the class name, and the decision
 * (hint, Firebase local persistence, installed PWA, `?preview=landing`) in sync.
 */

export const SIGNED_IN_HINT_KEY = 'paperstack_signed_in';
export const SKIP_LANDING_CLASS = 'ps-skip-landing';

const FIREBASE_AUTH_USER_PREFIX = 'firebase:authUser:';
const THEME_KEY = 'paperstack_theme';

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** True when this browser has a signed-in PaperStack session worth skipping the landing page for. */
export function hasSignedInHint(): boolean {
  if (typeof localStorage === 'undefined') return false;
  if (storageGet(SIGNED_IN_HINT_KEY) === '1') return true;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(FIREBASE_AUTH_USER_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (raw?.includes('"uid"')) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function setSignedInHint(signedIn: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_HINT_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_HINT_KEY);
  } catch {
    // Private mode and blocked storage should not break sign-in or sign-out.
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean };
    return window.matchMedia('(display-mode: standalone)').matches || navigatorWithStandalone.standalone === true;
  } catch {
    return false;
  }
}

export function isLandingPreview(search: string): boolean {
  return new URLSearchParams(search).get('preview') === 'landing';
}

/**
 * True when the Capacitor native shell injected `window.Capacitor` before paint.
 * The browser and the installed PWA do not set this. Keep the check in `index.html`
 * in sync: a store build must not paint the marketing page.
 */
export function isNativeShell(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  try {
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

/**
 * `/` should boot the app splash instead of the marketing page.
 * Logged-out browser visits and `?preview=landing` stay on the landing page.
 */
export function shouldSkipLanding(pathname: string, search: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path !== '/') return false;
  if (isNativeShell()) return true;
  if (isLandingPreview(search)) return false;
  return hasSignedInHint() || isStandalonePwa();
}

/** Hide prerendered landing markup and match the splash background until React paints the app. */
export function concealPrerenderedLanding(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (storageGet(THEME_KEY) === 'dark') root.classList.add('dark');
  root.classList.add(SKIP_LANDING_CLASS);
}

export function revealAppShell(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.remove(SKIP_LANDING_CLASS);
}
