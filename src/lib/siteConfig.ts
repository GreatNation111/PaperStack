export const SITE_NAME = 'PaperStack Nigeria';
export const SITE_ALTERNATE_NAME = 'PaperStack';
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
  'PaperStack Nigeria: Read it before you write it. Past questions for adult tertiary students across Nigeria.';
export const SITE_INDEXABLE_PAGES: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'PaperStack Nigeria | University Past Questions and CGPA',
    description:
      'PaperStack is built for Nigerian university and polytechnic students aged 18 and over. Browse past papers by course code, starting with UNN. More schools are on the way.',
  },
  '/privacy': {
    title: 'Privacy Policy | PaperStack',
    description:
      'How PaperStack collects, uses, and protects student information under the Nigeria Data Protection Act 2023.',
  },
  '/terms': {
    title: 'Terms of Use | PaperStack',
    description:
      'The terms for using PaperStack to study past questions, including accounts, uploads, Pro plans, and Stacky.',
  },
  '/copyright': {
    title: 'Copyright and takedown | PaperStack',
    description:
      'How schools, lecturers, and other rights holders can ask PaperStack to remove a paper.',
  },
  '/refunds': {
    title: 'Refunds | PaperStack',
    description:
      'When PaperStack refunds a Pro payment, and how Google Play and Apple refunds work.',
  },
  '/join-the-team': {
    title: 'Join the Team | PaperStack Nigeria',
    description: 'Volunteer as a campus contributor and help PaperStack build a trusted past questions library across Nigerian universities and polytechnics.',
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
