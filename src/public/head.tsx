import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  SITE_SOCIAL_IMAGE,
  SITE_SOCIAL_IMAGE_ALT,
  SITE_SOCIAL_IMAGE_HEIGHT,
  SITE_SOCIAL_IMAGE_WIDTH,
} from '@/lib/siteConfig';
import { buildHead, type PageHead } from './meta';

function upsertMeta(attribute: 'name' | 'property', key: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  if (element.content !== value) element.content = value;
}

function jsonLdText(value: PageHead['jsonLd']) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function applyPublicHead(meta: PageHead) {
  const preview = document.documentElement.dataset.seoPreview === 'true';
  const robots = preview ? 'noindex, nofollow' : meta.robots;
  const indexable = robots === 'index, follow';
  if (document.title !== meta.title) document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', robots);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', 'PaperStack Nigeria');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', meta.canonical);
  upsertMeta('property', 'og:image', SITE_SOCIAL_IMAGE);
  upsertMeta('property', 'og:image:width', SITE_SOCIAL_IMAGE_WIDTH);
  upsertMeta('property', 'og:image:height', SITE_SOCIAL_IMAGE_HEIGHT);
  upsertMeta('property', 'og:image:alt', SITE_SOCIAL_IMAGE_ALT);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:url', meta.canonical);
  upsertMeta('name', 'twitter:image', SITE_SOCIAL_IMAGE);
  upsertMeta('name', 'twitter:image:alt', SITE_SOCIAL_IMAGE_ALT);

  const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!indexable) {
    canonical?.remove();
  } else if (canonical) {
    if (canonical.href !== meta.canonical) canonical.href = meta.canonical;
  } else {
    const link = document.createElement('link');
    link.rel = 'canonical';
    link.href = meta.canonical;
    document.head.appendChild(link);
  }

  const scripts = [...document.head.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')];
  const payload = jsonLdText(meta.jsonLd);
  const primary = scripts[0];
  if (primary) {
    if (primary.textContent !== payload) primary.textContent = payload;
    for (const extra of scripts.slice(1)) extra.remove();
  } else if (indexable) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = payload;
    document.head.appendChild(script);
  }

  document.documentElement.dataset.seoPath = meta.path;
}

export function PublicHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = buildHead(pathname);
    const preview = document.documentElement.dataset.seoPreview === 'true';
    const robots = preview ? 'noindex, nofollow' : meta.robots;
    const currentRobots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content;
    if (
      document.documentElement.dataset.seoPath === meta.path &&
      document.title === meta.title &&
      currentRobots === robots
    ) {
      return;
    }
    applyPublicHead(meta);
  }, [pathname]);

  return null;
}
