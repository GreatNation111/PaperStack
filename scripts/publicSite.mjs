import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const siteConfig = JSON.parse(readFileSync(path.join(root, 'site.config.json'), 'utf8'));
export const SITE_ORIGIN = String(siteConfig.origin).replace(/\/+$/, '');

export function robotsTxt() {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

export function sitemapXml() {
  const routes = Object.keys(siteConfig.indexablePages);
  const body = routes
    .map((route) => {
      const loc = `${SITE_ORIGIN}${route === '/' ? '/' : route}`;
      if (route === '/') {
        return `  <url>\n    <loc>${loc}</loc>\n    <priority>1.0</priority>\n    <changefreq>weekly</changefreq>\n  </url>`;
      }
      return `  <url>\n    <loc>${loc}</loc>\n    <priority>0.3</priority>\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
