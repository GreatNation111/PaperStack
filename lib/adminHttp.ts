import { publicErrorMessage } from './http.js';
import { assertAdminRequest } from './firebaseAdmin.js';
import { addAllowlistedAdmin, listAllowlist, removeAllowlistedAdmin } from './adminAccess.js';
import { performAdminAction } from './adminActions.js';
import { getActivityStats } from './activityStats.js';

export function adminRoute(req: { query?: { action?: unknown }; url?: string }): string {
    const action = String(req.query?.action || '').toLowerCase();
    const url = String(req.url || '');
    if (action === 'wrapped') return 'wrapped';
    if (action === 'metrics' || url.includes('admin-user-metrics')) return 'metrics';
    if (action === 'session' || url.includes('admin-session')) return 'session';
    if (action === 'allowlist' || url.includes('admin-allowlist')) return 'allowlist';
    if (action === 'activity' || url.includes('admin-activity')) return 'activity';
    if (action === 'act' || url.includes('admin-act')) return 'act';
    return 'directory';
}

export function sendAdminError(res: { status: (code: number) => { json: (body: unknown) => unknown } }, error: unknown, fallback: string) {
    const status = Number((error as { status?: number })?.status) || 500;
    const code = status >= 400 && status < 600 ? status : 500;
    return res.status(code).json({ error: publicErrorMessage(error, fallback, code) });
}

export async function handleAdminSession(req: any, res: any) {
    if (req.method !== 'POST' && req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed.' });
    }
    const actor = await assertAdminRequest(req);
    return res.status(200).json({ admin: true, email: actor.email, role: actor.adminRole });
}

export async function handleAllowlist(req: any, res: any) {
    const actor = await assertAdminRequest(req);
    if (req.method === 'GET') {
        return res.status(200).json(await listAllowlist(actor));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
    const op = String(req.body?.op || '');
    if (op === 'add') {
        const result = await addAllowlistedAdmin(actor, req.body?.email, req);
        return res.status(200).json(result);
    }
    if (op === 'remove' || op === 'revoke') {
        const result = await removeAllowlistedAdmin(actor, req.body?.email, req);
        return res.status(200).json(result);
    }
    return res.status(400).json({ error: 'Choose add or remove.' });
}

export async function handleActivity(req: any, res: any) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
    await assertAdminRequest(req);
    const stats = await getActivityStats(req.query?.fresh === '1');
    return res.status(200).json(stats);
}

export async function handleAdminAct(req: any, res: any) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
    const actor = await assertAdminRequest(req);
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = await performAdminAction(actor, body, req);
    return res.status(200).json(result);
}
