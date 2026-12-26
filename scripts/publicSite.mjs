import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const siteConfig = JSON.parse(readFileSync(path.join(root, 'site.config.json'), 'utf8'));
export const SITE_ORIGIN = String(siteConfig.origin).replace(/\/+$/, '');

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function loadCatalog() {
  const file = path.join(root, 'src/data/public-catalog.json');
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function publicPageEntries() {
  const catalog = loadCatalog();
  const generated = String(catalog?.generatedAt || new Date().toISOString()).slice(0, 10);
  const entries = [
    { path: '/', lastmod: generated, priority: '1.0', changefreq: 'weekly' },
    { path: '/terms', lastmod: generated, priority: '0.3', changefreq: 'yearly' },
    { path: '/privacy', lastmod: generated, priority: '0.3', changefreq: 'yearly' },
    { path: '/copyright', lastmod: generated, priority: '0.3', changefreq: 'yearly' },
    { path: '/refunds', lastmod: generated, priority: '0.3', changefreq: 'yearly' },
    { path: '/join-the-team', lastmod: generated, priority: '0.5', changefreq: 'monthly' },
  ];
  if (!catalog) return entries;
  const push = (page, priority, changefreq) => {
    if (!page?.path) return;
    entries.push({
      path: page.path,
      lastmod: page.lastmod || generated,
      priority,
      changefreq,
    });
  };
  const pushCourse = (course) => {
    if (!course?.path || Number(course.paperCount) < 1) return;
    push(course, '0.5', 'monthly');
  };
  push(catalog.index, '0.8', 'weekly');
  for (const school of catalog.schools || []) {
    if (school.comingSoon || !school.path) continue;
    push(school, '0.7', 'weekly');
    for (const course of school.courses || []) pushCourse(course);
    for (const department of school.departments || []) {
      push(department, '0.6', 'weekly');
      for (const course of department.courses || []) pushCourse(course);
    }
  }
  return entries;
}

export function robotsTxt() {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /ai-preview\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

export function sitemapXml() {
  const body = publicPageEntries()
    .map((entry) => {
      const loc = `${SITE_ORIGIN}${entry.path === '/' ? '/' : entry.path}`;
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
