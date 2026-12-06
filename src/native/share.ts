import { isNativeApp } from './platform';

export interface SharePayload {
    title?: string;
    text?: string;
    url?: string;
}

export async function shareContent(payload: SharePayload): Promise<boolean> {
    const title = payload.title || 'PaperStack';
    const text = payload.text || '';
    const url = payload.url || '';
    if (isNativeApp()) {
        try {
            const { Share } = await import('@capacitor/share');
            await Share.share({
                title,
                text,
                url: url || undefined,
                dialogTitle: title,
            });
            return true;
        } catch (error) {
            const message = String((error as { message?: string })?.message || '').toLowerCase();
            if (message.includes('cancel') || message.includes('abort')) return true;
            return false;
        }
    }
    if (typeof navigator.share !== 'function') return false;
    try {
        await navigator.share({ title, text, url: url || undefined });
        return true;
    } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return true;
        return false;
    }
}

/**
 * Android WebView often has no `navigator.share`. Installing this before React
 * renders lets the existing share buttons use the native share sheet.
 */
export function installNativeShare(): void {
    if (!isNativeApp() || typeof navigator === 'undefined') return;
    const share = (data?: ShareData) => shareContent({
        title: data?.title,
        text: data?.text,
        url: data?.url,
    });
    try {
        Object.defineProperty(navigator, 'share', {
            configurable: true,
            writable: true,
            value: share,
        });
    } catch {
        // Some webviews freeze navigator.share. Callers that import shareContent still work.
    }
}
