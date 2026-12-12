import { createHash, timingSafeEqual } from 'crypto';

/**
 * Browser and Capacitor origins that may call the API.
 * Native shells use https://localhost (Capacitor https scheme on Android and iOS).
 * capacitor://localhost stays allowed for an older iOS scheme.
 * Preview deploys are allowed only outside production.
 */
const STATIC_ORIGINS = new Set([
    'https://paperstack.ng',
    'https://www.paperstack.ng',
    'https://admin.paperstack.ng',
    'https://localhost',
    'capacitor://localhost',
    'http://localhost',
]);

export function isAllowedApiOrigin(origin: string): boolean {
    if (!origin) return false;
    if (STATIC_ORIGINS.has(origin)) return true;
    if (/^https:\/\/localhost(?::\d+)?$/.test(origin)) return true;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return true;
    if (origin === 'capacitor://localhost') return true;
    if (process.env.VERCEL_ENV !== 'production' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)) {
        return true;
    }
    return false;
}

/** Sets CORS for an allowed Origin. Returns true when the request was an OPTIONS preflight. */
export function applyCors(req: { method?: string; headers?: Record<string, unknown> }, res: any): boolean {
    const origin = String(req.headers?.origin || req.headers?.Origin || '');
    if (origin && isAllowedApiOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Firebase-AppCheck');
        res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
        res.status(204).end();
        return true;
    }
    return false;
}

/** Compare a bearer token to a secret without leaking the secret's length. */
export function bearerSecretOk(authorization: string, secret: string | undefined): boolean {
    const configured = typeof secret === 'string' ? secret : '';
    if (!configured) return false;
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : authorization;
    const expected = createHash('sha256').update(configured).digest();
    const received = createHash('sha256').update(token).digest();
    return timingSafeEqual(expected, received);
}

/** Client-facing error text. Drops secrets, stack traces, and long internal messages. */
export function publicErrorMessage(error: unknown, fallback: string, status: number): string {
    if (status >= 500 || status < 400) return fallback;
    const message = String((error as { message?: string })?.message || '').trim();
    if (!message || message.length > 180) return fallback;
    if (/secret|private key|credential|stack|firebase admin|api[_ ]?key|sk_live|sk_test|BEGIN /i.test(message)) {
        return fallback;
    }
    return message;
}
