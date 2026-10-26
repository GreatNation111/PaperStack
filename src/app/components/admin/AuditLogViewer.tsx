import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Filter, Loader2, Search } from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '@/lib/firebase';

type AuditEntry = {
  id: string;
  type?: string;
  adminId?: string;
  createdAt?: any;
  operationId?: string;
  result?: Record<string, unknown>;
  source?: string;
};

function formatWhen(value: any) {
  const date = value?.toDate ? value.toDate() : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Time not recorded';
}

export function AuditLogViewer() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    const unsubscribe = onSnapshot(query(collection(db, 'admin_logs'), orderBy('createdAt', 'desc'), limit(100)), snapshot => {
      setEntries(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AuditEntry)));
      setLoading(false);
    }, () => setLoading(false));
    return unsubscribe;
  }, []);

  const types = useMemo(() => [...new Set(entries.map(entry => entry.type).filter((value): value is string => Boolean(value)))], [entries]);
  const filtered = entries.filter(entry => {
    if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
    const haystack = `${entry.type || ''} ${entry.adminId || ''} ${entry.operationId || ''} ${entry.source || ''}`.toLowerCase();
    return haystack.includes(searchText.trim().toLowerCase());
  });

  return (
    <div className="min-h-screen p-4 lg:p-8">
      <div className="mb-6 flex items-start gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardList className="h-5 w-5" /></div>
        <div><h1 className="text-3xl font-semibold text-[#E5E5E5]">Activity Log</h1><p className="mt-1 text-sm text-[#AAA]">Important administrator actions recorded by secure server operations.</p></div>
      </div>
      <div className="mb-5 grid gap-3 md:grid-cols-[1fr_220px]">
        <label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777]" /><input value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Search an action or operation ID" className="h-11 w-full rounded-xl border border-[#333] bg-[#1A1A1F] pl-10 pr-3 text-sm text-[#E5E5E5] outline-none focus:border-primary" /></label>
        <label className="relative"><Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777]" /><select value={typeFilter} onChange={event => setTypeFilter(event.target.value)} className="h-11 w-full appearance-none rounded-xl border border-[#333] bg-[#1A1A1F] pl-10 pr-3 text-sm text-[#E5E5E5] outline-none focus:border-primary"><option value="all">All activity</option>{types.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
      </div>
      {loading ? <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div> : (
        <div className="overflow-hidden rounded-xl border border-[#333] bg-[#1A1A1F]">
          {filtered.length === 0 ? <p className="p-8 text-center text-sm text-[#888]">No activity matches this filter.</p> : filtered.map(entry => (
            <div key={entry.id} className="border-b border-[#2A2A2F] p-4 last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-[#E5E5E5]">{entry.type || 'Administrative action'}</strong><span className="text-xs text-[#888]">{formatWhen(entry.createdAt)}</span></div>
              <p className="mt-1 text-xs text-[#AAA]">Admin: {entry.adminId || 'Not recorded'}{entry.operationId ? ` · ${entry.operationId}` : ''}</p>
              {entry.result && <p className="mt-2 text-xs text-[#8DA3B8]">{Object.entries(entry.result).filter(([, value]) => ['string', 'number'].includes(typeof value)).map(([key, value]) => `${key}: ${value}`).join(' · ')}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
