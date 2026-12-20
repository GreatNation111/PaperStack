import {usePlatformFilter,PlatformFilter} from './PlatformFilter';
import { schoolPath } from '@/lib/campus';
import { useEffect, useMemo, useState } from 'react';
import { collection, documentId, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, Inbox } from 'lucide-react';
import { db } from '@/lib/firebase';
import { postAdminAct } from '@/lib/adminApi';
import { UserAvatar } from '@/app/components/UserAvatar';
import { Pressable } from '@/app/components/ui/pressable';
import { toast } from '@/lib/toast';

interface StackyReport {
  campusId?: string;
  sourceId?: string;
  id: string;
  uid: string;
  paperId: string;
  question: string;
  answer: string;
  reason: string;
  note: string;
  resolved: boolean;
  createdAt: Date | null;
  name: string;
  school: string;
  course: string;
  avatar?: string;
  photoURL?: string;
}

const REASONS: Record<string, { label: string; className: string }> = {
  wrong_answer: { label: 'Wrong answer', className: 'bg-red-500/10 text-red-600' },
  wrong_question: { label: 'Wrong question', className: 'bg-amber-500/15 text-amber-700' },
  not_helpful: { label: 'Not helpful', className: 'bg-slate-500/10 text-slate-600' },
  other: { label: 'Other', className: 'bg-muted text-secondary' },
  injection: { label: 'Tried to change Stacky', className: 'bg-rose-500/10 text-rose-700' },
  identity_leak: { label: 'Named another assistant', className: 'bg-violet-500/10 text-violet-700' },
  privacy: { label: 'Asked for another student', className: 'bg-sky-500/10 text-sky-700' },
};

function when(date: Date | null) {
  if (!date || Number.isNaN(date.getTime())) return '';
  return formatDistanceToNow(date, { addSuffix: true });
}

const SAMPLE: StackyReport[] = [
  {
    id: 'sample-1',
    uid: 'ada',
    paperId: 'mth-201-2023',
    question: 'What is the derivative of sin x?',
    answer: 'The derivative of sin x is cos x. The reply also wrote the integral, which is the wrong direction for this question.',
    reason: 'wrong_answer',
    note: 'Page 4, question 2.',
    resolved: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    name: 'Ada Okonkwo',
    school: 'Mathematics',
    course: 'MTH 201',
    avatar: '',
  },
  {
    id: 'sample-2',
    uid: 'tunde',
    paperId: 'bio-101',
    question: 'Explain question 1b from the 2022 paper.',
    answer: 'Stacky answered question 1b from 2023 instead.',
    reason: 'wrong_question',
    note: '',
    resolved: true,
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
    name: 'Tunde Ade',
    school: 'Biology',
    course: 'BIO 101',
  },
];

async function loadMap(campusId: string, collectionName: string, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  const out = new Map<string, Record<string, unknown>>();
  for (let index = 0; index < unique.length; index += 10) {
    const chunk = unique.slice(index, index + 10);
    const snap = await getDocs(query(collection(db, schoolPath(campusId,collectionName)), where(documentId(), 'in', chunk)));
    snap.forEach((item) => out.set(item.id, item.data() as Record<string, unknown>));
  }
  return out;
}

