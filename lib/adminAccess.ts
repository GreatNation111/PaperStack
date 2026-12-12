import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb, type AdminCaller } from './firebaseAdmin.js';
import { adminAccessSentence, canChangeAdmin, displayName, isOwnerEmail, normalizeAdminEmail, OWNER_ADMIN_EMAIL } from './adminAllowlist.js';
import { writeAdminAudit } from './adminAudit.js';

function httpError(status: number, message: string) {
    const error = new Error(message) as Error & { status: number };
    error.status = status;
    return error;
}

function asIso(value: unknown): string | null {
    if (!value || typeof value !== 'object' || !('toDate' in value)) return null;
    const date = (value as { toDate: () => Date }).toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

function text(value: unknown): string {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

type ListedAdmin = {
    email: string;
    name: string;
    role: 'owner' | 'admin';
    signedIn: boolean;
    addedByName: string;
    addedByEmail: string;
    addedAt: string | null;
};

export async function listAllowlist(actor: AdminCaller) {
    const database = adminDb();
    const [allowSnap, adminSnap] = await Promise.all([
        database.collection('adminAllowlist').get(),
        database.collection('admins').get(),
    ]);
    const people = new Map<string, ListedAdmin>();
    const ensure = (email: string): ListedAdmin => {
        const existing = people.get(email);
        if (existing) return existing;
        const row: ListedAdmin = {
            email,
            name: '',
            role: isOwnerEmail(email) ? 'owner' : 'admin',
            signedIn: false,
            addedByName: '',
            addedByEmail: '',
            addedAt: null,
        };
        people.set(email, row);
        return row;
    };
    ensure(OWNER_ADMIN_EMAIL);
    allowSnap.docs.forEach((item) => {
        const data = item.data() || {};
        const email = normalizeAdminEmail(data.email || item.id);
        if (!email) return;
        const row = ensure(email);
        row.addedByName = text(data.addedByName);
        row.addedByEmail = normalizeAdminEmail(data.addedByEmail);
        row.addedAt = asIso(data.createdAt) || row.addedAt;
    });
    adminSnap.docs.forEach((item) => {
        const data = item.data() || {};
        const email = normalizeAdminEmail(data.email);
        if (!email) return;
        const row = ensure(email);
        row.signedIn = true;
        row.name = text(data.name);
        if (!row.addedAt) row.addedAt = asIso(data.createdAt);
        if (data.role === 'owner' || isOwnerEmail(email)) row.role = 'owner';
    });
    const listed = [...people.values()].sort((left, right) => {
        if (left.role !== right.role) return left.role === 'owner' ? -1 : 1;
        return left.email.localeCompare(right.email);
    });
    return {
        role: actor.adminRole,
        admins: listed.map((person) => ({ email: person.email, role: person.role })),
        people: listed,
    };
}

export async function addAllowlistedAdmin(actor: AdminCaller, rawEmail: unknown, req: { headers?: Record<string, unknown> }) {
    if (!canChangeAdmin(actor.adminRole, rawEmail, false)) {
        throw httpError(403, 'Only the owner can add an administrator.');
    }
    const email = normalizeAdminEmail(rawEmail);
    if (!email) throw httpError(400, 'Enter a valid email address.');
    const database = adminDb();
    await database.collection('adminAllowlist').doc(email).set({
        email,
        role: 'admin',
        addedBy: actor.uid,
        addedByName: actor.name,
        addedByEmail: actor.email,
        createdAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    let uid = '';
    let targetName = displayName('', email);
    try {
        const account = await adminAuth().getUserByEmail(email);
        uid = account.uid;
        targetName = displayName(account.displayName, email);
        if (account.emailVerified) {
            await database.collection('admins').doc(account.uid).set({
                email,
                role: 'admin',
                updatedAt: FieldValue.serverTimestamp(),
                createdAt: FieldValue.serverTimestamp(),
            }, { merge: true });
        }
    } catch (error: any) {
        if (error?.code !== 'auth/user-not-found') throw error;
    }

    await writeAdminAudit({
        uid: actor.uid,
        email: actor.email,
        actorName: actor.name,
        action: 'add-admin',
        target: uid || email,
        targetName,
        targetEmail: email,
        summary: adminAccessSentence({
            action: 'add',
            actorName: actor.name,
            actorEmail: actor.email,
            targetEmail: email,
        }),
        after: { email, uid: uid || 'pending' },
        req,
    });
    return { email, uid };
}

export async function removeAllowlistedAdmin(actor: AdminCaller, rawEmail: unknown, req: { headers?: Record<string, unknown> }) {
    if (!canChangeAdmin(actor.adminRole, rawEmail, true)) {
        throw httpError(403, 'Only the owner can remove an administrator.');
    }
    const email = normalizeAdminEmail(rawEmail);
    if (!email) throw httpError(400, 'Enter a valid email address.');
    const database = adminDb();
    await database.collection('adminAllowlist').doc(email).delete().catch(() => undefined);

    let uid = '';
    let targetName = displayName('', email);
    try {
        const account = await adminAuth().getUserByEmail(email);
        uid = account.uid;
        targetName = displayName(account.displayName, email);
        await database.collection('admins').doc(account.uid).delete().catch(() => undefined);
    } catch (error: any) {
        if (error?.code !== 'auth/user-not-found') throw error;
    }
    const leftover = await database.collection('admins').where('email', '==', email).get();
    await Promise.all(leftover.docs.map((item) => item.ref.delete()));

    await writeAdminAudit({
        uid: actor.uid,
        email: actor.email,
        actorName: actor.name,
        action: 'remove-admin',
        target: uid || email,
        targetName,
        targetEmail: email,
        summary: adminAccessSentence({
            action: 'remove',
            actorName: actor.name,
            actorEmail: actor.email,
            targetEmail: email,
        }),
        before: { email, uid },
        req,
    });
    return { email };
}
