export const SITE_NAME = 'PaperStack Nigeria';
export const SITE_ALTERNATE_NAME = 'PaperStack';
export const SITE_SAME_AS = ['https://x.com/obaibiolorun'] as const;
export const SITE_AREA_SERVED = 'Nigeria';
// Keep these strings equal to site.config.json. Do not import that JSON
// here: api/ and lib/push.ts import this module, and Vercel serverless ESM
// cannot load the JSON import (see the paystack/push fix). The production
// build asserts the values match. APP_URL overrides the origin on staging.
export const SITE_ORIGIN = 'https://paperstack.ng';
export const SUPPORT_EMAIL = 'babalolagreatnation@gmail.com';
export const WHATSAPP_NUMBER = '2349060725597';
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;
export const SITE_LOGO = {
  url: `${SITE_ORIGIN}/pwa-512x512.png`,
  width: 512,
  height: 512,
} as const;
export const SITE_SOCIAL_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;
export const SITE_SOCIAL_IMAGE_WIDTH = '1200';
export const SITE_SOCIAL_IMAGE_HEIGHT = '630';
export const SITE_SOCIAL_IMAGE_ALT =
  'PaperStack Nigeria: Walk in prepared. Past questions, repeated topics, and 5.0 CGPA calculator.';
export const SITE_INDEXABLE_PAGES: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'PaperStack | Past Questions Nigeria',
    description:
      'Nigerian university past questions, semester GPA, and exam dates in one place. PaperStack helps students across Nigeria walk into every paper prepared.',
  },
  '/privacy': {
    title: 'Privacy Policy | PaperStack',
    description:
      'Read how PaperStack collects, uses and protects information when you use its academic study platform.',
  },
  '/tos': {
    title: 'Terms of Service | PaperStack',
    description:
      'Review the terms that apply when using PaperStack academic resources and study tools.',
  },
};

/**
 * Absolute origin for server-built links (Paystack callback, push deep links).
 * Production should set APP_URL=https://paperstack.ng. Preview and staging
 * can set APP_URL to that deployment's origin; otherwise this falls back to
 * the production origin in site.config.json.
 */
function readServerAppUrl(): string {
  const runtime = globalThis as { process?: { env?: { APP_URL?: string } } };
  const value = runtime.process?.env?.APP_URL;
  return typeof value === 'string' ? value.trim() : '';
}

export function getPublicAppUrl(): string {
  return (readServerAppUrl() || SITE_ORIGIN).replace(/\/+$/, '');
}
