import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(projectRoot, 'dist');
const origin = 'https://paperstack.ng';
const readDist = (file) => readFileSync(path.join(distRoot, file), 'utf8');
const isPreview = /<meta name="robots" content="noindex, nofollow"\s*\/>/.test(readDist('index.html'));

function getCanonicals(html) {
  return [...html.matchAll(/<link rel="canonical" href="([^"]+)"\s*\/>/g)].map((match) => match[1]);
}

function assertPublicPage(file, route, title) {
  const html = readDist(file);
  assert.match(html, new RegExp(`<title>${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</title>`));
  if (isPreview) {
    assert.match(html, /<meta name="robots" content="noindex, nofollow"\s*\/>/);
    assert.deepEqual(getCanonicals(html), []);
  } else {
    assert.match(html, /<meta name="robots" content="index, follow"\s*\/>/);
    assert.deepEqual(getCanonicals(html), [`${origin}${route}`]);
  }
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /name="twitter:card"/);
  assert.match(html, new RegExp(`property="og:url" content="${origin.replaceAll('.', '\\.')}${route.replaceAll('/', '\\/')}"`));
  assert.doesNotMatch(html, /papers-stack\.vercel\.app|paperstack\.com\.ng/);
  return html;
}

assert.ok(existsSync(path.join(distRoot, 'index.html')), 'dist/index.html must exist');
assert.ok(existsSync(path.join(distRoot, 'privacy/index.html')), 'privacy snapshot must exist');
assert.ok(existsSync(path.join(distRoot, 'tos/index.html')), 'terms snapshot must exist');
assert.ok(existsSync(path.join(distRoot, 'noindex.html')), 'noindex shell must exist');
assert.ok(existsSync(path.join(distRoot, 'sw.js')), 'PWA service worker must exist');

const homeHtml = readDist('index.html');
assertPublicPage('index.html', '/', 'PaperStack | Past Questions &amp; Academic Resources for Students');

assertPublicPage('privacy/index.html', '/privacy', 'Privacy Policy | PaperStack');
assertPublicPage('tos/index.html', '/tos', 'Terms of Service | PaperStack');

const noindexHtml = readDist('noindex.html');
assert.match(noindexHtml, /<meta name="robots" content="noindex, nofollow"\s*\/>/);
assert.deepEqual(getCanonicals(noindexHtml), []);
assert.doesNotMatch(noindexHtml, /application\/ld\+json/);

const sitemap = readDist('sitemap.xml');
assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset[^>]+>/);
assert.match(sitemap, /<\/urlset>\s*$/);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.deepEqual(sitemapUrls, [`${origin}/`, `${origin}/privacy`, `${origin}/tos`]);
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, 'sitemap URLs must be unique');
sitemapUrls.forEach((value) => {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.origin, origin);
});

const robots = readDist('robots.txt');
assert.match(robots, /^User-agent: \*/m);
assert.match(robots, /^Allow: \/$/m);
assert.match(robots, new RegExp(`^Sitemap: ${origin.replaceAll('.', '\\.')}\\/sitemap\\.xml$`, 'm'));

const manifest = JSON.parse(readDist('manifest.webmanifest'));
assert.equal(manifest.id, '/');
assert.equal(manifest.start_url, '/');
assert.equal(manifest.scope, '/');
assert.equal(manifest.name, 'PaperStack');

const structuredDataMatch = homeHtml.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
assert.ok(structuredDataMatch, 'homepage JSON-LD must exist');
const structuredData = JSON.parse(structuredDataMatch[1]);
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'Organization'));
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'WebSite'));
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'SoftwareApplication'));
assert.ok(structuredData['@graph'].every((item) => item.url?.startsWith(`${origin}/`)));

const vercel = JSON.parse(readFileSync(path.join(projectRoot, 'vercel.json'), 'utf8'));
assert.ok(vercel.rewrites.some((rule) => rule.destination === '/noindex.html'));
assert.ok(vercel.headers.some((rule) => rule.headers?.some((header) => header.key === 'X-Robots-Tag' && header.value === 'noindex, nofollow')));

console.log(`SEO validation passed (${isPreview ? 'preview noindex' : 'production indexable'} build).`);