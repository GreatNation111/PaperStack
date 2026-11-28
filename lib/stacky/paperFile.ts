/**
 * Pure helpers for turning a paper file into Gemini inline data.
 * Download lives in store.ts so this file stays free of Firebase.
 */

export const PAPER_FILE_BYTE_LIMIT = 8 * 1024 * 1024;

const INLINE_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export interface StackyPaperFile {
  mimeType: string;
  data: string;
  bytes: number;
}

export function storagePathFromUrl(url?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('papers/')) return raw.split('?')[0];
  try {
    const parsed = new URL(raw);
    const match = parsed.pathname.match(/\/o\/(.+)$/);
    return match ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function paperSourceUrl(data: Record<string, unknown> | null | undefined): string {
  if (!data) return '';
  for (const key of ['pdfUrl', 'url', 'fileUrl', 'imageUrl']) {
    const value = String(data[key] || '').trim();
    if (value.startsWith('http') || value.startsWith('papers/')) return value;
  }
  return '';
}

export function paperRichText(data: Record<string, unknown> | null | undefined): string {
  return String(data?.richTextContent || '').replace(/\s+/g, ' ').trim().slice(0, 12000);
}

export function sniffPaperMime(bytes: Uint8Array, contentType: string, url: string): string {
  const header = contentType.split(';')[0].trim().toLowerCase();
  const normalized = header === 'image/jpg' ? 'image/jpeg' : header;
  if (INLINE_TYPES.has(normalized)) return normalized;

  const path = url.split('?')[0].toLowerCase();
  if (path.endsWith('.pdf')) return 'application/pdf';
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.gif')) return 'image/gif';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';

  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'application/pdf';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  return '';
}

export function paperFileFromBytes(bytes: Uint8Array, contentType: string, url: string): StackyPaperFile | null {
  if (!bytes.length || bytes.length > PAPER_FILE_BYTE_LIMIT) return null;
  const mimeType = sniffPaperMime(bytes, contentType, url);
  if (!mimeType) return null;
  return {
    mimeType,
    data: Buffer.from(bytes).toString('base64'),
    bytes: bytes.length,
  };
}
