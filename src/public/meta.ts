import {
  SITE_ALTERNATE_NAME,
  SITE_AREA_SERVED,
  SITE_INDEXABLE_PAGES,
  SITE_LOGO,
  SITE_NAME,
  SITE_ORIGIN,
  SUPPORT_EMAIL,
  WHATSAPP_NUMBER,
  WHATSAPP_URL,
} from '@/lib/siteConfig';
import { catalog, resolveCatalogPath } from './catalog';
import { STUDENT_FAQS } from './faq';
import type { CatalogCourse, CatalogMatch } from './types';

export interface PageHead {
  path: string;
  title: string;
  description: string;
  canonical: string;
  robots: string;
  jsonLd: Record<string, unknown>;
}

function withRobots(page: Omit<PageHead, 'robots'>, robots = 'index, follow'): PageHead {
  return { ...page, robots };
}

const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;

function organizationNode() {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: SITE_ORIGIN,
    logo: {
      '@type': 'ImageObject',
      url: SITE_LOGO.url,
      width: SITE_LOGO.width,
      height: SITE_LOGO.height,
    },
    areaServed: {
      '@type': 'Country',
      name: SITE_AREA_SERVED,
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: SUPPORT_EMAIL,
      telephone: `+${WHATSAPP_NUMBER}`,
      url: WHATSAPP_URL,
      areaServed: 'NG',
      availableLanguage: 'English',
    },
  };
}

function websiteNode() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_ORIGIN}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAME,
    url: SITE_ORIGIN,
    inLanguage: 'en-NG',
    publisher: { '@id': ORGANIZATION_ID },
  };
}

function graph(...nodes: Record<string, unknown>[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes,
  };
}

function breadcrumbNode(items: Array<{ name: string; path: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_ORIGIN}${item.path === '/' ? '/' : item.path}`,
    })),
  };
}

function homeHead(): PageHead {
  const page = SITE_INDEXABLE_PAGES['/'];
  return withRobots({
    path: '/',
    title: page.title,
    description: page.description,
    canonical: `${SITE_ORIGIN}/`,
    jsonLd: graph(
      organizationNode(),
      websiteNode(),
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_ORIGIN}/#application`,
        name: SITE_NAME,
        alternateName: SITE_ALTERNATE_NAME,
        applicationCategory: 'EducationalApplication',
        publisher: { '@id': ORGANIZATION_ID },
        operatingSystem: 'Web',
        url: `${SITE_ORIGIN}/`,
        description: page.description,
        areaServed: { '@type': 'Country', name: SITE_AREA_SERVED },
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_ORIGIN}/#faq`,
        mainEntity: STUDENT_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      }
    ),
  });
}

function courseNode(course: CatalogCourse, canonical: string) {
  return {
    '@type': 'Course',
    '@id': `${canonical}#course`,
    name: `${course.code}: ${course.title}`,
    description: course.description,
    courseCode: course.code,
    url: canonical,
    provider: { '@id': ORGANIZATION_ID },
    inLanguage: 'en-NG',
    ...(course.level ? { educationalLevel: course.level } : {}),
  };
}

function faqNode(path: string, faqs: Array<{ question: string; text: string }> | undefined) {
  if (!faqs?.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${SITE_ORIGIN}${path}#faq`,
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.text,
      },
    })),
  };
}

function headForMatch(match: CatalogMatch): PageHead {
  if (match.kind === 'index') {
    const canonical = `${SITE_ORIGIN}${match.index.path}`;
    return withRobots({
      path: match.index.path,
      title: match.index.titleTag,
      description: match.index.description,
      canonical,
      jsonLd: graph(
        organizationNode(),
        websiteNode(),
        {
          '@type': 'CollectionPage',
          '@id': `${canonical}#webpage`,
          name: match.index.h1,
          description: match.index.description,
          url: canonical,
          inLanguage: 'en-NG',
          isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
          publisher: { '@id': ORGANIZATION_ID },
        },
        breadcrumbNode([
          { name: 'Home', path: '/' },
          { name: 'Schools', path: match.index.path },
        ]),
        ...[faqNode(match.index.path, match.index.faqs)].filter((node): node is Record<string, unknown> => Boolean(node))
      ),
    });
  }

  if (match.kind === 'school') {
    const canonical = `${SITE_ORIGIN}${match.school.path}`;
    return withRobots({
      path: match.school.path,
      title: match.school.titleTag,
      description: match.school.description,
      canonical,
      jsonLd: graph(
        organizationNode(),
        breadcrumbNode([
          { name: 'Home', path: '/' },
          { name: 'Schools', path: catalog.index.path },
          { name: match.school.shortName, path: match.school.path },
        ]),
        ...[faqNode(match.school.path, match.school.faqs)].filter((node): node is Record<string, unknown> => Boolean(node))
      ),
    });
  }

  if (match.kind === 'department') {
    const canonical = `${SITE_ORIGIN}${match.department.path}`;
    return withRobots({
      path: match.department.path,
      title: match.department.titleTag,
      description: match.department.description,
      canonical,
      jsonLd: graph(
        organizationNode(),
        breadcrumbNode([
          { name: 'Home', path: '/' },
          { name: 'Schools', path: catalog.index.path },
          { name: match.school.shortName, path: match.school.path },
          { name: match.department.name, path: match.department.path },
        ]),
        ...[faqNode(match.department.path, match.department.faqs)].filter((node): node is Record<string, unknown> => Boolean(node))
      ),
    });
  }

  const canonical = `${SITE_ORIGIN}${match.course.path}`;
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Schools', path: catalog.index.path },
    { name: match.school.shortName, path: match.school.path },
  ];
  if (match.department) {
    crumbs.push({ name: match.department.name, path: match.department.path });
  }
  crumbs.push({ name: match.course.code, path: match.course.path });
  return withRobots({
    path: match.course.path,
    title: match.course.titleTag,
    description: match.course.description,
    canonical,
    jsonLd: graph(
      organizationNode(),
      courseNode(match.course, canonical),
      breadcrumbNode(crumbs),
      ...[faqNode(match.course.path, match.course.faqs)].filter((node): node is Record<string, unknown> => Boolean(node))
    ),
  }, match.course.paperCount > 0 ? 'index, follow' : 'noindex, follow');
}

