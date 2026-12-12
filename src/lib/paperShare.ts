export const SCAN_REASONS = [
    { id: 'blurry', label: 'Blurry' },
    { id: 'missing_page', label: 'Missing page' },
    { id: 'wrong_course', label: 'Wrong course' },
    { id: 'copyright', label: 'Copyright / removal request' },
    { id: 'other', label: 'Other' },
] as const;

export type ScanReason = (typeof SCAN_REASONS)[number]['id'];

const REASON_IDS = new Set<string>(SCAN_REASONS.map((reason) => reason.id));

export function isScanReason(value: unknown): value is ScanReason {
    return typeof value === 'string' && REASON_IDS.has(value);
}

export function paperIdOk(value: unknown): value is string {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/[\u0000-\u001F\u007F]/g, '');
}

export function paperShareText(code: string, year: string, url: string): string {
    const label = [code.trim(), year.trim()].filter(Boolean).join(' ') || 'A past question';
    return `${label} on PaperStack. ${url}`;
}

export interface PaperShareInput {
    found: boolean;
    code?: string;
    title?: string;
    year?: string;
    semester?: string;
    image?: string;
    pageUrl: string;
    openUrl: string;
}

export function paperShareDocument(input: PaperShareInput): string {
    const code = (input.code || '').trim();
    const year = (input.year || '').trim();
    const title = (input.title || '').trim();
    const heading = input.found
        ? [code, year].filter(Boolean).join(' · ') || 'Past question'
        : 'This paper is not on PaperStack';
    const description = input.found
        ? `Past question${code ? ` for ${code}` : ''}${title ? `. ${title}` : ''}.`
        : 'That link does not open a paper.';
    const image = input.image && /^https:\/\//.test(input.image) ? input.image : '';
    const safe = (value: string) => escapeHtml(value);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(heading)}</title>
<meta name="description" content="${safe(description)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${safe(heading)}">
<meta property="og:description" content="${safe(description)}">
<meta property="og:url" content="${safe(input.pageUrl)}">
${image ? `<meta property="og:image" content="${safe(image)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${safe(input.pageUrl)}">
</head>
<body style="margin:0;font-family:Inter,system-ui,sans-serif;background:#f6f7fb;color:#0A2540">
<main style="max-width:28rem;margin:0 auto;padding:2rem 1.25rem">
<p style="letter-spacing:.14em;text-transform:uppercase;font-size:.72rem;font-weight:700;color:#4F46E5">PaperStack</p>
<h1 style="font-size:1.8rem;line-height:1.15;margin:.4rem 0">${safe(heading)}</h1>
<p style="color:#445">${safe(description)}</p>
${input.found ? `<a href="${safe(input.openUrl)}" style="display:inline-block;margin-top:1.25rem;background:#4F46E5;color:#fff;text-decoration:none;font-weight:700;border-radius:1rem;padding:.9rem 1.2rem">Open this paper</a>` : ''}
</main>
</body>
</html>`;
}
