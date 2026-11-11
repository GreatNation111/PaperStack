export const SITE_NAME = 'PaperStack';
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
