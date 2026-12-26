import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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
  assert.match(html, new RegExp(`property="og:image" content="${origin.replaceAll('.', '\\.')}\\/og-image\\.jpg"`));
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, new RegExp(`name="twitter:image" content="${origin.replaceAll('.', '\\.')}\\/og-image\\.jpg"`));
  assert.match(html, new RegExp(`property="og:url" content="${origin.replaceAll('.', '\\.')}${route.replaceAll('/', '\\/')}"`));
  assert.doesNotMatch(html, /papers-stack\.vercel\.app|paperstack\.com\.ng/);
  return html;
}

assert.ok(existsSync(path.join(distRoot, 'index.html')), 'dist/index.html must exist');
assert.ok(existsSync(path.join(distRoot, 'og-image.jpg')), 'dist/og-image.jpg must exist');
assert.ok(existsSync(path.join(distRoot, 'privacy/index.html')), 'privacy snapshot must exist');
assert.ok(existsSync(path.join(distRoot, 'terms/index.html')), 'terms snapshot must exist');
assert.equal(existsSync(path.join(distRoot, 'copyright/index.html')), false, 'retired copyright route must not have a snapshot');
assert.ok(existsSync(path.join(distRoot, 'join-the-team/index.html')), 'contributor snapshot must exist');
assert.ok(existsSync(path.join(distRoot, 'refunds/index.html')), 'refunds snapshot must exist');
assert.equal(existsSync(path.join(distRoot, 'tos/index.html')), false, 'old /tos path redirects and is not a second terms page');
assert.ok(existsSync(path.join(distRoot, 'noindex.html')), 'noindex shell must exist');
assert.ok(existsSync(path.join(distRoot, 'sw.js')), 'PWA service worker must exist');

const homeHtml = assertPublicPage('index.html', '/', siteConfig.indexablePages['/'].title);
const schoolsHtml = assertPublicPage('schools/index.html', '/schools', 'Nigerian Past Questions by School | PaperStack Nigeria');
assert.match(schoolsHtml, /<h1[^>]*>Past questions by school in Nigeria<\/h1>/);
assert.match(schoolsHtml, /YABATECH ND and HND papers are not available yet/);
assert.match(schoolsHtml, /href="\/unn"/);
assert.match(schoolsHtml, /"@type"\s*:\s*"CollectionPage"/);

const privacyHtml = assertPublicPage('privacy/index.html', '/privacy', 'Privacy Policy | PaperStack');
const termsHtml = assertPublicPage('terms/index.html', '/terms', 'Terms of Use | PaperStack');
const teamHtml = assertPublicPage('join-the-team/index.html', '/join-the-team', 'Join the Team | PaperStack Nigeria');
const refundsHtml = assertPublicPage('refunds/index.html', '/refunds', 'Refunds | PaperStack');
assert.match(privacyHtml, /<h1[^>]*>Privacy Policy<\/h1>/);
assert.match(termsHtml, /<h1[^>]*>Terms of Use<\/h1>/);
assert.match(teamHtml, /<h1[^>]*>Build the library your campus deserves\.<\/h1>/);
assert.match(teamHtml, /volunteer/i);
assert.equal((teamHtml.match(/href="https:\/\/chat\.whatsapp\.com\/KfneXnAfMW00PIDriU2CRv\?s=cl&amp;p=a&amp;iam=2"/g) || []).length, 2, 'both Join buttons must preserve the exact invitation URL');
assert.match(refundsHtml, /<h1[^>]*>Refunds<\/h1>/);
assert.match(privacyHtml, /Nigeria Data Protection Act 2023/);
assert.match(privacyHtml, /26 December 2026/);
assert.match(privacyHtml, /support@paperstack\.ng/);
assert.doesNotMatch(privacyHtml, /babalolagreatnation@gmail\.com/);
assert.match(termsHtml, /id="content-rights"/);
assert.match(termsHtml, /adults aged 18 or older/);
assert.match(privacyHtml, /adults aged 18 or older/);
assert.match(privacyHtml, /self-attestation/);
assert.match(termsHtml, /Exam Week/);
assert.match(termsHtml, /Content rights and concerns/);
assert.match(refundsHtml, /Google Play/);
assert.match(refundsHtml, /Apple/);
// Verify the visible support links on each public contact surface, including
// the contributor page and legal flow mailtos with prefilled subjects/bodies.
for (const [label, html] of Object.entries({ homeHtml, privacyHtml, termsHtml, refundsHtml, teamHtml })) {
  assert.match(html, /href="mailto:support@paperstack\.ng(?:\?|")/, `${label} must link to the public support inbox`);
}