export function StackyReports() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'stacky';
  const directory=usePlatformFilter();
  const schoolIds=directory.schools.map(s=>s.id).join(",");
  const [allReports, setReports] = useState<StackyReport[]>(preview ? SAMPLE : []);
  const reports = useMemo(()=>allReports.filter(r=>!directory.filter||r.campusId===directory.filter),[allReports,directory.filter]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!preview);
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({ 'sample-1': true });

  useEffect(() => {
    if (preview) return;
    const groups = new Map<string,StackyReport[]>();
    let live = true;
    setError('');
    const stops=schoolIds.split(',').map(campusId=>{
    let revision=0;
    const merge=(rows:StackyReport[])=>{
      if (!live) return;
      groups.set(campusId,rows);
      setReports([...groups.values()].flat().sort((a,b)=>(b.createdAt?.getTime()||0)-(a.createdAt?.getTime()||0)));
    };
    const list = query(collection(db, schoolPath(campusId,'ai_reports')), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(list, (snap) => {
      const version=++revision;
      const rows = snap.docs.map((item) => {
        const data = item.data() || {};
        const created = data.createdAt?.toDate?.();
        return {
          id: campusId+"/"+item.id, sourceId:item.id, campusId,
          uid: String(data.uid || ''),
          paperId: String(data.paperId || ''),
          question: String(data.question || ''),
          answer: String(data.answer || ''),
          reason: String(data.reason || 'other'),
          note: String(data.note || ''),
          resolved: Boolean(data.resolved),
          createdAt: created instanceof Date ? created : null,
          name: '',
          school: '',
          course: '',
        };
      });
      merge(rows);
      setLoading(false);
      void (async () => {
        const [users, papers] = await Promise.all([
          loadMap(campusId,'users', rows.map((row) => row.uid)),
          loadMap(campusId,'papers', rows.map((row) => row.paperId)),
        ]);
        if(version!==revision)return;
        merge(rows.map((row) => {
          const user = users.get(row.uid) || {};
          const paper = papers.get(row.paperId) || {};
          return {
            ...row,
            name: String(user.name || user.displayName || 'Student'),
            school: String(user.department || user.departmentId || ''),
            course: String(paper.code || paper.title || ''),
            avatar: typeof user.avatar === 'string' ? user.avatar : '',
            photoURL: typeof user.photoURL === 'string' ? user.photoURL : '',
          };
        }));
      })().catch(()=>{if(live)setError('Could not load some report details.')});
    }, () => {
      setError('Could not load reports.');
      setLoading(false);
    });
    });
    return () => {live=false;stops.forEach(stop=>stop());};
  }, [preview,schoolIds]);

  const counts = useMemo(() => ({
    open: reports.filter((item) => !item.resolved).length,
    resolved: reports.filter((item) => item.resolved).length,
    all: reports.length,
  }), [reports]);
  const visible = reports.filter((item) => filter === 'all' || (filter === 'open' ? !item.resolved : item.resolved));

  const mark = async (report: StackyReport) => {
    if (preview) return;
    setBusyId(report.id);
    try {
      await postAdminAct('resolve-report', { id: report.sourceId, school:report.campusId, resolved: !report.resolved });
    } catch {
      setError('Could not update that report.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5 p-4 lg:p-8">
      {!preview && <PlatformFilter directory={directory}/>}
      <header className="rounded-[2rem] border border-border bg-card p-6 shadow-sm md:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Stacky reports</h1>
            <p className="mt-1 text-sm text-secondary">Students flagged an answer. Newest first.</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {([
            ['open', `Open ${counts.open}`],
            ['resolved', `Resolved ${counts.resolved}`],
            ['all', `All ${counts.all}`],
          ] as const).map(([value, label]) => (
            <Pressable
              key={value}
              onClick={() => setFilter(value)}
              className={`h-10 rounded-full px-4 text-xs font-bold ${filter === value ? 'bg-foreground text-background' : 'bg-muted text-secondary'}`}
            >
              {label}
            </Pressable>
          ))}
        </div>
      </header>

      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      {loading && <p className="text-sm text-secondary">Loading…</p>}
      {!loading && !visible.length && !error && (
        <div className="rounded-[2rem] border border-dashed border-border bg-card px-6 py-16 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted text-secondary">
            <Inbox className="h-7 w-7" />
          </div>
          <p className="mt-4 text-base font-semibold text-foreground">No {filter === 'all' ? '' : filter} reports</p>
          <p className="mt-1 text-sm text-secondary">When a student flags Stacky, the question and answer show up here.</p>
        </div>
      )}

      <div className="space-y-4">
        {visible.map((report) => {
          const reason = REASONS[report.reason] || { label: report.reason || 'Report', className: 'bg-muted text-secondary' };
          const expanded = Boolean(openIds[report.id]);
          return (
            <article key={report.id} className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar user={{ uid: report.uid, name: report.name, avatar: report.avatar, photoURL: report.photoURL }} size={40} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{report.name || 'Student'}</p>
                    <p className="truncate text-xs text-secondary">{[report.school, report.course].filter(Boolean).join(' · ') || 'Course not recorded'}</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-secondary">{report.campusId && directory.label(report.campusId)+" · "}{when(report.createdAt)}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${reason.className}`}>{reason.label}</span>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${report.resolved ? 'bg-emerald-500/10 text-emerald-700' : 'bg-amber-500/15 text-amber-800'}`}>
                  {report.resolved ? 'Resolved' : 'Open'}
                </span>
              </div>
              <button
                type="button"
                className="pressable mt-4 w-full rounded-2xl bg-muted/40 px-4 py-3 text-left"
                onClick={() => setOpenIds((current) => ({ ...current, [report.id]: !current[report.id] }))}
              >
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-secondary">Question</p>
                <p className={`mt-1 text-sm font-semibold text-foreground ${expanded ? '' : 'line-clamp-2'}`}>{report.question || 'No question saved'}</p>
                <p className="mt-3 text-[10px] font-black uppercase tracking-[0.16em] text-secondary">Stacky</p>
                <p className={`mt-1 whitespace-pre-wrap text-sm leading-relaxed text-secondary ${expanded ? '' : 'line-clamp-3'}`}>{report.answer || 'No answer saved'}</p>
                <p className="mt-2 text-xs font-semibold text-primary">{expanded ? 'Show less' : 'Show the full answer'}</p>
              </button>
              {report.note && <p className="mt-3 text-sm text-foreground">Note: {report.note}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Pressable disabled={busyId === report.id} onClick={() => void mark(report)} className="h-10 rounded-full bg-foreground px-4 text-xs font-bold text-background disabled:opacity-40">
                  <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5" />
                  {report.resolved ? 'Reopen' : 'Resolve'}
                </Pressable>
                <Pressable
                  disabled={!report.paperId}
                  onClick={() => window.open(`/view-paper/${encodeURIComponent(report.paperId)}?reportSchool=${report.campusId}`, '_blank', 'noopener')}
                  className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-foreground disabled:opacity-40"
                >
                  <ExternalLink className="mr-1.5 inline h-3.5 w-3.5" />
                  Open paper
                </Pressable>
                <Pressable
                  onClick={() => void navigator.clipboard.writeText(`${report.question}\n\n${report.answer}`).then(() => toast.success('Copied')).catch(() => toast.error('Could not copy'))}
                  className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-foreground"
                >
                  <Copy className="mr-1.5 inline h-3.5 w-3.5" />
                  Copy
                </Pressable>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
