const PAPER_ID = /^[A-Za-z0-9_-]{1,128}$/;
const GIFT_CODE = /^[a-hjkmnp-z2-9]{10}$/;
const REF_CODE = /^[a-hjkmnp-z2-9]{8}$/;

/**
 * Turns a store deep link into an in-app path.
 * https://paperstack.ng/share/:id and paperstack://share/:id open the paper.
 * /gift/:code and /signup?ref= open those screens. Anything else is ignored.
 */
export function nativePathFromUrl(raw: string): string | null {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== 'paperstack:' && url.origin !== 'https://paperstack.ng') return null;
    const path = appPath(url);
    const share = path.match(/^\/share\/([^/]+)$/);
    if (share && PAPER_ID.test(share[1])) return `/view-paper/${share[1]}`;
    const gift = path.match(/^\/gift\/([^/]+)$/);
    if (gift && GIFT_CODE.test(gift[1])) return `/gift/${gift[1]}`;
    if (path === '/signup' && !url.searchParams.has('ref')) return '/signup';
    const ref = url.searchParams.get('ref');
    if (ref && REF_CODE.test(ref) && (path === '/' || path === '/signup' || path === '/welcome')) {
        return `/signup?ref=${ref}`;
    }
    return null;
}

function appPath(url: URL): string {
    const protocol = url.protocol.replace(':', '');
    if (protocol === 'paperstack') {
        const host = (url.hostname || '').toLowerCase();
        const rest = url.pathname || '';
        if (host && host !== 'paperstack.ng' && host !== 'localhost') {
            const joined = `/${host}${rest.startsWith('/') ? rest : `/${rest}`}`;
            return joined.replace(/\/+$/, '') || '/';
        }
    }
    return (url.pathname || '/').replace(/\/+$/, '') || '/';
}

export function pathFromPushData(data: unknown): string | null {
    if (!data || typeof data !== 'object') return null;
    const link = (data as { link?: unknown }).link;
    if (typeof link !== 'string' || !link.startsWith('/') || link.startsWith('//')) return null;
    if (link.length > 300) return null;
    return link;
}
