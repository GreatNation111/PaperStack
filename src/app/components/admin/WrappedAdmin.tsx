import { useEffect, useState } from 'react';
import { Eye, Users, Share2, Download, Sparkles, RefreshCw, CircleCheck, MousePointerClick, Play, CalendarDays, Square } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { apiHeaders } from '@/lib/apiHeaders';
import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';
import { parseWrappedConfig, wrappedAvailable, type WrappedConfig, type WrappedCounts } from '@/lib/wrappedAnalytics';
import { lagosDayKey } from '@/lib/studyCard';
import { sampleAnnualModel } from '@/lib/annualWrapped';
import { WrappedFlow } from '@/features/study-card/WrappedFlow';

type Report = {
  config: WrappedConfig; semester: string;
  currentSemester: { key: string; label: string; startKey: string; endKey: string };
  availableSemesters: string[]; campaignLabels?: Record<string,string>; totals: WrappedCounts; days: { day: string; counts: WrappedCounts }[];
  campuses: { campus: string; counts: WrappedCounts }[]; suppressedCampuses: number; asOf: string; hasData: boolean;
};
const number = (n: number) => n.toLocaleString();
const rate = (n: number, d: number) => d ? (100 * n / d).toFixed(1) + '%' : '—';
const panel = 'min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6';
const toggles = [
  ['sharing', 'Allow sharing', 'Allow students to share or download the annual recap.'],
  ['invites', 'Personal referral links', 'Include the student’s referral link on their exported card; otherwise use the general website.'],
  ['analytics', 'Collect usage analytics', 'Record aggregate campaign views and share events. Turning this off does not delete earlier counts.'],
] as const;
const api = '/api/admin-user-directory?action=wrapped';

