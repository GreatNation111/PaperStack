import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { ImageOff } from 'lucide-react';
import { db } from '@/lib/firebase';
import { SCAN_REASONS } from '@/lib/paperShare';
import { postAdminAct } from '@/lib/adminApi';
import { AdminQueue, type QueueItem } from './AdminQueue';

const LABELS = Object.fromEntries(SCAN_REASONS.map((reason) => [reason.id, reason.label]));

function when(value: { toDate?: () => Date } | null): string {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

const SAMPLE: QueueItem[] = [
  {
    id: 'scan-1',
    title: 'Pages are hard to read',
    detail: 'The second page is too dark to read the questions.',
    meta: 'Blurry · MTH 101 · 2023 · 11 Dec, 4:20',
    status: 'open',
    note: 'The second page is too dark to read the questions.',
  },
  {
    id: 'scan-2',
    title: 'Wrong course',
    detail: '',
    meta: 'Wrong course · BIO 101 · Resolved',
    status: 'resolved',
  },
];

export function ScanReports() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'scans';
  const [reports, setReports] = useState<QueueItem[]>(preview ? SAMPLE : []);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!preview);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (preview) return;
    const list = query(collection(db, 'scan_reports'), orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(list, (snap) => {
      setReports(snap.docs.map((item) => {
        const data = item.data() || {};
        const resolved = Boolean(data.resolved);
        const reason = LABELS[String(data.reason || '')] || String(data.reason || 'Scan');
        return {
          id: item.id,
          title: reason,
          detail: String(data.note || ''),
          meta: [reason, [data.courseCode, data.year].filter(Boolean).join(' '), when(data.createdAt)].filter(Boolean).join(' · '),
          status: resolved ? 'resolved' : 'open',
          note: String(data.note || ''),
        };
      }));
      setError('');
      setLoading(false);
    }, () => {
      setError('Could not load scan reports.');
      setLoading(false);
    });
    return () => unsub();
  }, [preview]);

  const mark = async (item: QueueItem) => {
    if (preview) return;
    setBusyId(item.id);
    try {
      await postAdminAct('approve-scan', { id: item.id, resolved: item.status !== 'resolved' });
    } catch {
      setError('Could not update that report.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <AdminQueue
      title="Bad scans"
      subtitle="Students flagged these papers. Newest first."
      icon={ImageOff}
      items={reports}
      loading={loading}
      error={error}
      empty="No reports yet."
      busyId={busyId}
      onToggle={(item) => void mark(item)}
    />
  );
}
