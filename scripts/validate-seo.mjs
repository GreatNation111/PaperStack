import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN, robotsTxt, sitemapXml, siteConfig } from './publicSite.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(projectRoot, 'dist');
const origin = SITE_ORIGIN;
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

const homeHtml = assertPublicPage('index.html', '/', 'PaperStack Nigeria – Past Questions for YABATECH, UNN &amp; more');

assertPublicPage('privacy/index.html', '/privacy', 'Privacy Policy | PaperStack');
assertPublicPage('tos/index.html', '/tos', 'Terms of Service | PaperStack');

const noindexHtml = readDist('noindex.html');
assert.match(noindexHtml, /<meta name="robots" content="noindex, nofollow"\s*\/>/);
assert.deepEqual(getCanonicals(noindexHtml), []);
assert.doesNotMatch(noindexHtml, /application\/ld\+json/);

const sitemap = readDist('sitemap.xml');
assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset[^>]+>/);
assert.match(sitemap, /<\/urlset>\s*$/);
assert.match(sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const requiredUrls = [
  `${origin}/`,
  `${origin}/privacy`,
  `${origin}/tos`,
  `${origin}/schools`,
  `${origin}/yabatech`,
  `${origin}/unn`,
  `${origin}/yabatech/biology-education`,
  `${origin}/yabatech/biology-education/mcb-201-past-questions`,
];
for (const value of requiredUrls) {
  assert.ok(sitemapUrls.includes(value), `sitemap missing ${value}`);
}
assert.ok(!sitemapUrls.includes(`${origin}/ai-preview`), 'ai preview must stay out of the sitemap');
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, 'sitemap URLs must be unique');
assert.ok(!existsSync(path.join(distRoot, 'ai-preview', 'index.html')), 'ai preview must not be prerendered');
assert.ok(sitemapUrls.length > 20, 'sitemap should include hub pages and courses that have papers');
assert.doesNotMatch(sitemap, /gsp-202-past-questions/);
sitemapUrls.forEach((value) => {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.origin, origin);
  assert.doesNotMatch(url.pathname, /^\/(past-questions|course|explore|repeated-questions)(\/|$)/);
});

const robots = readDist('robots.txt');
assert.equal(robots, robotsTxt());
assert.equal(readDist('sitemap.xml'), sitemapXml());
assert.equal(readFileSync(path.join(projectRoot, 'public/robots.txt'), 'utf8'), robotsTxt());
assert.equal(readFileSync(path.join(projectRoot, 'public/sitemap.xml'), 'utf8'), sitemapXml());
assert.match(robots, /^User-agent: \*/m);
assert.match(robots, /^Allow: \/$/m);
assert.match(robots, /^Disallow: \/ai-preview$/m);
assert.match(robots, new RegExp(`^Sitemap: ${origin.replaceAll('.', '\\.')}\\/sitemap\\.xml$`, 'm'));

const manifest = JSON.parse(readDist('manifest.webmanifest'));
assert.equal(manifest.id, '/');
assert.equal(manifest.start_url, '/');
assert.equal(manifest.scope, '/');
assert.equal(manifest.name, 'PaperStack');

const structuredDataMatch = homeHtml.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
assert.ok(structuredDataMatch, 'homepage JSON-LD must exist');
const structuredData = JSON.parse(structuredDataMatch[1]);
const organization = structuredData['@graph'].find((item) => item['@type'] === 'Organization');
assert.equal(organization.name, 'PaperStack Nigeria');
assert.equal(organization.alternateName, 'PaperStack');
assert.equal(organization.url, origin);
assert.equal(organization.logo['@type'], 'ImageObject');
assert.equal(organization.logo.url, `${origin}/pwa-512x512.png`);
assert.equal(organization.logo.width, 512);
assert.equal(organization.logo.height, 512);
assert.equal(organization.areaServed.name, 'Nigeria');
assert.deepEqual(organization.sameAs, siteConfig.sameAs);
const faq = structuredData['@graph'].find((item) => item['@type'] === 'FAQPage');
assert.ok(faq, 'homepage FAQPage must exist');
assert.ok(faq.mainEntity.length >= 5);
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'WebSite'));
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'SoftwareApplication'));
assert.ok(structuredData['@graph'].filter((item) => item.url).every((item) => item.url === origin || item.url.startsWith(`${origin}/`)));
assert.equal(homeHtml.match(/<script type="application\/ld\+json">/g).length, 1, 'homepage must have one JSON-LD script');
assert.match(homeHtml, /<h1[\s\S]*PaperStack Nigeria/);
assert.match(homeHtml, /YABATECH/);
assert.match(homeHtml, /href="\/schools"/);
assert.match(homeHtml, /href="\/unn\/gsp-202-past-questions"/);
assert.match(homeHtml, /Browse past questions by school and course/);

