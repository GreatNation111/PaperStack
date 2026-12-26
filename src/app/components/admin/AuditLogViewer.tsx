import {usePlatformFilter,PlatformFilter} from './PlatformFilter';
import { useEffect, useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';

type AuditEntry = {
  schoolId?:string;
  id: string;
  action?: string;
  email?: string;
  uid?: string;
  target?: string;
  summary?: string;
  actorName?: string;
  targetName?: string;
  targetEmail?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt?: { toDate?: () => Date } | null;
};

const ACTION_LABELS: Record<string, string> = {
  'delete-user': 'Deleted a user',
  'grant-pro': 'Granted Pro',
  'revoke-pro': 'Revoked Pro',
  'extend-pro': 'Extended Pro',
  'edit-paper': 'Edited a paper',
  settings: 'Changed settings',
  'approve-scan': 'Updated a scan report',
  'resolve-report': 'Updated a Stacky report',
  'create-gift': 'Created a gift code',
  'void-gift': 'Voided a gift code',
  'add-admin': 'Added an admin',
  'remove-admin': 'Removed an admin',
};

function formatWhen(value: AuditEntry['createdAt']) {
  const date = value?.toDate ? value.toDate() : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Just now';
}

function summary(value: AuditEntry['before']) {
  if (!value) return '';
  return Object.entries(value)
    .filter(([, item]) => ['string', 'number', 'boolean'].includes(typeof item) && String(item) !== '')
    .map(([key, item]) => `${key}: ${item}`)
    .join(' · ');
}

const SAMPLE: AuditEntry[] = [
  {
    id: 'a0',
    action: 'add-admin',
    email: 'babalolagreatnation@gmail.com',
    actorName: 'Babalola Great Nation',
    targetEmail: 'tunde@school.edu',
    summary: 'Babalola Great Nation added tunde@school.edu as admin',
    createdAt: { toDate: () => new Date('2026-12-12T11:00:00Z') },
  },
  {
    id: 'a0b',
    action: 'remove-admin',
    email: 'babalolagreatnation@gmail.com',
    actorName: 'Babalola Great Nation',
    targetEmail: 'ada@school.edu',
    summary: 'Babalola Great Nation removed ada@school.edu from admins',
    createdAt: { toDate: () => new Date('2026-12-12T10:20:00Z') },
  },
  {
    id: 'a1',
    action: 'grant-pro',
    email: 'babalolagreatnation@gmail.com',
    target: 'student-ada',
    after: { plan: 'semester' },
    createdAt: { toDate: () => new Date('2026-12-12T09:10:00Z') },
  },
  {
    id: 'a2',
    action: 'settings',
    email: 'babalolagreatnation@gmail.com',
    target: 'config/pricing',
    before: { semester: 2400 },
    after: { semester: 2400 },
    createdAt: { toDate: () => new Date('2026-12-11T15:00:00Z') },
  },
  {
    id: 'a3',
    action: 'approve-scan',
    email: 'babalolagreatnation@gmail.com',
    target: 'scan-1',
    after: { resolved: true },
    createdAt: { toDate: () => new Date('2026-12-10T11:00:00Z') },
  },
];

export function AuditLogViewer() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'activity';
  const [entries, setEntries] = useState<AuditEntry[]>(preview ? SAMPLE : []);
  const [loading, setLoading] = useState(!preview);
  const [adminFilter, setAdminFilter] = useState('all');
  const directory=usePlatformFilter();
  const [actionFilter, setActionFilter] = useState('all');

  useEffect(() => {
    if (preview) return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'adminAuditLog'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        setEntries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AuditEntry)));
        setLoading(false);
      },
      () => setLoading(false),
    );
    return unsubscribe;
  }, [preview]);

  const admins = useMemo(
    () => [...new Set(entries.map((entry) => entry.email).filter((value): value is string => Boolean(value)))],
    [entries],
  );
  const actions = useMemo(
    () => [...new Set(entries.map((entry) => entry.action).filter((value): value is string => Boolean(value)))],
    [entries],
  );
  const filtered = entries.filter((entry) => {
    if(directory.filter && directory.filter!==(entry.schoolId||':none'))return false;
    if (adminFilter !== 'all' && entry.email !== adminFilter) return false;
    if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
    return true;
  });

  return (
    <div className="p-4 lg:p-8 space-y-6">
      <div className="rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Activity</h1>
            <p className="mt-1 text-sm text-secondary">Newest first. Only admins can read this.</p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <PlatformFilter directory={directory} unknown="Platform or unrecorded"/>
          <select value={adminFilter} onChange={(event) => setAdminFilter(event.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none">
            <option value="all">All admins</option>
            {admins.map((email) => <option key={email} value={email}>{email}</option>)}
          </select>
          <select value={actionFilter} onChange={(event) => setActionFilter(event.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none">
            <option value="all">All actions</option>
            {actions.map((action) => <option key={action} value={action}>{ACTION_LABELS[action] || action}</option>)}
          </select>
        </div>
      </div>

      {loading ? <p className="text-sm text-secondary">Loading…</p> : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-secondary">No activity matches this filter.</p>
          ) : filtered.map((entry) => {
            const after = summary(entry.after);
            const before = summary(entry.before);
            return (
              <div key={entry.id} className="border-b border-border p-4 last:border-b-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-foreground">{entry.summary || ACTION_LABELS[entry.action || ''] || entry.action || 'Action'}</strong>
                  <span className="text-xs text-secondary">{formatWhen(entry.createdAt)}</span>
                </div>
                {!entry.summary && <p className="mt-1 text-xs text-secondary">{entry.email || 'Unknown admin'}{entry.target ? ` · ${entry.target}` : ''}</p>}
                {!entry.summary && (before || after) && (
                  <p className="mt-2 text-xs text-secondary">{before ? `Before ${before}` : ''}{before && after ? ' → ' : ''}{after ? `After ${after}` : ''}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
