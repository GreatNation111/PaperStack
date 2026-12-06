/** Auth header plus an App Check token when the web client has initialized App Check. */
export async function apiHeaders(token?: string, json = false): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (typeof window === 'undefined') return headers;
    try {
        const { getAppCheck, getToken } = await import('firebase/app-check');
        const result = await getToken(getAppCheck(), false);
        if (result.token) headers['X-Firebase-AppCheck'] = result.token;
    } catch {
        // No site key, or App Check is not initialized. The server ignores the header until enforcement is on.
    }
    return headers;
}
