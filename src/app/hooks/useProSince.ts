import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { paymentStartDate, proSinceLine, coerceDate } from '@/lib/proSince';

export function useProSince(userId: string | undefined, isPremium: boolean, startedAt: unknown): string | null {
    const [line, setLine] = useState<string | null>(null);
    const startedKey = startedAt instanceof Date
        ? startedAt.toISOString()
        : typeof startedAt === 'string' || typeof startedAt === 'number'
            ? String(startedAt)
            : startedAt && typeof startedAt === 'object' && 'seconds' in startedAt
                ? String((startedAt as { seconds: number }).seconds)
                : '';

    useEffect(() => {
        if (!userId || !isPremium) {
            setLine(null);
            return;
        }
        let cancelled = false;
        const profileDate = coerceDate(startedAt);
        void (async () => {
            let paymentDate: Date | null = null;
            try {
                const snap = await getDocs(query(collection(db, 'payments'), where('userId', '==', userId)));
                paymentDate = snap.docs.reduce<Date | null>((earliest, item) => {
                    const next = paymentStartDate(item.data());
                    if (!next) return earliest;
                    if (!earliest || next.getTime() < earliest.getTime()) return next;
                    return earliest;
                }, null);
            } catch {
                paymentDate = null;
            }
            if (!cancelled) setLine(proSinceLine([profileDate, paymentDate]));
        })();
        return () => {
            cancelled = true;
        };
    }, [userId, isPremium, startedAt, startedKey]);

    return line;
}
