import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb, assertAdminRequest, type AdminCaller } from './firebaseAdmin.js';
import { canChangeAdmin, isOwnerEmail, normalizeAdminEmail, OWNER_ADMIN_EMAIL } from './adminAllowlist.js';
import { writeAdminAudit } from './adminAudit.js';

function httpError(status: number, message: string) {
    const error = new Error(message) as Error & { status: number };
    error.status = status;
    return error;
}

export async function listAllowlist(actor: AdminCaller) {
    const snap = await adminDb().collection('adminAllowlist').get();
    const emails = new Map<string, { email: string; role: 'owner' | 'admin' }>();
    emails.set(OWNER_ADMIN_EMAIL, { email: OWNER_ADMIN_EMAIL, role: 'owner' });
    snap.docs.forEach((item) => {
        const email = normalizeAdminEmail(item.data()?.email || item.id);
        if (!email) return;
        emails.set(email, { email, role: isOwnerEmail(email) ? 'owner' : 'admin' });
    });
    return {
        role: actor.adminRole,
        admins: [...emails.values()].sort((left, right) => left.email.localeCompare(right.email)),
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
        createdAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    let uid = '';
    try {
        const account = await adminAuth().getUserByEmail(email);
        uid = account.uid;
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
        action: 'add-admin',
        target: email,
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
    try {
        const account = await adminAuth().getUserByEmail(email);
        uid = account.uid;
        await database.collection('admins').doc(account.uid).delete().catch(() => undefined);
    } catch (error: any) {
        if (error?.code !== 'auth/user-not-found') throw error;
    }
    const leftover = await database.collection('admins').where('email', '==', email).get();
    await Promise.all(leftover.docs.map((item) => item.ref.delete()));

    await writeAdminAudit({
        uid: actor.uid,
        email: actor.email,
        action: 'remove-admin',
        target: email,
        before: { email, uid },
        req,
    });
    return { email };
}
