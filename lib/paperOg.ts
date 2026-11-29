import { adminDb } from './firebaseAdmin.js';
import { getPublicAppUrl, SITE_SOCIAL_IMAGE } from '../src/lib/siteConfig.js';
import { paperIdOk, paperShareDocument } from '../src/lib/paperShare.js';

function text(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

export async function handlePaperShare(req: { query?: Record<string, unknown> }, res: any) {
    const raw = req.query?.paper;
    const paperId = Array.isArray(raw) ? raw[0] : raw;
    const origin = getPublicAppUrl();
    if (!paperIdOk(paperId)) {
        res.status(404);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.end(paperShareDocument({
            found: false,
            pageUrl: `${origin}/share/missing`,
            openUrl: origin,
        }));
        return;
    }

    const snap = await adminDb().doc(`papers/${paperId}`).get();
    const data = snap.data() || {};
    const pageUrl = `${origin}/share/${paperId}`;
    const openUrl = `${origin}/view-paper/${paperId}`;
    const thumb = text(data.thumbnailUrl);
    res.status(snap.exists ? 200 : 404);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(paperShareDocument({
        found: snap.exists,
        code: text(data.code),
        title: text(data.title),
        year: text(data.year),
        semester: text(data.semester),
        image: thumb || SITE_SOCIAL_IMAGE,
        pageUrl,
        openUrl,
    }));
}
