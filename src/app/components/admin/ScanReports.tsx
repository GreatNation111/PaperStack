import {usePlatformFilter,PlatformFilter} from './PlatformFilter';
import { schoolPath } from '@/lib/campus';
import { useEffect, useMemo, useState } from 'react';
import { collection, documentId, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { Check, ExternalLink, ImageOff, X } from 'lucide-react';
import { db } from '@/lib/firebase';
import { SCAN_REASONS } from '@/lib/paperShare';
import { postAdminAct } from '@/lib/adminApi';
import { UserAvatar } from '@/app/components/UserAvatar';
import { Pressable } from '@/app/components/ui/pressable';

interface ScanReport {
  campusId?: string;
  sourceId?: string;
  id: string;
  uid: string;
  paperId: string;
  courseCode: string;
  year: string;
  reason: string;
  note: string;
  resolved: boolean;
  resolution: string;
  createdAt: Date | null;
  name: string;
  school: string;
  thumbnailUrl: string;
  avatar?: string;
  photoURL?: string;
}

const LABELS = Object.fromEntries(SCAN_REASONS.map((reason) => [reason.id, reason.label]));
const REASON_TONE: Record<string, string> = {
  blurry: 'bg-amber-500/15 text-amber-800',
  missing_page: 'bg-orange-500/10 text-orange-700',
  wrong_course: 'bg-red-500/10 text-red-700',
  copyright: 'bg-violet-500/10 text-violet-700',
  other: 'bg-muted text-secondary',
};

function when(date: Date | null) {
  if (!date || Number.isNaN(date.getTime())) return '';
  return formatDistanceToNow(date, { addSuffix: true });
}

const SAMPLE: ScanReport[] = [
  {
    id: 'scan-1',
    uid: 'ada',
    paperId: 'mth-101-2023',
    courseCode: 'MTH 101',
    year: '2023',
    reason: 'blurry',
    note: 'The second page is too dark to read the questions.',
    resolved: false,
    resolution: '',
    createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    name: 'Ada Okonkwo',
    school: 'Mathematics',
    thumbnailUrl: '',
  },
  {
    id: 'scan-2',
    uid: 'tunde',
    paperId: 'bio-101',
    courseCode: 'BIO 101',
    year: '2022',
    reason: 'wrong_course',
    note: '',
    resolved: true,
    resolution: 'dismissed',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    name: 'Tunde Ade',
    school: 'Biology',
    thumbnailUrl: '',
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

function PageThumb({ url }: { url: string }) {
  if (url) {
    return <img src={url} alt="" className="h-24 w-[4.5rem] rounded-xl border border-border object-cover" />;
  }
  return (
    <div className="grid h-24 w-[4.5rem] place-items-center rounded-xl border border-border bg-muted text-secondary">
      <span className="space-y-1">
        <span className="block h-1 w-8 rounded bg-current opacity-40" />
        <span className="block h-1 w-6 rounded bg-current opacity-30" />
        <span className="block h-1 w-7 rounded bg-current opacity-20" />
      </span>
    </div>
  );
}

export function ScanReports() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'scans';
  const directory=usePlatformFilter();
  const schoolIds=directory.schools.map(s=>s.id).join(",");
  const [allReports, setReports] = useState<ScanReport[]>(preview ? SAMPLE : []);
  const reports = useMemo(()=>allReports.filter(r=>!directory.filter||r.campusId===directory.filter),[allReports,directory.filter]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!preview);
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');

  useEffect(() => {
    if (preview) return;
    const groups = new Map<string,ScanReport[]>();
    let live = true;
    setError('');
    const stops=schoolIds.split(',').map(campusId=>{
    let revision=0;
    const merge=(rows:ScanReport[])=>{
      if (!live) return;
      groups.set(campusId,rows);
      setReports([...groups.values()].flat().sort((a,b)=>(b.createdAt?.getTime()||0)-(a.createdAt?.getTime()||0)));
    };
    const list = query(collection(db, schoolPath(campusId,'scan_reports')), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(list, (snap) => {
      const version=++revision;
      const rows = snap.docs.map((item) => {
        const data = item.data() || {};
        const created = data.createdAt?.toDate?.();
        return {
          id: campusId+"/"+item.id, sourceId:item.id, campusId,
          uid: String(data.uid || ''),
          paperId: String(data.paperId || ''),
          courseCode: String(data.courseCode || ''),
          year: String(data.year || ''),
          reason: String(data.reason || 'other'),
          note: String(data.note || ''),
          resolved: Boolean(data.resolved),
          resolution: String(data.resolution || ''),
          createdAt: created instanceof Date ? created : null,
          name: '',
          school: '',
          thumbnailUrl: '',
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
            name: String(user.name || 'Student'),
            school: String(user.department || user.departmentId || ''),
            courseCode: row.courseCode || String(paper.code || ''),
            thumbnailUrl: String(paper.thumbnailUrl || ''),
            avatar: typeof user.avatar === 'string' ? user.avatar : '',
            photoURL: typeof user.photoURL === 'string' ? user.photoURL : '',
          };
        }));
      })().catch(()=>{if(live)setError('Could not load some report details.')});
    }, () => {
      setError('Could not load scan reports.');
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

  const act = async (report: ScanReport, resolution: 'fixed' | 'dismissed') => {
    if (preview) return;
    setBusyId(report.id);
    try {
      await postAdminAct('approve-scan', { id: report.sourceId, school:report.campusId, resolved: true, resolution });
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
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <ImageOff className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Bad scans</h1>
            <p className="mt-1 text-sm text-secondary">Pages students could not read. Newest first.</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {([
            ['open', `Open ${counts.open}`],
            ['resolved', `Done ${counts.resolved}`],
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
            <ImageOff className="h-7 w-7" />
          </div>
          <p className="mt-4 text-base font-semibold text-foreground">No scan reports</p>
          <p className="mt-1 text-sm text-secondary">Flagged pages will show a preview, the course, and who sent them.</p>
        </div>
      )}
      <div className="space-y-4">
        {visible.map((report) => (
          <article key={report.id} className="flex flex-col gap-4 rounded-[1.75rem] border border-border bg-card p-4 shadow-sm sm:flex-row">
            <PageThumb url={report.thumbnailUrl} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">{[report.courseCode, report.year].filter(Boolean).join(' · ') || 'Paper'}</p>
                  <p className="text-xs text-secondary">{report.campusId && directory.label(report.campusId)+" · "}{when(report.createdAt)}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${REASON_TONE[report.reason] || REASON_TONE.other}`}>
                  {LABELS[report.reason] || report.reason}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <UserAvatar user={{ uid: report.uid, name: report.name, avatar: report.avatar, photoURL: report.photoURL }} size={28} />
                <p className="truncate text-sm text-foreground">{report.name || 'Student'}{report.school ? ` · ${report.school}` : ''}</p>
              </div>
              {report.note && <p className="mt-3 text-sm leading-relaxed text-secondary">{report.note}</p>}
              {report.resolution && <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-secondary">{report.resolution === 'dismissed' ? 'Dismissed' : 'Marked fixed'}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Pressable disabled={busyId === report.id || report.resolved} onClick={() => void act(report, 'fixed')} className="h-10 rounded-full bg-foreground px-4 text-xs font-bold text-background disabled:opacity-40">
                  <Check className="mr-1.5 inline h-3.5 w-3.5" />
                  Mark fixed
                </Pressable>
                <Pressable disabled={!report.paperId} onClick={() => window.open(`/view-paper/${encodeURIComponent(report.paperId)}?reportSchool=${report.campusId}`, '_blank', 'noopener')} className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-foreground disabled:opacity-40">
                  <ExternalLink className="mr-1.5 inline h-3.5 w-3.5" />
                  Replace file
                </Pressable>
                <Pressable disabled={busyId === report.id || report.resolved} onClick={() => void act(report, 'dismissed')} className="h-10 rounded-full bg-muted px-4 text-xs font-bold text-foreground disabled:opacity-40">
                  <X className="mr-1.5 inline h-3.5 w-3.5" />
                  Dismiss
                </Pressable>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
