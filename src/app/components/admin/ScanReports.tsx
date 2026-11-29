import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { SCAN_REASONS } from '@/lib/paperShare';

interface ScanReport {
  id: string;
  uid: string;
  paperId: string;
  courseCode: string;
  year: string;
  reason: string;
  note: string;
  resolved: boolean;
  createdAt: { toDate?: () => Date } | null;
}

const LABELS = Object.fromEntries(SCAN_REASONS.map((reason) => [reason.id, reason.label]));

function when(value: ScanReport['createdAt']): string {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function ScanReports() {
  const [reports, setReports] = useState<ScanReport[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const list = query(collection(db, 'scan_reports'), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(list, (snap) => {
      setReports(snap.docs.map((item) => {
        const data = item.data() || {};
        return {
          id: item.id,
          uid: String(data.uid || ''),
          paperId: String(data.paperId || ''),
          courseCode: String(data.courseCode || ''),
          year: String(data.year || ''),
          reason: String(data.reason || ''),
          note: String(data.note || ''),
          resolved: Boolean(data.resolved),
          createdAt: data.createdAt || null,
        };
      }));
      setError('');
      setLoading(false);
    }, () => {
      setError('Could not load scan reports. Deploy the Firestore rules, then refresh.');
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const mark = async (report: ScanReport) => {
    setBusyId(report.id);
    try {
      await updateDoc(doc(db, 'scan_reports', report.id), {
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
        <h1 className="mb-2 text-3xl font-semibold text-foreground">Bad scans</h1>
        <p className="text-sm text-secondary">Students flagged these papers. Newest first.</p>
      </div>
      {error && <p className="mb-4 text-sm font-medium text-destructive">{error}</p>}
      {loading && <p className="text-sm text-secondary">Loading…</p>}
      {!loading && !reports.length && !error && <p className="text-sm text-secondary">No reports yet.</p>}
      <div className="space-y-3">
        {reports.map((report) => (
          <article key={report.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-secondary">
              <span>{LABELS[report.reason] || report.reason}</span>
              <span>{[report.courseCode, report.year].filter(Boolean).join(' · ')}</span>
              <span>{when(report.createdAt)}</span>
              {report.resolved && <span className="text-emerald-600">Resolved</span>}
            </div>
            {report.note && <p className="mt-2 text-sm text-foreground">{report.note}</p>}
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
