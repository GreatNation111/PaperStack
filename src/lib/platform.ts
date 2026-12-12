import { appShareText, configuredUrl, isPaymentLink, PLAY_STORE_URL, webAppUrl } from '@/config/links';

export type RateTarget = 'review' | 'store' | 'share';

interface InAppReviewPlugin {
  requestReview?: () => Promise<void>;
}

interface SharePlugin {
  share?: (options: { title?: string; text?: string; url?: string; dialogTitle?: string }) => Promise<unknown>;
}

interface BrowserPlugin {
  open?: (options: { url: string }) => Promise<void>;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    InAppReview?: InAppReviewPlugin;
    Share?: SharePlugin;
    Browser?: BrowserPlugin;
  };
}

function capacitor(): CapacitorLike | null {
  if (typeof window === 'undefined') return null;
  return (window as Window & { Capacitor?: CapacitorLike }).Capacitor ?? null;
}

export function readNativePlatform(): 'web' | 'android' | 'ios' {
  const cap = capacitor();
  if (cap?.isNativePlatform?.()) {
    const name = cap.getPlatform?.();
    if (name === 'android' || name === 'ios') return name;
  }
  if (typeof navigator === 'undefined' || !/Capacitor/i.test(navigator.userAgent || '')) return 'web';
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'ios';
  return 'android';
}

/**
 * The community in-app review plugin registers itself as InAppReview.
 * Detect it on the Capacitor bridge. Do not import the package here:
 * the web build must keep working before the native app adds it.
 */
export function inAppReviewPlugin(): InAppReviewPlugin | null {
  const platform = readNativePlatform();
  if (platform !== 'android' && platform !== 'ios') return null;
  const plugin = capacitor()?.Plugins?.InAppReview;
  if (plugin && typeof plugin.requestReview === 'function') return plugin;
  return null;
}

export function rateTarget(): RateTarget {
  if (inAppReviewPlugin()) return 'review';
  if (readNativePlatform() === 'web' && configuredUrl(PLAY_STORE_URL) && !isPaymentLink(PLAY_STORE_URL)) return 'store';
  return 'share';
}

/**
 * Opens a link as a navigation. Do not fetch these hosts: the CSP
 * connect-src list does not include stores or social sites, and a fetch
 * would be blocked. Capacitor Browser and Share are native bridge calls,
 * not extra scripts.
 */
export function openExternal(url: string): void {
  if (typeof window === 'undefined') return;
  const browser = capacitor()?.Plugins?.Browser;
  if (readNativePlatform() !== 'web' && typeof browser?.open === 'function') {
    void browser.open({ url }).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Opens the public site homepage. Never a premium or payment URL. */
export function openWebApp(): void {
  const url = webAppUrl();
  if (isPaymentLink(url)) return;
  openExternal(url);
}

function isShareCancel(error: unknown): boolean {
  const name = (error as { name?: string })?.name || '';
  const message = (error as { message?: string })?.message || '';
  return name === 'AbortError' || /cancel/i.test(message);
}

export async function shareWithDevice(text: string, url: string): Promise<'shared' | 'cancelled' | 'copied' | 'unavailable'> {
  const capShare = capacitor()?.Plugins?.Share?.share;
  if (typeof capShare === 'function') {
    try {
      await capShare({ title: 'PaperStack', text, url, dialogTitle: 'Share PaperStack' });
      return 'shared';
    } catch (error) {
      if (isShareCancel(error)) return 'cancelled';
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'PaperStack', text, url });
      return 'shared';
    } catch (error) {
      if (isShareCancel(error)) return 'cancelled';
    }
  }
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return 'unavailable';
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'unavailable';
  }
}

export async function runRateTarget(
  target: RateTarget,
  shareText: string,
  shareUrl: string,
): Promise<'done' | 'cancelled' | 'copied' | 'failed'> {
  if (target === 'review') {
    const plugin = inAppReviewPlugin();
    if (!plugin?.requestReview) return 'failed';
    try {
      await plugin.requestReview();
      return 'done';
    } catch {
      return 'failed';
    }
  }
  if (target === 'store') {
    const url = configuredUrl(PLAY_STORE_URL);
    if (!url || isPaymentLink(url)) return 'failed';
    openExternal(url);
    return 'done';
  }
  const result = await shareWithDevice(shareText, shareUrl);
  if (result === 'shared') return 'done';
  if (result === 'cancelled') return 'cancelled';
  if (result === 'copied') return 'copied';
  return 'failed';
}

export function shareMessageFor(inviteUrl?: string | null): { text: string; url: string } {
  const url = inviteUrl && !isPaymentLink(inviteUrl) ? inviteUrl : webAppUrl();
  return { text: appShareText(url), url };
}
