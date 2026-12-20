import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';

export const AUDIT_ACTIONS = [
    'delete-user',
    'grant-pro',
    'revoke-pro',
    'extend-pro',
    'edit-paper',
    'settings',
    'approve-scan',
    'resolve-report',
    'create-gift',
    'void-gift',
    'add-admin',
    'remove-admin',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const SUMMARY_KEYS = 12;
const SUMMARY_TEXT = 180;

export function clipText(value: unknown, max = SUMMARY_TEXT): string {
    return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Keep before/after small enough to store and scan. Drops nested objects and long text. */
export function auditSummary(value: unknown): Record<string, string | number | boolean | null> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const out: Record<string, string | number | boolean | null> = {};
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
        if (Object.keys(out).length >= SUMMARY_KEYS) break;
        const safeKey = clipText(key, 40);
        if (!safeKey) continue;
        if (raw == null) out[safeKey] = null;
        else if (typeof raw === 'boolean' || typeof raw === 'number') out[safeKey] = raw;
        else if (typeof raw === 'string') out[safeKey] = clipText(raw);
        else if (typeof raw === 'object' && raw && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
            const date = (raw as { toDate: () => Date }).toDate();
            out[safeKey] = date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
        }
    }
    return Object.keys(out).length ? out : null;
}

export function requestClientMeta(req: { headers?: Record<string, unknown>; socket?: { remoteAddress?: string } }) {
    const forwarded = String(req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'] || '');
    const ip = clipText(forwarded.split(',')[0] || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '', 64);
    const userAgent = clipText(req.headers?.['user-agent'] || req.headers?.['User-Agent'] || '', 240);
    return { ip, userAgent };
}

export async function writeAdminAudit(entry: {
    uid: string;
    email: string;
    schoolId?: string;
    action: AuditAction | string;
    target?: string;
    before?: unknown;
    after?: unknown;
    summary?: string;
    actorName?: string;
    targetName?: string;
    targetEmail?: string;
    req?: { headers?: Record<string, unknown>; socket?: { remoteAddress?: string } };
}) {
    const meta = entry.req ? requestClientMeta(entry.req) : { ip: '', userAgent: '' };
    await adminDb().collection('adminAuditLog').add({
        uid: clipText(entry.uid, 128),
        email: clipText(entry.email, 120),
        actorName: clipText(entry.actorName || '', 80),
        action: clipText(entry.action, 40),
        ...(entry.schoolId ? {schoolId:entry.schoolId}:{}),
        target: clipText(entry.target || '', 200),
        targetName: clipText(entry.targetName || '', 80),
        targetEmail: clipText(entry.targetEmail || '', 120),
        summary: clipText(entry.summary || '', 240),
        before: auditSummary(entry.before),
        after: auditSummary(entry.after),
        ip: meta.ip,
        userAgent: meta.userAgent,
        createdAt: FieldValue.serverTimestamp(),
    });
}