function assertCatalogPage(file, { code, school, indexable = true }) {
  assert.ok(existsSync(path.join(distRoot, file)), `${file} must be prerendered`);
  const html = readDist(file);
  assert.match(html, /<h1[\s\S]*past questions/i);
  if (code) assert.match(html, new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(' ', '\\s*')));
  assert.match(html, new RegExp(school));
  assert.match(html, /past questions/i);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /href="\/signin"/);
  assert.doesNotMatch(html, /firebasestorage|pdfUrl|storagePath|googleapis\.com\/v0/);
  if (!isPreview) {
    assert.match(
      html,
      indexable
        ? /<meta name="robots" content="index, follow"\s*\/>/
        : /<meta name="robots" content="noindex, follow"\s*\/>/
    );
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match, `${file} JSON-LD must exist`);
    const data = JSON.parse(match[1]);
    assert.equal(html.match(/<script type="application\/ld\+json">/g).length, 1);
    const org = data['@graph'].find((item) => item['@type'] === 'Organization');
    assert.equal(org.name, 'PaperStack Nigeria');
    assert.equal(org.alternateName, 'PaperStack');
    assert.deepEqual(org.sameAs, siteConfig.sameAs);
    if (code) {
      const course = data['@graph'].find((item) => item['@type'] === 'Course');
      assert.ok(course, `${file} needs Course schema`);
      assert.match(course.name, new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(' ', '\\s*')));
      assert.match(course.description, /past questions/i);
      assert.match(course.description, new RegExp(school));
    }
    assert.ok(data['@graph'].some((item) => item['@type'] === 'BreadcrumbList'));
  }
  return html;
}

assert.ok(existsSync(path.join(distRoot, 'schools/index.html')));
assert.ok(existsSync(path.join(distRoot, 'yabatech/index.html')));
assert.ok(existsSync(path.join(distRoot, 'unn/index.html')));
const catalogRaw = readFileSync(path.join(projectRoot, 'src/data/public-catalog.json'), 'utf8');
assert.doesNotMatch(catalogRaw, /firebasestorage|pdfUrl|storagePath|FB_SA_PRIVATE_KEY/);
const catalog = JSON.parse(catalogRaw);
const zeroPaperCourses = [];
const indexedCourses = [];
for (const school of catalog.schools) {
  for (const course of school.courses || []) {
    (course.paperCount > 0 ? indexedCourses : zeroPaperCourses).push(course);
  }
  for (const department of school.departments || []) {
    for (const course of department.courses || []) {
      (course.paperCount > 0 ? indexedCourses : zeroPaperCourses).push(course);
    }
  }
}
assert.ok(zeroPaperCourses.length > 0, 'repository catalog should include courses with no papers');
assert.ok(indexedCourses.length > 0, 'repository catalog should include courses with papers');
for (const course of zeroPaperCourses) {
  assert.ok(!sitemapUrls.includes(`${origin}${course.path}`), `${course.path} has no papers and must stay out of the sitemap`);
}
for (const course of indexedCourses) {
  assert.ok(sitemapUrls.includes(`${origin}${course.path}`), `${course.path} has papers and must be in the sitemap`);
}
assert.equal(catalog.stats.indexableCourses, indexedCourses.length);
assert.equal(catalog.stats.noindexCourses, zeroPaperCourses.length);
const gsp202 = catalog.schools.find((school) => school.slug === 'unn')?.courses.find((course) => course.code === 'GSP 202');
const mcb201 = catalog.schools
  .find((school) => school.slug === 'yabatech')
  ?.departments.find((department) => department.slug === 'biology-education')
  ?.courses.find((course) => course.code === 'MCB 201');
