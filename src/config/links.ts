import { SITE_ORIGIN, WHATSAPP_URL } from '@/lib/siteConfig';

/**
 * Store and social links. Leave a string empty to hide that row.
 * Do not put a checkout, premium, or payment URL here.
 */
export const PLAY_STORE_URL = '';
export const IOS_APP_URL = '';
export const INSTAGRAM_URL = '';
export const TIKTOK_URL = '';
export const X_URL = '';
export const WHATSAPP_CHANNEL_URL = '';

/** Used only when site config has no support WhatsApp. */
export const SUPPORT_WHATSAPP_FALLBACK_URL = '';

/** Keep this equal to package.json version. scripts/test-rate-prompt.ts checks it. */
export const APP_VERSION = '1.0.0';

export const NATIVE_WEB_APP_SUBTITLE = 'Use PaperStack on your laptop';

export type StoreAndSocialLinks = {
  playStore: string;
  ios: string;
  instagram: string;
  tiktok: string;
  x: string;
  whatsappChannel: string;
};

export type MoreRowId = 'web' | 'android' | 'ios' | 'instagram' | 'tiktok' | 'x' | 'whatsappChannel';

const PAYMENT_LINK = /premium|paystack|\/payment|checkout|billing/i;

export function configuredUrl(value: string | null | undefined): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isPaymentLink(url: string): boolean {
  return PAYMENT_LINK.test(url);
}

/** Homepage only. Never a checkout, premium, or payment path. */
export function webAppUrl(origin = SITE_ORIGIN): string {
  const url = new URL(origin);
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function webAppDomain(origin = SITE_ORIGIN): string {
  return new URL(origin).host.replace(/^www\./, '');
}

export function webAppSubtitle(native: boolean, origin = SITE_ORIGIN): string {
  return native ? NATIVE_WEB_APP_SUBTITLE : webAppDomain(origin);
}

export function appShareText(link: string): string {
  return `I'm using PaperStack for past questions. Come study with me: ${link}`;
}

export function defaultStoreAndSocialLinks(): StoreAndSocialLinks {
  return {
    playStore: PLAY_STORE_URL,
    ios: IOS_APP_URL,
    instagram: INSTAGRAM_URL,
    tiktok: TIKTOK_URL,
    x: X_URL,
    whatsappChannel: WHATSAPP_CHANNEL_URL,
  };
}

export function supportWhatsAppUrl(): string | null {
  return configuredUrl(WHATSAPP_URL) || configuredUrl(SUPPORT_WHATSAPP_FALLBACK_URL);
}

export function moreRowIds(native: boolean, links: StoreAndSocialLinks = defaultStoreAndSocialLinks()): MoreRowId[] {
  const rows: MoreRowId[] = ['web'];
  if (!native && configuredUrl(links.playStore) && !isPaymentLink(links.playStore)) rows.push('android');
  if (!native && configuredUrl(links.ios) && !isPaymentLink(links.ios)) rows.push('ios');
  if (configuredUrl(links.instagram) && !isPaymentLink(links.instagram)) rows.push('instagram');
  if (configuredUrl(links.tiktok) && !isPaymentLink(links.tiktok)) rows.push('tiktok');
  if (configuredUrl(links.x) && !isPaymentLink(links.x)) rows.push('x');
  if (configuredUrl(links.whatsappChannel) && !isPaymentLink(links.whatsappChannel)) rows.push('whatsappChannel');
  return rows;
}
