import { inviteShareText, socialProofItems, visibleSocialProof } from './growth';

export interface InviteLink {
    code: string;
    url: string;
    joined: number;
}

export async function fetchInvite(token: string): Promise<InviteLink | null> {
    const response = await fetch('/api/growth', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'invite' }),
    });
    if (!response.ok) return null;
    const payload = await response.json() as Partial<InviteLink>;
    if (typeof payload.url !== 'string' || typeof payload.code !== 'string') return null;
    return {
        code: payload.code,
        url: payload.url,
        joined: Number.isInteger(payload.joined) ? payload.joined as number : 0,
    };
}

export async function claimReferral(token: string): Promise<void> {
    await fetch('/api/growth', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'claim' }),
    });
}

export async function loadSocialProof(): Promise<{ value: number; label: string }[]> {
    const response = await fetch('/api/growth?action=social');
    if (!response.ok) return [];
    const payload = await response.json() as { students?: unknown; papers?: unknown; questionsAnswered?: unknown };
    const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : 0);
    return socialProofItems(visibleSocialProof({
        students: count(payload.students),
        papers: count(payload.papers),
        questionsAnswered: count(payload.questionsAnswered),
    }));
}

export function openWhatsApp(text: string): void {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

export async function nativeShare(title: string, text: string, url: string): Promise<boolean> {
    if (typeof navigator.share !== 'function') return false;
    try {
        await navigator.share({ title, text, url });
        return true;
    } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return true;
        return false;
    }
}

export function inviteMessage(url: string): string {
    return inviteShareText(url);
}
