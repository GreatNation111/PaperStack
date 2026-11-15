import React from 'react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { PublicRoutes } from '../src/public/PublicRoutes';
import { buildHead, listPrerenderPaths } from '../src/public/meta';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const template = readFileSync(path.join(dist, 'index.html'), 'utf8');

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function replaceMeta(html: string, pattern: RegExp, tag: string) {
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace('</head>', `  ${tag}\n</head>`);
}

function renderPage(url: string) {
  const body = renderToString(
    <StaticRouter location={url}>
      <PublicRoutes />
    </StaticRouter>
  );
  const head = buildHead(url);
  const preview = /<meta name="robots" content="noindex, nofollow"/.test(template);
  const robots = preview ? 'noindex, nofollow' : head.robots;
  const jsonLd = JSON.stringify(head.jsonLd).replace(/</g, '\\u003c');
  let html = template.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">${body}</div>`);
  const previewAttr = preview ? ' data-seo-preview="true"' : '';
  html = html.replace(/<html lang="en"(?: data-seo-path="[^"]*")?(?: data-seo-preview="true")?>/, `<html lang="en" data-seo-path="${head.path}"${previewAttr}>`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(head.title)}</title>`);
  html = replaceMeta(
    html,
    /<meta name="robots" content="[^"]*"\s*\/?>/,
    `<meta name="robots" content="${robots}" />`
  );
  html = replaceMeta(
    html,
    /<meta name="description" content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${escapeHtml(head.description)}" />`
  );
  html = replaceMeta(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${escapeHtml(head.title)}">`
  );
  html = replaceMeta(
    html,
    /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${escapeHtml(head.description)}">`
  );
  html = replaceMeta(html, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${head.canonical}">`);
  html = replaceMeta(html, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${escapeHtml(head.title)}">`);
  html = replaceMeta(
    html,
    /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${escapeHtml(head.description)}">`
  );
  html = replaceMeta(html, /<meta name="twitter:url" content="[^"]*"\s*\/?>/, `<meta name="twitter:url" content="${head.canonical}">`);
  html = html.replace(/<meta property="og:site_name" content="[^"]*"\s*\/?>/, '<meta property="og:site_name" content="PaperStack Nigeria">');

  if (!preview) {
    const canonicalTag = `<link rel="canonical" href="${head.canonical}" />`;
    if (/<link rel="canonical" href="[^"]*"\s*\/?>/.test(html)) {
      html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, canonicalTag);
    } else {
      html = html.replace('</head>', `  ${canonicalTag}\n</head>`);
    }
  } else {
    html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, '');
  }
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${jsonLd}</script>`);

  if (!body.includes('<h1')) {
    throw new Error(`Prerender for ${url} did not include an H1`);
  }
  return html;
}

const stylesheet = template.match(/<link rel="stylesheet"[^>]*>/)?.[0] || '';
const notFound = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Page not found | PaperStack Nigeria</title>
  <meta name="description" content="This page is not part of PaperStack Nigeria." />
  <meta name="robots" content="noindex, nofollow" />
  ${stylesheet}
</head>
<body>
  <main style="max-width:40rem;margin:4rem auto;padding:0 1.5rem;font-family:Inter,system-ui,sans-serif;color:#0A2540">
    <p style="font-weight:700;color:#4F46E5">PaperStack Nigeria</p>
    <h1>This page is not on PaperStack Nigeria</h1>
    <p>The address may be mistyped, or the page was never published. Browse past questions by school and course code, or go back to the home page.</p>
    <p><a href="/">Home</a> · <a href="/schools">Browse past questions</a></p>
  </main>
</body>
</html>
`;

for (const url of listPrerenderPaths()) {
  const html = renderPage(url);
  if (url === '/') {
    writeFileSync(path.join(dist, 'index.html'), html);
    continue;
  }
  const file = path.join(dist, url.slice(1), 'index.html');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, html);
}

writeFileSync(path.join(dist, '404.html'), notFound);
console.log(`Prerendered ${listPrerenderPaths().length} public pages and 404.html.`);
