import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { paymentStartDate, proSinceLine, coerceDate } from '@/lib/proSince';
import { createSessionDisplayCache, isAccessDenied } from '@/lib/sessionDisplayCache';

const history = createSessionDisplayCache<User, Date | null>(5 * 60_000, 1);
const namespace = 'pro-history';
const key = 'first-payment';

export function useProSince(user: User | null, isPremium: boolean, startedAt: unknown): string | null {
    const [, redraw] = useState(0);
    // Cache the factual payment date, not a formatted string or a premium grant.
    // The live profile remains authoritative, including expiry and revocation.
    const payment = user && isPremium ? history.read(user, namespace, key)?.value : null;
    const line = user && isPremium ? proSinceLine([coerceDate(startedAt), payment]) : null;
    useEffect(() => {
        if (!user || !isPremium) return;
        let active = true;
        const refresh = async () => {
            if (auth.currentUser !== user || history.fresh(user, namespace, key)) return;
            await history.request(user, namespace, [key], async () => {
                try {
                    const snap = await getDocs(query(collection(db, 'payments'), where('userId', '==', user.uid)));
                    if (auth.currentUser !== user) return;
                    const first = snap.docs.reduce<Date | null>((earliest, item) => {
                        const next = paymentStartDate(item.data());
                        return next && (!earliest || next < earliest) ? next : earliest;
                    }, null);
                    if (!snap.metadata.fromCache) history.put(user, namespace, key, first);
                    // On an offline remount retain this session's known date,
                    // not an unverified query from the shared Firestore cache.
                } catch (error) {
                    if (auth.currentUser === user && isAccessDenied(error)) history.delete(user, namespace, key);
                }
            });
            if (active && auth.currentUser === user) redraw(n => n + 1);
        };
        void refresh();
        const timer = window.setInterval(refresh, 5 * 60_000);
        window.addEventListener('online', refresh);
        return () => {
            active = false;
            window.clearInterval(timer);
            window.removeEventListener('online', refresh);
        };
    }, [user, isPremium]);
    return line;
}
