export const SITE_NAME = 'PaperStack';
// Keep this string equal to site.config.json "origin". Do not import that JSON
// here: api/ and lib/push.ts import this module, and Vercel serverless ESM
// cannot load the JSON import (see the paystack/push fix). The production
// build asserts the two origins match. APP_URL overrides this on staging.
export const SITE_ORIGIN = 'https://paperstack.ng';
export const SITE_SOCIAL_IMAGE = `${SITE_ORIGIN}/pwa-512x512.png`;
export const SITE_INDEXABLE_PAGES: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'PaperStack | Past Questions & Academic Resources for Students',
    description:
      'Find past examination questions, prepare for exams, track your CGPA and access academic resources with PaperStack.',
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