assert.ok(gsp202 && mcb201);
assertCatalogPage('unn/gsp-202-past-questions/index.html', { code: 'GSP 202', school: 'UNN', indexable: gsp202.paperCount > 0 });
assertCatalogPage('yabatech/biology-education/mcb-201-past-questions/index.html', { code: 'MCB 201', school: 'YABATECH', indexable: mcb201.paperCount > 0 });
assertCatalogPage('yabatech/biology-education/index.html', { code: '', school: 'YABATECH', indexable: true });
const biologyHtml = readDist('yabatech/biology-education/index.html');
assert.match(biologyHtml, /href="\/yabatech\/biology-education\/mcb-201-past-questions"/);
const sampleZero = zeroPaperCourses.find((course) => course.path.startsWith('/yabatech/biology-education/'));
assert.ok(sampleZero, 'biology education should still list a course with no papers');
assert.match(biologyHtml, new RegExp(`href="${sampleZero.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
if (!isPreview && gsp202.paperCount < 1) {
  assert.match(readDist('unn/gsp-202-past-questions/index.html'), /<meta name="robots" content="noindex, follow"\s*\/>/);
}
const notFound = readDist('404.html');
assert.match(notFound, /<meta name="robots" content="noindex, nofollow"\s*\/>/);
assert.match(notFound, /<h1>This page is not on PaperStack Nigeria<\/h1>/);
assert.match(notFound, /href="\/schools"/);
assert.doesNotMatch(notFound, /<script type="module"/);

const vercel = JSON.parse(readFileSync(path.join(projectRoot, 'vercel.json'), 'utf8'));
assert.ok(vercel.rewrites.some((rule) => rule.destination === '/noindex.html'));
assert.ok(vercel.headers.some((rule) => rule.headers?.some((header) => header.key === 'X-Robots-Tag' && header.value === 'noindex, nofollow')));

assert.equal(siteConfig.name, 'PaperStack Nigeria');
assert.equal(siteConfig.alternateName, 'PaperStack');
assert.deepEqual(siteConfig.sameAs, ['https://x.com/obaibiolorun']);
assert.equal(siteConfig.areaServed, 'Nigeria');
assert.equal(siteConfig.logo.width, 512);
assert.equal(siteConfig.logo.height, 512);
const siteConfigTs = readFileSync(path.join(projectRoot, 'src/lib/siteConfig.ts'), 'utf8');
assert.match(siteConfigTs, new RegExp(`export const SITE_ORIGIN = '${origin}';`));
assert.match(siteConfigTs, /PaperStack Nigeria/);
assert.match(siteConfigTs, /https:\/\/x\.com\/obaibiolorun/);
assert.doesNotMatch(siteConfigTs, /import\s+.*site\.config\.json/);
for (const [route, page] of Object.entries(siteConfig.indexablePages)) {
  assert.match(siteConfigTs, new RegExp(page.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(siteConfigTs, new RegExp(`'${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`));
}

const proxyOrigin = `https://${siteConfig.firebaseAuthDomain}`;
const noindexIndex = vercel.rewrites.findIndex((rule) => rule.destination === '/noindex.html');
const authProxyIndex = vercel.rewrites.findIndex((rule) => rule.source === '/__/auth/:path*');
const firebaseProxyIndex = vercel.rewrites.findIndex((rule) => rule.source === '/__/firebase/:path*');
assert.equal(vercel.rewrites.some((rule) => rule.destination === '/index.html'), false, 'unknown paths must not rewrite to the SPA shell');
assert.ok(noindexIndex > authProxyIndex, 'signed-in app routes stay on the noindex shell');
assert.ok(authProxyIndex >= 0 && authProxyIndex < noindexIndex, '/__/auth proxy must come first');
assert.ok(firebaseProxyIndex >= 0 && firebaseProxyIndex < noindexIndex, '/__/firebase proxy must come first');
assert.equal(vercel.rewrites[authProxyIndex].destination, `${proxyOrigin}/__/auth/:path*`);
assert.equal(vercel.rewrites[firebaseProxyIndex].destination, `${proxyOrigin}/__/firebase/:path*`);
assert.ok(!vercel.redirects, 'vercel.json must not redirect /__/ paths');
const noindexTokens = vercel.rewrites.find((rule) => rule.destination === '/noindex.html').source.match(/\(([^)]+)\)/)[1].split('|');
assert.ok(noindexTokens.includes('ai-preview'), 'ai preview must use the noindex shell');
assert.ok(noindexTokens.includes('stacky'), 'stacky must use the noindex shell');
for (const publicPath of ['/schools', '/yabatech', '/yabatech/biology-education/mcb-201-past-questions', '/unn/gsp-202-past-questions']) {
  const first = publicPath.split('/').filter(Boolean)[0];
  assert.ok(!noindexTokens.some((token) => first === token || first.startsWith(token)), `${publicPath} must stay out of the noindex rewrite`);
}
const immutableHeader = vercel.headers.find((rule) => rule.headers?.some((header) => header.value === 'public, max-age=31536000, immutable'));
assert.ok(immutableHeader, 'hashed asset cache header must exist');
assert.match(immutableHeader.source, /\(\?!__\)/, 'immutable cache header must not apply to /__/*');
const reservedHeader = vercel.headers.find((rule) => rule.source === '/__/:path*');
assert.ok(reservedHeader?.headers?.some((header) => header.key === 'Cache-Control' && header.value === 'private, no-store'));

console.log(`SEO validation passed (${isPreview ? 'preview noindex' : 'production indexable'} build).`);