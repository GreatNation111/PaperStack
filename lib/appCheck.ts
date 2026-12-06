import { getAppCheck } from 'firebase-admin/app-check';
import { getAdminApp } from './firebaseAdmin.js';

/**
 * App Check stays off until APP_CHECK_ENFORCE=1.
 * Turn it on only after the web client has a reCAPTCHA Enterprise site key
 * and the native apps send a Play Integrity / App Attest token.
 * See the comments in .env.example.
 */
export function appCheckEnforced(): boolean {
    return process.env.APP_CHECK_ENFORCE === '1';
}

export async function assertAppCheck(req: { headers?: Record<string, unknown> }): Promise<void> {
    if (!appCheckEnforced()) return;
    const headers = req.headers || {};
    const token = String(headers['x-firebase-appcheck'] || headers['X-Firebase-AppCheck'] || '').trim();
    if (!token) {
        throw Object.assign(new Error('App Check is required.'), { statusCode: 401, status: 401 });
    }
    await getAppCheck(getAdminApp()).verifyToken(token);
}