async function request(method: 'GET' | 'POST', semester: string, config?: WrappedConfig) {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const response = await fetch(api + (semester ? '&semester=' + encodeURIComponent(semester) : ''), {
    method, cache: 'no-store', headers: await apiHeaders(await user.getIdToken(), method === 'POST'),
    ...(config ? { body: JSON.stringify({ config }) } : {}),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Could not load Wrapped.');
  return payload;
}

export function WrappedAdmin() {
  const [report, setReport] = useState<Report | null>(null);
  const [config, setConfig] = useState<WrappedConfig | null>(null);
  const [semester, setSemester] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [days, setDays] = useState(30);
  const [preview,setPreview] = useState(false);
  const { schools } = useSchoolDirectory(true);
  const dirty = Boolean(report && config && JSON.stringify(config) !== JSON.stringify(report.config));

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    void request('GET', semester).then((data: Report) => {
      if (!active) return;
      setReport(data); setConfig(data.config);
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [semester, refresh]);

  const reload = () => {
    if (dirty && !window.confirm('Discard the unsaved Wrapped settings?')) return;
    setMessage(''); setRefresh(n => n + 1);
  };
  const save = async (next: WrappedConfig, action: 'draft' | 'launch' | 'end' | 'controls') => {
    if (saving) return;
    const parsed = parseWrappedConfig(next);
    if (!parsed) { setError('Check the session label and date ranges. The study period must end before the reveal begins.'); return; }
    if (action === 'launch' && !window.confirm('Launch this annual Wrapped event for the selected school scope and reveal dates? Students may access their recap during that window.')) return;
    if (action === 'end' && !window.confirm('End this Wrapped event now? The entry will close for students; existing shared images cannot be recalled.')) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const result = await request('POST', '', parsed);
      setConfig(result.config);
      setReport(prev => prev ? { ...prev, config: result.config } : prev);
      setMessage(action === 'launch' ? 'Annual event launched or scheduled.' : action === 'end' ? 'Event closed. Students can no longer open it.' : 'Wrapped settings saved.');
      if (action === 'launch' && result.config.campaignId) {
        setSemester(result.config.campaignId);
        setRefresh(n=>n+1);
      }
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  };

  if (!report || !config) return <div className="p-4 sm:p-8"><h1 className="text-2xl font-bold">Annual PaperStack Wrapped</h1>
    <div className={panel + ' mt-5'} role="status">
      {loading ? <div className="space-y-3 animate-pulse"><div className="h-5 w-36 rounded bg-muted"/><div className="h-20 rounded-xl bg-muted"/><div className="h-20 rounded-xl bg-muted"/></div> :
        <><p>{error || 'No report available.'}</p><button onClick={reload} className="mt-4 rounded-xl border border-border px-4 py-3">Try again</button></>}
    </div></div>;

  const t = report.totals;
  const today=lagosDayKey();
  const live=wrappedAvailable(report.config,today);
  const locked=report.config.enabled;
  const status=live?'LIVE':locked&&today<report.config.startsOn?'SCHEDULED':locked?'WINDOW ENDED':'CLOSED';
  const canLaunch=Boolean(parseWrappedConfig({...config, enabled:true}) && config.endsOn>=today);
  const campaignName=(key:string)=>report.campaignLabels?.[key] || (key.startsWith('annual-')?key.replace('annual-',''):key.slice(0,9)+' · '+(key.endsWith('-1')?'First':'Second')+' semester (legacy)');
  const edit = (field: keyof WrappedConfig, value:string|boolean) => setConfig({...config,[field]:value});
  const dateClass='mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 disabled:opacity-60';
  const metrics = [
    { label: 'Unique viewers', value: t.uniqueView, info: 'Signed-in accounts, once per selected event', icon: Users },
    { label: 'Total views', value: t.view, info: 'Deduplicated recap sessions', icon: Eye },
    { label: 'Reached final card', value: t.uniqueFinish, info: rate(t.uniqueFinish, t.uniqueView) + ' of unique viewers', icon: CircleCheck },
    { label: 'Unique share attempts', value: t.uniqueAttempt, info: number(t.attempt) + ' total share attempts', icon: MousePointerClick },
    { label: 'Confirmed share handoffs', value: t.shared, info: number(t.uniqueShared) + ' unique accounts', icon: Share2 },
    { label: 'Download requests', value: t.downloaded, info: number(t.uniqueDownloaded) + ' unique accounts', icon: Download },
  ];
  const selectedDays = report.days.slice(-days);
  const max = Math.max(1, ...selectedDays.map(row => row.counts.view));
  return <main className="mx-auto max-w-6xl min-w-0 space-y-5 p-4 sm:p-8">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2 text-sm font-semibold text-secondary"><Sparkles size={15}/> Growth · All schools</div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Annual PaperStack Wrapped</h1>
        <p className="mt-1 text-sm text-secondary">Launch a time-limited academic-session recap and measure engagement.</p></div>
      <button onClick={reload} disabled={loading || saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> Refresh</button>
    </header>
    {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm">{error}</div>}
    {message && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">{message}</div>}
    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-2"><CalendarDays size={18} className="text-primary"/><h2 className="text-lg font-bold">Annual reveal</h2><span className={'rounded-full px-3 py-1 text-[10px] font-bold tracking-wide '+(live?'bg-emerald-500/15 text-emerald-600':'bg-muted text-secondary')}>{status}</span></div>
        <p className="mt-1 text-sm text-secondary">Choose the completed academic session, audience and limited reveal window. No recap is visible until you launch an event.</p></div>
        <button type="button" onClick={()=>setPreview(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold"><Play size={16}/> Preview sample story</button>
      </div>
      {locked&&<p className="mt-4 rounded-xl bg-muted/60 p-3 text-sm">This event is launched. End it before changing the academic dates or audience. Sharing and analytics controls remain editable.</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">Academic session label<input value={config.sessionLabel} maxLength={64} placeholder="2025/2026 Academic Session" disabled={locked||saving||loading} onChange={e=>edit('sessionLabel',e.target.value)} className={dateClass}/></label>
        <label className="min-w-0 text-sm font-semibold">Student audience<select value={config.campus} disabled={locked||saving||loading} onChange={e=>edit('campus',e.target.value)} className={dateClass}><option value="">All published schools</option>{schools.filter(s=>s.published).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      </div>
      <h3 className="mt-5 text-sm font-bold">Activity dates</h3>
      <p className="mt-1 text-xs text-secondary">The completed study period used to calculate students’ recorded activity, not a fixed semester.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">Session begins<input type="date" value={config.studyStartsOn} disabled={locked||saving||loading} onChange={e=>edit('studyStartsOn',e.target.value)} className={dateClass}/></label>
        <label className="min-w-0 text-sm font-semibold">Session ends<input type="date" value={config.studyEndsOn} disabled={locked||saving||loading} onChange={e=>edit('studyEndsOn',e.target.value)} className={dateClass}/></label>
      </div>
      <h3 className="mt-5 text-sm font-bold">Reveal dates</h3>
      <p className="mt-1 text-xs text-secondary">When eligible students can open Wrapped. Open the event only after the academic session ends. All dates are inclusive in Africa/Lagos.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">Reveal starts<input type="date" value={config.startsOn} disabled={locked||saving||loading} onChange={e=>edit('startsOn',e.target.value)} className={dateClass}/></label>
        <label className="min-w-0 text-sm font-semibold">Reveal ends<input type="date" value={config.endsOn} disabled={locked||saving||loading} onChange={e=>edit('endsOn',e.target.value)} className={dateClass}/></label>
      </div>
      <div className="mt-5 divide-y divide-border">{toggles.map(([key,title,description])=><label key={key} className="flex min-h-16 items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs text-secondary">{description}</span></span><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={config[key]} disabled={loading||saving} onChange={e=>edit(key,e.target.checked)}/></label>)}</div>
      <p className="mt-3 text-xs text-secondary">Peer rankings are withheld until there is dependable session-wide cohort coverage. No grades, time spent or historical activity are estimated. The preview uses sample data and does not record analytics.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={()=>void save({...config,enabled:locked},locked?'controls':'draft')} disabled={!dirty||saving||loading||!parseWrappedConfig({...config,enabled:locked})} className="min-h-12 flex-1 rounded-xl border border-border px-5 font-semibold disabled:opacity-50 sm:flex-none">{saving?'Saving…':locked?'Save controls':'Save draft'}</button>
        {locked?<button type="button" onClick={()=>void save({...report.config, enabled:false},'end')} disabled={saving||loading} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 font-semibold text-white sm:flex-none"><Square size={16}/> End event</button>:
        <button type="button" onClick={()=>void save({...config,enabled:true,rankings:false},'launch')} disabled={!canLaunch||saving||loading} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50 sm:flex-none"><Play size={16}/> {config.startsOn>today?'Schedule event':'Launch event'}</button>}
      </div>
      {!locked&&!canLaunch&&<p className="mt-2 text-xs text-secondary">Enter a session label, valid activity and reveal dates (maximum 730 and 90 days respectively) before launching.</p>}
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Event report
        <select value={semester || report.semester} disabled={loading || saving} onChange={e => { if (!dirty || window.confirm('Discard unsaved controls before switching?')) setSemester(e.target.value); }} className="min-h-11 rounded-xl border border-border bg-card px-3">
          {report.availableSemesters.map(key => <option key={key} value={key}>{campaignName(key)}</option>)}
        </select>
      </label>
      <span className="text-xs text-secondary">Updated {new Date(report.asOf).toLocaleString()} · Africa/Lagos days</span>
    </div>
    {!report.hasData && <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-secondary">No tracked events in this selected event yet. Earlier visits and shares were not recorded; these are not historical usage estimates.</div>}
    <section aria-label="Event totals" className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-3">
      {metrics.map(({ label, value, info, icon: Icon }) => <div key={label} className={panel}>
        <Icon className="mb-3 text-primary" size={20}/><p className="text-xs font-semibold text-secondary">{label}</p>
        <div className="my-1 break-words text-3xl font-bold tabular-nums">{number(value)}</div><p className="text-xs text-secondary">{info}</p>
      </div>)}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold">Sharing funnel</h2>
      <p className="mt-1 text-xs text-secondary">A handoff means the share API reported completion. It is not evidence a post or message was published.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[['Share attempts', t.attempt], ['Confirmed handoffs', t.shared], ['Downloads requested', t.downloaded], ['Unconfirmed native handoffs', t.unconfirmed], ['Cancelled', t.cancelled], ['Failed', t.failed]].map(([label, value]) => <div key={label} className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-3"><span className="text-sm">{label}</span><strong className="tabular-nums">{number(value as number)}</strong></div>)}
      </div>
      <p className="mt-3 text-xs text-secondary">Referral links also exist outside Wrapped, and a downloaded image can be shared elsewhere. Attributed signups, social posts and saved gallery images cannot be measured reliably by this feature.</p>
    </section>
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Daily engagement</h2><select aria-label="Days to show" value={days} onChange={e => setDays(Number(e.target.value))} className="min-h-11 rounded-xl border border-border bg-card px-3 text-sm"><option value="7">Last 7 active dates</option><option value="30">Last 30 active dates</option><option value="365">All active dates</option></select></div>
      <p className="mt-1 text-xs text-secondary">Daily unique accounts may appear on several dates. Event uniques are deduplicated separately.</p>
      {selectedDays.length === 0 ? <p className="mt-4 text-sm text-secondary">Daily activity will appear here after a student opens their recap.</p> :
        <div className="mt-4 space-y-3">{selectedDays.map(({day, counts}) => <div key={day} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 text-xs sm:grid-cols-[7rem_minmax(0,1fr)]">
          <span>{day}</span><div className="min-w-0"><div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><strong>{number(counts.view)} views · {number(counts.uniqueView)} unique</strong><span className="text-secondary">{number(counts.attempt)} attempts · {number(counts.shared)} handoffs</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width: (100 * counts.view / max) + '%'}}/></div></div>
        </div>)}</div>}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold">Campus breakdown</h2><p className="mt-1 text-xs text-secondary">First recorded campus per student in the selected event. Small cohorts stay hidden (fewer than five unique viewers).</p>
      <div className="mt-3 space-y-2">{report.campuses.map(({campus, counts}) => <div key={campus} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3 text-sm"><strong>{schools.find(s => s.id === campus)?.name || campus}</strong><span>{number(counts.uniqueView)} unique · {number(counts.view)} views · {number(counts.attempt)} attempts</span></div>)}</div>
      {report.campuses.length === 0 && <p className="mt-3 text-sm text-secondary">No campus has a large enough tracked cohort yet.</p>}
      {!!report.suppressedCampuses && <p className="mt-2 text-xs text-secondary">{report.suppressedCampuses} small cohort(s) hidden. Global totals include all campuses.</p>}
    </section>
    {preview && <WrappedFlow model={sampleAnnualModel()} onBack={()=>setPreview(false)} sharing={false} analytics={false}/>}
  </main>;
}