// Check *all* generated HTML (including course pages and app shell), not JS
// bundles: owner/admin identities in code are not public support contacts.
const retiredSupportEmail = /babalolagreatnation@gmail\.com/i;
function validateContactHtml(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) validateContactHtml(file);
    else if (entry.isFile() && entry.name.endsWith('.html')) {
      const html = readFileSync(file, 'utf8');
      const relative = path.relative(distRoot, file).replaceAll('\\', '/');
      // Keep age eligibility prominently disclosed in legal/account flows,
      // not repeated across the public study catalog, metadata or marketing.
      if (!['terms/index.html', 'privacy/index.html', 'refunds/index.html', 'delete-account/index.html'].includes(relative)) {
        assert.doesNotMatch(html, /aged 18(?: and over| or older|\+)|18 years and over|adult (?:tertiary )?students|accounts are for adults/i,
          `age-gate marketing copy leaked into ${relative}`);
      }
      assert.doesNotMatch(html, retiredSupportEmail, `old public support address leaked into ${file}`);
      for (const link of html.matchAll(/href="mailto:([^?"]+)/gi)) {
        assert.equal(decodeURIComponent(link[1]), siteConfig.supportEmail, `public contact mailto in ${file}`);
      }
    }
  }
}
validateContactHtml(distRoot);

assert.doesNotMatch(privacyHtml, /SoftwareApplication/);
assert.doesNotMatch(termsHtml, /SoftwareApplication/);
assert.match(privacyHtml, /Gemini/);
assert.match(privacyHtml, /RevenueCat/);
assert.match(privacyHtml, /ImprovMX/);
assert.match(privacyHtml, /paid Gemini API/);
assert.match(privacyHtml, /https:\/\/paperstack\.ng\/delete-account/);
assert.match(privacyHtml, /self-attestation/);
assert.doesNotMatch(privacyHtml, /We follow the Nigeria Data Protection Act/);
assert.doesNotMatch(termsHtml, /Gemini|OpenAI|Anthropic/);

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
  `${origin}/terms`,
  `${origin}/join-the-team`,
  `${origin}/refunds`,
  `${origin}/schools`,
  `${origin}/unn`,
  `${origin}/unn/biology-education`,
  `${origin}/unn/biology-education/mcb-201-past-questions`,
];
for (const value of requiredUrls) {
  assert.ok(sitemapUrls.includes(value), `sitemap missing ${value}`);
}
assert.ok(!sitemapUrls.includes(`${origin}/ai-preview`), 'ai preview must stay out of the sitemap');
assert.doesNotMatch(sitemap, /admin\.paperstack\.ng/, 'the admin host must stay out of the sitemap');
assert.ok(!sitemapUrls.includes(`${origin}/tos`), 'the old terms URL redirects and stays out of the sitemap');
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, 'sitemap URLs must be unique');
assert.ok(!existsSync(path.join(distRoot, 'ai-preview', 'index.html')), 'ai preview must not be prerendered');
assert.ok(sitemapUrls.length > 20, 'sitemap should include hub pages and courses that have papers');
assert.doesNotMatch(sitemap, /gsp-202-past-questions/);
assert.doesNotMatch(sitemap, /\/yabatech/);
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
assert.doesNotMatch(robots, /admin\.paperstack\.ng/);
assert.match(robots, new RegExp(`^Sitemap: ${origin.replaceAll('.', '\\.')}\\/sitemap\\.xml$`, 'm'));

const manifest = JSON.parse(readDist('manifest.webmanifest'));
assert.equal(manifest.id, '/');
// Installed PWAs open the app shell. `/` stays the indexable marketing URL.
assert.equal(manifest.start_url, '/splash');
assert.equal(manifest.scope, '/');
assert.equal(manifest.name, 'PaperStack');

