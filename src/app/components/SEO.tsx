import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
    SITE_INDEXABLE_PAGES,
    SITE_NAME,
    SITE_ORIGIN,
    SITE_SOCIAL_IMAGE,
    SITE_SOCIAL_IMAGE_ALT,
    SITE_SOCIAL_IMAGE_HEIGHT,
    SITE_SOCIAL_IMAGE_WIDTH,
} from '@/lib/siteConfig';
import { AI_NAME } from '@/features/ai/constants';

declare const __SITE_INDEXABLE_BUILD__: boolean;

function setMeta(attribute: 'name' | 'property', key: string, value: string) {
    let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }
    element.content = value;
}

export function SEO() {
    const { pathname } = useLocation();
    const page = SITE_INDEXABLE_PAGES[pathname as keyof typeof SITE_INDEXABLE_PAGES];

    useEffect(() => {
        if (document.documentElement.dataset.seoPath === pathname) return;

        const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
        const hostIsCanonical = window.location.hostname === new URL(SITE_ORIGIN).hostname;
        const isIndexable = Boolean(page && hostIsCanonical && __SITE_INDEXABLE_BUILD__);
        const canonicalUrl = `${SITE_ORIGIN}${pathname === '/' ? '/' : pathname}`;

        document.title = page?.title || (pathname === '/ai-preview' ? `${AI_NAME} preview | ${SITE_NAME}` : SITE_NAME);
        setMeta('name', 'robots', isIndexable ? 'index, follow' : 'noindex, nofollow');
        if (page) setMeta('name', 'description', page.description);

        if (isIndexable) {
            const canonicalElement = canonical || document.createElement('link');
            canonicalElement.rel = 'canonical';
            canonicalElement.href = canonicalUrl;
            if (!canonical) document.head.appendChild(canonicalElement);
            setMeta('property', 'og:type', 'website');
            setMeta('property', 'og:site_name', SITE_NAME);
            setMeta('property', 'og:title', page.title);
            setMeta('property', 'og:description', page.description);
            setMeta('property', 'og:image', SITE_SOCIAL_IMAGE);
            setMeta('property', 'og:image:width', SITE_SOCIAL_IMAGE_WIDTH);
            setMeta('property', 'og:image:height', SITE_SOCIAL_IMAGE_HEIGHT);
            setMeta('property', 'og:image:alt', SITE_SOCIAL_IMAGE_ALT);
            setMeta('property', 'og:url', canonicalUrl);
            setMeta('property', 'og:locale', 'en_NG');
            setMeta('name', 'twitter:card', 'summary_large_image');
            setMeta('name', 'twitter:title', page.title);
            setMeta('name', 'twitter:description', page.description);
            setMeta('name', 'twitter:image', SITE_SOCIAL_IMAGE);
            setMeta('name', 'twitter:image:alt', SITE_SOCIAL_IMAGE_ALT);
        } else {
            canonical?.remove();
        }
    }, [page, pathname]);

    return null;
}
