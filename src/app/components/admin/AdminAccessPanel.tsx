import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';

type Entry = {
  id: string;
  email?: string;
  summary?: string;
  action?: string;
  target?: string;
  createdAt?: { toDate?: () => Date } | null;
};

function when(value: Entry['createdAt']) {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function AdminAccessPanel() {
  const [changes, setChanges] = useState<Entry[]>([]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, 'adminAuditLog'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        setChanges(snap.docs
          .map((item) => ({ id: item.id, ...item.data() } as Entry))
          .filter((item) => item.action === 'settings'));
      },
      () => undefined,
    );
    return unsubscribe;
  }, []);

  return (
    <section className="rounded-[2rem] border border-border bg-card p-6 md:p-8">
      <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Who changed settings</h2>
      <div className="mt-4 space-y-3">
        {changes.length === 0 && <p className="text-sm text-secondary">No settings changes yet.</p>}
        {changes.slice(0, 8).map((changeItem) => (
          <div key={changeItem.id} className="border-b border-border pb-3 last:border-b-0">
            <p className="text-sm font-semibold text-foreground">{changeItem.summary || changeItem.email || 'Admin'}</p>
            <p className="text-xs text-secondary">{changeItem.target || 'Settings'} · {when(changeItem.createdAt)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