const headHtml = homeHtml.slice(0, homeHtml.indexOf('</head>'));
assert.match(headHtml, /paperstack_signed_in/, 'homepage keeps the signed-in hint script');
assert.match(headHtml, /ps-skip-landing/, 'homepage can hide prerendered landing before paint');
assert.match(headHtml, /firebase:authUser:/, 'homepage hint also sees Firebase local persistence');
assert.match(headHtml, /display-mode:\s*standalone/);
assert.match(headHtml, /preview=landing/);
assert.match(homeHtml, /<h1[\s\S]*See which exam questions your school/, 'signed-in hint must not strip prerendered landing content');
assert.match(noindexHtml, /paperstack_signed_in/);
assert.match(readDist('schools/index.html'), /<h1/i);
assert.match(readDist('schools/index.html'), /paperstack_signed_in/);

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
assert.equal(organization.sameAs, undefined, 'founder profile is not an equivalent company identity');
const application = structuredData['@graph'].find((item) => item['@type'] === 'SoftwareApplication');
assert.equal(application.publisher['@id'], organization['@id']);
assert.equal(organization.contactPoint.email, siteConfig.supportEmail);
assert.equal(organization.contactPoint.telephone, `+${siteConfig.whatsappNumber}`);
assert.equal(organization.contactPoint.url, `https://wa.me/${siteConfig.whatsappNumber}`);
const faq = structuredData['@graph'].find((item) => item['@type'] === 'FAQPage');
assert.ok(faq, 'homepage FAQPage must exist');
assert.ok(faq.mainEntity.length >= 5);
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'WebSite'));
assert.ok(structuredData['@graph'].some((item) => item['@type'] === 'SoftwareApplication'));
assert.ok(structuredData['@graph'].filter((item) => item.url).every((item) => item.url === origin || item.url.startsWith(`${origin}/`)));
assert.equal(homeHtml.match(/<script type="application\/ld\+json">/g).length, 1, 'homepage must have one JSON-LD script');
assert.match(homeHtml, /<h1[\s\S]*See which exam questions your school/);
assert.match(homeHtml, /keeps bringing back/);
assert.match(homeHtml, /Type your course code/);
assert.match(homeHtml, /built for Nigerian university and polytechnic students/);
assert.match(homeHtml, /Built for students in Nigeria/);
assert.doesNotMatch(homeHtml, /students signed up/, 'do not prerender a guessed or zero signup count');
assert.match(homeHtml, /Find your/);
assert.match(homeHtml, /More schools are on the way/);
assert.match(homeHtml, /href="\/terms"/);
assert.match(homeHtml, /href="\/privacy"/);
assert.doesNotMatch(homeHtml, /href="\/copyright"/);
assert.match(homeHtml, /href="\/join-the-team"/);
assert.match(homeHtml, /Papers are for study only/);
assert.match(homeHtml, /href="\/schools"/);
assert.match(homeHtml, /href="\/unn"/);
assert.match(homeHtml, new RegExp(`https://wa\\.me/${siteConfig.whatsappNumber}`));
assert.doesNotMatch(homeHtml, /2349151782993/);
assert.doesNotMatch(homeHtml, /in affiliation/);
assert.doesNotMatch(homeHtml, /YABATECH, UNN/);

