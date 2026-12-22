import { apiHeaders } from './apiHeaders';
import { inviteShareText, socialProofItems, visibleSocialProof } from './growth';
import { isNativeApp } from '@/native/platform';
import { shareContent } from '@/native/share';

export interface InviteLink {
    code: string;
    url: string;
    joined: number;
}

export async function fetchInvite(token: string): Promise<InviteLink | null> {
    const response = await fetch('/api/growth', {
        method: 'POST',
        headers: await apiHeaders(token, true),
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

export async function attachInvite(token:string,code:string){
    const response=await fetch('/api/growth',{method:'POST',headers:await apiHeaders(token,true),body:JSON.stringify({action:'attach-invite',code})})
    if(!response.ok)throw Error('Unable to check the invite')
    return (await response.json()).linked===true
}
export async function claimReferral(token: string) {
    const response=await fetch('/api/growth', {
        method: 'POST',
        headers: await apiHeaders(token, true),
        body: JSON.stringify({ action: 'claim' }),
    });
    if(!response.ok)throw Error('Unable to check the reward')
    const result=await response.json()
    return result.granted===true||result.reason==='already'||result.reason==='self'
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
    if (isNativeApp()) {
        void shareContent({ title: 'PaperStack', text });
        return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

export async function nativeShare(title: string, text: string, url: string): Promise<boolean> {
    return shareContent({ title, text, url });
}

export function inviteMessage(url: string): string {
    return inviteShareText(url);
}