const LEGAL_PATHS = ['/privacy', '/terms', '/copyright', '/refunds', '/join-the-team'] as const;
type LegalPath = (typeof LEGAL_PATHS)[number];

const LEGAL_LABELS: Record<LegalPath, string> = {
  '/privacy': 'Privacy Policy',
  '/terms': 'Terms of Use',
  '/copyright': 'Copyright',
  '/join-the-team': 'Join the team',
  '/refunds': 'Refunds',
};

function isLegalPath(path: string): path is LegalPath {
  return (LEGAL_PATHS as readonly string[]).includes(path);
}

function legalHead(path: LegalPath): PageHead {
  const page = SITE_INDEXABLE_PAGES[path];
  const canonical = `${SITE_ORIGIN}${path}`;
  const label = LEGAL_LABELS[path];
  return withRobots({
    path,
    title: page.title,
    description: page.description,
    canonical,
    jsonLd: graph(
      organizationNode(),
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        name: page.title,
        description: page.description,
        url: canonical,
        inLanguage: 'en-NG',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        publisher: { '@id': ORGANIZATION_ID },
      },
      breadcrumbNode([
        { name: 'Home', path: '/' },
        { name: label, path },
      ])
    ),
  });
}

export function buildHead(pathname: string): PageHead {
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (path === '/') return homeHead();
  if (path === '/delete-account/request') return withRobots({
    path, title: 'Request account deletion | PaperStack Nigeria',
    description: 'Secure account deletion request for PaperStack Nigeria.',
    canonical: `${SITE_ORIGIN}${path}`, jsonLd: graph(organizationNode()),
  }, 'noindex, nofollow');
  if (isLegalPath(path)) return legalHead(path);
  const match = resolveCatalogPath(path);
  if (match) return headForMatch(match);
  return withRobots({
    path,
    title: 'Page not found | PaperStack Nigeria',
    description: 'This page is not part of PaperStack Nigeria. Browse past questions by school or course code.',
    canonical: `${SITE_ORIGIN}${path}`,
    jsonLd: graph(organizationNode()),
  }, 'noindex, nofollow');
}

export function listPrerenderPaths(): string[] {
  const paths = ['/', '/privacy', '/terms', '/copyright', '/refunds', '/join-the-team', catalog.index.path];
  for (const school of catalog.schools) {
    if (school.comingSoon || !school.path) continue;
    paths.push(school.path);
    for (const course of school.courses) paths.push(course.path);
    for (const department of school.departments) {
      paths.push(department.path);
      for (const course of department.courses) paths.push(course.path);
    }
  }
  return paths;
}

export function breadcrumbItems(match: CatalogMatch): Array<{ name: string; path: string }> {
  if (match.kind === 'index') {
    return [
      { name: 'Home', path: '/' },
      { name: 'Schools', path: match.index.path },
    ];
  }
  if (match.kind === 'school') {
    return [
      { name: 'Home', path: '/' },
      { name: 'Schools', path: catalog.index.path },
      { name: match.school.shortName, path: match.school.path },
    ];
  }
  if (match.kind === 'department') {
    return [
      { name: 'Home', path: '/' },
      { name: 'Schools', path: catalog.index.path },
      { name: match.school.shortName, path: match.school.path },
      { name: match.department.name, path: match.department.path },
    ];
  }
  const items = [
    { name: 'Home', path: '/' },
    { name: 'Schools', path: catalog.index.path },
    { name: match.school.shortName, path: match.school.path },
  ];
  if (match.department) items.push({ name: match.department.name, path: match.department.path });
  items.push({ name: match.course.code, path: match.course.path });
  return items;
}
