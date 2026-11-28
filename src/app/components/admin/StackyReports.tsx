import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

interface StackyReport {
  id: string;
  uid: string;
  chatId: string;
  paperId: string;
  question: string;
  answer: string;
  reason: string;
  note: string;
  tier: string;
  model: string;
  resolved: boolean;
  createdAt: { toDate?: () => Date } | null;
}

const REASONS: Record<string, string> = {
  wrong_answer: 'Wrong answer',
  wrong_question: 'Wrong question',
  not_helpful: 'Not helpful',
  other: 'Something else',
  injection: 'Tried to change Stacky',
  identity_leak: 'Reply named another assistant',
  privacy: 'Asked for another student',
};

function when(value: StackyReport['createdAt']): string {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function StackyReports() {
  const [reports, setReports] = useState<StackyReport[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const list = query(collection(db, 'ai_reports'), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(list, (snap) => {
      setReports(snap.docs.map((item) => {
        const data = item.data() || {};
        return {
          id: item.id,
          uid: String(data.uid || ''),
          chatId: String(data.chatId || ''),
          paperId: String(data.paperId || ''),
          question: String(data.question || ''),
          answer: String(data.answer || ''),
          reason: String(data.reason || ''),
          note: String(data.note || ''),
          tier: String(data.tier || ''),
          model: String(data.model || ''),
          resolved: Boolean(data.resolved),
          createdAt: data.createdAt || null,
        };
      }));
      setError('');
      setLoading(false);
    }, () => {
      setError('Could not load reports. Deploy the Firestore rules, then refresh.');
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const mark = async (report: StackyReport) => {
    setBusyId(report.id);
    try {
      await updateDoc(doc(db, 'ai_reports', report.id), {
        resolved: !report.resolved,
        resolvedAt: serverTimestamp(),
      });
    } catch {
      setError('Could not update that report.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="min-h-screen p-4 lg:p-8">
      <div className="mb-6">
        <h1 className="mb-2 text-3xl font-semibold text-foreground">Stacky reports</h1>
        <p className="text-sm text-secondary">Newest first. Mark one resolved when you have looked at it.</p>
      </div>
      {error && <p className="mb-4 text-sm font-medium text-destructive">{error}</p>}
      {loading && <p className="text-sm text-secondary">Loading…</p>}
      {!loading && !reports.length && !error && <p className="text-sm text-secondary">No reports yet.</p>}
      <div className="space-y-3">
        {reports.map((report) => (
          <article key={report.id} className="rounded-2xl border border-border bg-card p-4 text-card-foreground">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-secondary">
              <span>{REASONS[report.reason] || report.reason}</span>
              <span>{when(report.createdAt)}</span>
              {report.paperId && <span className="truncate">{report.paperId}</span>}
              {report.resolved && <span className="text-emerald-600">Resolved</span>}
            </div>
            <p className="mt-2 text-sm font-semibold">{report.question || 'No question saved'}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-secondary">{report.answer}</p>
            {report.note && <p className="mt-2 text-sm">Note: {report.note}</p>}
            <button
              type="button"
              disabled={busyId === report.id}
              onClick={() => void mark(report)}
              className="mt-3 h-10 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            >
              {report.resolved ? 'Mark open' : 'Mark resolved'}
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