function assertCatalogPage(file, { code, school, indexable = true, canonicalPath }) {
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
    assert.equal(org.contactPoint.telephone, `+${siteConfig.whatsappNumber}`);
    assert.equal(org.contactPoint.email, siteConfig.supportEmail);
    if (canonicalPath) {
      assert.deepEqual(getCanonicals(html), [`${origin}${canonicalPath}`]);
      const crumbs = data['@graph'].find((item) => item['@type'] === 'BreadcrumbList');
      const crumbUrls = crumbs.itemListElement.map((item) => item.item);
      assert.ok(crumbUrls.includes(`${origin}${canonicalPath}`), `${file} breadcrumb missing canonical`);
      assert.ok(crumbUrls.every((value) => !value.includes('/yabatech')));
    }
    const pageFaq = data['@graph'].find((item) => item['@type'] === 'FAQPage');
    assert.ok(pageFaq?.mainEntity?.length >= 2, `${file} needs a FAQ block`);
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
assert.equal(existsSync(path.join(distRoot, 'yabatech/index.html')), false, 'YABATECH has no public page until it has its own papers');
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
const unn = catalog.schools.find((school) => school.slug === 'unn');
const yabatech = catalog.schools.find((school) => school.slug === 'yabatech');
assert.equal(yabatech?.comingSoon, true);
assert.equal(yabatech?.departments?.length || 0, 0);
assert.ok((unn?.departments?.length || 0) > 0, 'education departments belong under UNN');
const gsp202 = unn?.courses.find((course) => course.code === 'GSP 202');
const mcb201 = unn?.departments.find((department) => department.slug === 'biology-education')?.courses.find((course) => course.code === 'MCB 201');
assert.ok(gsp202 && mcb201);
assert.equal(mcb201.path, '/unn/biology-education/mcb-201-past-questions');
assertCatalogPage('unn/gsp-202-past-questions/index.html', {
  code: 'GSP 202',
  school: 'UNN',
  indexable: gsp202.paperCount > 0,
  canonicalPath: '/unn/gsp-202-past-questions',
});
assertCatalogPage('unn/biology-education/mcb-201-past-questions/index.html', {
  code: 'MCB 201',
  school: 'UNN',
  indexable: mcb201.paperCount > 0,
  canonicalPath: '/unn/biology-education/mcb-201-past-questions',
});
assertCatalogPage('unn/biology-education/index.html', {
  code: '',
  school: 'UNN',
  indexable: true,
  canonicalPath: '/unn/biology-education',
});
assertCatalogPage('unn/index.html', { code: '', school: 'UNN', indexable: true, canonicalPath: '/unn' });
const biologyHtml = readDist('unn/biology-education/index.html');
assert.match(biologyHtml, /href="\/unn\/biology-education\/mcb-201-past-questions"/);
assert.match(biologyHtml, /University of Nigeria/);
assert.doesNotMatch(biologyHtml, /in affiliation/);
assert.doesNotMatch(biologyHtml, /YABATECH/);
const sampleZero = zeroPaperCourses.find((course) => course.path.startsWith('/unn/biology-education/'));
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
assert.equal(siteConfig.areaServed, 'Nigeria');
assert.equal(siteConfig.supportEmail, 'support@paperstack.ng');
assert.equal(siteConfig.whatsappNumber, '2349060725597');
assert.equal(siteConfig.logo.width, 512);
assert.equal(siteConfig.logo.height, 512);
const siteConfigTs = readFileSync(path.join(projectRoot, 'src/lib/siteConfig.ts'), 'utf8');
assert.match(siteConfigTs, new RegExp(`export const SITE_ORIGIN = '${origin}';`));
assert.match(siteConfigTs, /PaperStack Nigeria/);
assert.match(siteConfigTs, new RegExp(`export const SUPPORT_EMAIL = '${siteConfig.supportEmail}';`));
assert.match(siteConfigTs, /export const SUPPORT_MAILTO = `mailto:\$\{SUPPORT_EMAIL\}`;/);
const helpSource = readFileSync(path.join(projectRoot, 'src/app/components/HelpSupport.tsx'), 'utf8');
assert.match(helpSource, /window\.location\.href = SUPPORT_MAILTO;/, 'in-app Help must open the shared support mailto');
const legalSource = readFileSync(path.join(projectRoot, 'src/app/components/legal/LegalPage.tsx'), 'utf8');
assert.match(legalSource, /\$\{SUPPORT_MAILTO\}\?subject=/, 'in-app refund and takedown forms use the shared support mailto');
const viewerSource = readFileSync(path.join(projectRoot, 'src/app/components/PastQuestionsViewer.tsx'), 'utf8');
assert.match(viewerSource, /SUPPORT_EMAIL/, 'paper report confirmations use the shared support email');
const stackySource = readFileSync(path.join(projectRoot, 'api/stacky-chat.ts'), 'utf8');
assert.match(stackySource, /supportEmail: SUPPORT_EMAIL/, 'Stacky receives the same configured public support address');
assert.match(readFileSync(path.join(projectRoot, 'SECURITY.md'), 'utf8'), /\*\*Email:\*\* support@paperstack\.ng/);

assert.match(siteConfigTs, new RegExp(`export const WHATSAPP_NUMBER = '${siteConfig.whatsappNumber}';`));
assert.doesNotMatch(siteConfigTs, /2349151782993/);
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
assert.ok(Array.isArray(vercel.redirects) && vercel.redirects.length > 0, 'moved YABATECH URLs need permanent redirects');
assert.ok(
  vercel.redirects.every((rule) => !String(rule.source).includes('/__/') && !String(rule.destination).includes('/__/')),
  'redirects must not touch /__/ paths'
);
const yabatechRedirects = [
  ['/yabatech/:department/:course', '/unn/:department/:course'],
  ['/yabatech/:department', '/unn/:department'],
  ['/yabatech', '/unn'],
];
for (const [source, destination] of yabatechRedirects) {
  const rule = vercel.redirects.find((item) => item.source === source);
  assert.ok(rule, `missing redirect ${source}`);
  assert.equal(rule.destination, destination);
  assert.equal(rule.statusCode, 301);
}
assert.equal(vercel.redirects.find((item) => item.source === '/copyright')?.destination, '/terms#content-rights');
assert.ok(!sitemapUrls.includes(`${origin}/copyright`));
const termsRedirect = vercel.redirects.find((item) => item.source === '/tos');
assert.equal(termsRedirect?.destination, '/terms');
assert.equal(termsRedirect?.statusCode, 301);
for (const legalPath of ['/privacy', '/terms', '/refunds', '/join-the-team']) {
  assert.ok(
    vercel.rewrites.some((rule) => rule.source === legalPath && rule.destination === `${legalPath}/index.html`),
    `${legalPath} must be served as a prerendered page`
  );
}
const noindexTokens = vercel.rewrites.find((rule) => rule.destination === '/noindex.html').source.match(/\(([^)]+)\)/)[1].split('|');
assert.ok(noindexTokens.includes('ai-preview'), 'ai preview must use the noindex shell');
assert.ok(noindexTokens.includes('stacky'), 'stacky must use the noindex shell');
for (const publicPath of ['/schools', '/unn', '/unn/biology-education/mcb-201-past-questions', '/unn/gsp-202-past-questions']) {
  const first = publicPath.split('/').filter(Boolean)[0];
  assert.ok(!noindexTokens.some((token) => first === token || first.startsWith(token)), `${publicPath} must stay out of the noindex rewrite`);
}
const noindexSource = vercel.rewrites.find((rule) => rule.destination === '/noindex.html').source;
const noindexPattern = new RegExp(`^${noindexSource}$`);
for (const legalPath of ['/privacy', '/terms', '/refunds', '/join-the-team']) {
  assert.equal(noindexPattern.test(legalPath), false, `${legalPath} must not match the noindex rewrite`);
}
assert.equal(noindexPattern.test('/course/abc'), true, 'course papers stay on the app shell');
assert.equal(noindexPattern.test('/view-paper/abc'), true, 'the paper viewer stays on the app shell');
const immutableHeader = vercel.headers.find((rule) => rule.headers?.some((header) => header.value === 'public, max-age=31536000, immutable'));
assert.ok(immutableHeader, 'hashed asset cache header must exist');
assert.match(immutableHeader.source, /\(\?!__\)/, 'immutable cache header must not apply to /__/*');
const reservedHeader = vercel.headers.find((rule) => rule.source === '/__/:path*');
assert.ok(reservedHeader?.headers?.some((header) => header.key === 'Cache-Control' && header.value === 'private, no-store'));
const adminRoot = vercel.redirects.find((rule) => rule.source === '/' && rule.has?.some((item) => item.value === 'admin.paperstack.ng'));
assert.equal(adminRoot?.destination, '/admin');
assert.equal(adminRoot?.statusCode, 302);
const adminRedirect = vercel.redirects.find((rule) => rule.source === '/admin' && rule.has?.some((item) => item.value === 'paperstack.ng'));
assert.equal(adminRedirect?.destination, 'https://paperstack.ng/');
assert.equal(adminRedirect?.statusCode, 302);
assert.doesNotMatch(adminRedirect?.destination || '', /admin\.paperstack/);
assert.ok(vercel.rewrites.some((rule) => rule.has?.some((item) => item.value === 'admin.paperstack.ng') && rule.destination === '/noindex.html'));
assert.ok(vercel.headers.some((rule) => rule.has?.some((item) => item.value === 'admin.paperstack.ng') && rule.headers?.some((header) => header.key === 'X-Robots-Tag' && header.value === 'noindex, nofollow')));
const csp = vercel.headers.flatMap((rule) => rule.headers || []).find((header) => header.key === 'Content-Security-Policy')?.value || '';
assert.match(csp, /https:\/\/admin\.paperstack\.ng/);
assert.match(csp, /https:\/\/appleid\.apple\.com/);
assert.match(csp, /https:\/\/api\.revenuecat\.com/);
assert.ok(authProxyIndex < noindexIndex, 'the Firebase auth proxy stays ahead of the app shell');

console.log(`SEO validation passed (${isPreview ? 'preview noindex' : 'production indexable'} build).`);