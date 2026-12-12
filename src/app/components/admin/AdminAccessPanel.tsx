import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { changeAllowlist, fetchAllowlist } from '@/lib/adminApi';
import { Pressable } from '@/app/components/ui/pressable';

type Entry = {
  id: string;
  email?: string;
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
  const [role, setRole] = useState<'owner' | 'admin' | ''>('');
  const [admins, setAdmins] = useState<Array<{ email: string; role: string }>>([]);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [changes, setChanges] = useState<Entry[]>([]);

  useEffect(() => {
    void fetchAllowlist()
      .then((payload) => {
        setRole(payload.role === 'owner' ? 'owner' : 'admin');
        setAdmins(Array.isArray(payload.admins) ? payload.admins as Array<{ email: string; role: string }> : []);
      })
      .catch(() => setMessage('Could not load administrators.'));
  }, []);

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

  const refresh = async () => {
    const payload = await fetchAllowlist();
    setAdmins(Array.isArray(payload.admins) ? payload.admins as Array<{ email: string; role: string }> : []);
  };

  const change = async (op: 'add' | 'remove', target: string) => {
    setMessage('');
    try {
      await changeAllowlist(op, target);
      setEmail('');
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update administrators.');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <section className="rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Administrators</h2>
        <ul className="mt-4 space-y-2">
          {admins.map((admin) => (
            <li key={admin.email} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm">
              <span className="truncate text-foreground">{admin.email}</span>
              {role === 'owner' && admin.role !== 'owner' ? (
                <Pressable onClick={() => void change('remove', admin.email)} className="text-xs font-bold text-destructive">Remove</Pressable>
              ) : (
                <span className="text-[10px] font-black uppercase tracking-wider text-secondary">{admin.role}</span>
              )}
            </li>
          ))}
        </ul>
        {role === 'owner' && (
          <form
            className="mt-4 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void change('add', email);
            }}
          >
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email address"
              className="h-11 flex-1 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none"
            />
            <Pressable type="submit" className="h-11 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground">Add</Pressable>
          </form>
        )}
        {message && <p className="mt-3 text-sm text-secondary">{message}</p>}
      </section>

      <section className="rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Who changed settings</h2>
        <div className="mt-4 space-y-3">
          {changes.length === 0 && <p className="text-sm text-secondary">No settings changes yet.</p>}
          {changes.slice(0, 8).map((changeItem) => (
            <div key={changeItem.id} className="border-b border-border pb-3 last:border-b-0">
              <p className="text-sm font-semibold text-foreground">{changeItem.email || 'Admin'}</p>
              <p className="text-xs text-secondary">{changeItem.target || 'Settings'} · {when(changeItem.createdAt)}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
