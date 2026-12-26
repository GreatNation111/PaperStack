import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { paymentStartDate, proSinceLine, coerceDate } from '@/lib/proSince';

// Keep only the last account's result. A new membership start invalidates it.
let last: { key: string; line: string | null } | undefined;

export function useProSince(userId: string | undefined, isPremium: boolean, startedAt: unknown): string | null {

    const startedKey = startedAt instanceof Date
        ? startedAt.toISOString()
        : typeof startedAt === 'string' || typeof startedAt === 'number'
            ? String(startedAt)
            : startedAt && typeof startedAt === 'object' && 'seconds' in startedAt
                ? String((startedAt as { seconds: number }).seconds)
                : '';

    const key = JSON.stringify([userId, startedKey]);
    const [result, setResult] = useState(() => last);
    useEffect(() => {
        if (!userId || !isPremium) {
            last = undefined;
            setResult(undefined);
            return;
        }
        if (last?.key === key) {
            setResult(last);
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
                return;
            }
            if (!cancelled) {
                last = { key, line: proSinceLine([profileDate, paymentDate]) };
                setResult(last);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId, isPremium, startedAt, key]);

    if (!userId || !isPremium) return null;
    return result?.key === key ? result.line : proSinceLine([coerceDate(startedAt)]);
}
