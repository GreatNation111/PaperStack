import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { AlertTriangle } from 'lucide-react';
import { db } from '@/lib/firebase';
import { postAdminAct } from '@/lib/adminApi';
import { AdminQueue, type QueueItem } from './AdminQueue';

interface StackyReport extends QueueItem {
  resolved: boolean;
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

function when(value: { toDate?: () => Date } | null): string {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

const SAMPLE: StackyReport[] = [
  {
    id: 'sample-1',
    title: 'What is the derivative of sin x?',
    detail: 'The reply mixed up the derivative and the integral.',
    meta: 'Wrong answer · MTH 201 · 12 Dec, 9:10',
    status: 'open',
    note: 'Page 4, question 2.',
    resolved: false,
  },
  {
    id: 'sample-2',
    title: 'Explain question 1b',
    detail: 'Looked at the wrong year.',
    meta: 'Wrong question · Resolved',
    status: 'resolved',
    resolved: true,
  },
];

export function StackyReports() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'stacky';
  const [reports, setReports] = useState<StackyReport[]>(preview ? SAMPLE : []);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!preview);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (preview) return;
    const list = query(collection(db, 'ai_reports'), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(list, (snap) => {
      setReports(snap.docs.map((item) => {
        const data = item.data() || {};
        const resolved = Boolean(data.resolved);
        const reason = REASONS[String(data.reason || '')] || String(data.reason || 'Report');
        return {
          id: item.id,
          title: String(data.question || 'No question saved'),
          detail: String(data.answer || ''),
          meta: [reason, data.paperId, when(data.createdAt)].filter(Boolean).join(' · '),
          status: resolved ? 'resolved' : 'open',
          note: String(data.note || ''),
          resolved,
        };
      }));
      setError('');
      setLoading(false);
    }, () => {
      setError('Could not load reports.');
      setLoading(false);
    });
    return () => unsub();
  }, [preview]);

  const mark = async (item: QueueItem) => {
    if (preview) return;
    setBusyId(item.id);
    try {
      const next = item.status !== 'resolved';
      await postAdminAct('resolve-report', { id: item.id, resolved: next });
    } catch {
      setError('Could not update that report.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <AdminQueue
      title="Stacky reports"
      subtitle="Newest first. Resolve one after you have looked at it."
      icon={AlertTriangle}
      items={reports}
      loading={loading}
      error={error}
      empty="No reports yet."
      busyId={busyId}
      onToggle={(item) => void mark(item)}
    />
  );
}
