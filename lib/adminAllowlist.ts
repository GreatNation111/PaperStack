/** First administrator. This is an identity, not a password. */
export const OWNER_ADMIN_EMAIL = 'babalolagreatnation@gmail.com';

export type AdminRole = 'owner' | 'admin';

export function normalizeAdminEmail(value: unknown): string {
    if (typeof value !== 'string') return '';
    const email = value.trim().toLowerCase();
    if (email.length < 6 || email.length > 120) return '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '';
    return email;
}

export function isOwnerEmail(value: unknown): boolean {
    const email = normalizeAdminEmail(value);
    return email !== '' && email === OWNER_ADMIN_EMAIL;
}

/**
 * Verified Google accounts get in when the email is the owner, the email is on
 * the server allowlist, or `admins/{uid}` already exists. Anything else is out.
 */
export function decideAdminAccess(input: {
    emailVerified: boolean;
    email: unknown;
    allowlisted: boolean;
    adminDoc: boolean;
    deleted?: boolean;
}): AdminRole | null {
    if (input.deleted || input.emailVerified !== true) return null;
    const email = normalizeAdminEmail(input.email);
    if (!email) return null;
    if (isOwnerEmail(email)) return 'owner';
    if (input.allowlisted || input.adminDoc) return 'admin';
    return null;
}

export function displayName(name: unknown, email: unknown): string {
    const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
    if (clean) return clean.slice(0, 80);
    const normalized = normalizeAdminEmail(email);
    return normalized ? normalized.split('@')[0] : 'Someone';
}

/** Activity lines for allowlist changes. The actor's name and the target email are both in the sentence. */
export function adminAccessSentence(input: {
    action: 'add' | 'remove';
    actorName: unknown;
    actorEmail: unknown;
    targetEmail: unknown;
}): string {
    const actor = displayName(input.actorName, input.actorEmail);
    const email = normalizeAdminEmail(input.targetEmail) || 'that address';
    if (input.action === 'add') return `${actor} added ${email} as admin`;
    return `${actor} removed ${email} from admins`;
}

/** Only the owner may change the allowlist, and the owner email cannot be removed. */
export function canChangeAdmin(actor: AdminRole | null, targetEmail: unknown, removing: boolean): boolean {
    if (actor !== 'owner') return false;
    const email = normalizeAdminEmail(targetEmail);
    if (!email) return false;
    if (isOwnerEmail(email)) return false;
    if (!removing && email === OWNER_ADMIN_EMAIL) return false;
    return true;
}
