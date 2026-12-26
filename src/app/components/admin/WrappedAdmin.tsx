import { useEffect, useState } from 'react';
import { Eye, Users, Share2, Download, Sparkles, RefreshCw, CircleCheck, MousePointerClick } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { apiHeaders } from '@/lib/apiHeaders';
import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';
import type { WrappedConfig, WrappedCounts } from '@/lib/wrappedAnalytics';

type Report = {
  config: WrappedConfig; semester: string;
  currentSemester: { key: string; label: string; startKey: string; endKey: string };
  availableSemesters: string[]; totals: WrappedCounts; days: { day: string; counts: WrappedCounts }[];
  campuses: { campus: string; counts: WrappedCounts }[]; suppressedCampuses: number; asOf: string; hasData: boolean;
};
const number = (n: number) => n.toLocaleString();
const rate = (n: number, d: number) => d ? (100 * n / d).toFixed(1) + '%' : '—';
const panel = 'min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6';
const toggles = [
  ['enabled', 'Study Card availability', 'Show the feature in Profile and allow students to open their semester recap.'],
  ['sharing', 'Allow sharing', 'Allow students to open the share sheet or request an image download.'],
  ['rankings', 'Rank and member milestones', 'Include cohort rank and early-member claims when the calculation permits.'],
  ['invites', 'Personal referral links', 'Include the student’s referral link on their exported card; otherwise use the general website.'],
  ['analytics', 'Collect usage analytics', 'Record new aggregate usage events. Turning this off does not delete earlier counts.'],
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
  const save = async () => {
    if (!config || saving) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const result = await request('POST', '', config);
      setConfig(result.config);
      setReport(prev => prev ? { ...prev, config: result.config } : prev);
      setMessage('Wrapped settings saved.');
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  };

  if (!report || !config) return <div className="p-4 sm:p-8"><h1 className="text-2xl font-bold">Study Card / Wrapped</h1>
    <div className={panel + ' mt-5'} role="status">
      {loading ? <div className="space-y-3 animate-pulse"><div className="h-5 w-36 rounded bg-muted"/><div className="h-20 rounded-xl bg-muted"/><div className="h-20 rounded-xl bg-muted"/></div> :
        <><p>{error || 'No report available.'}</p><button onClick={reload} className="mt-4 rounded-xl border border-border px-4 py-3">Try again</button></>}
    </div></div>;

  const t = report.totals;
  const metrics = [
    { label: 'Unique viewers', value: t.uniqueView, info: 'Signed-in accounts, once per semester', icon: Users },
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
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Study Card / Wrapped</h1>
        <p className="mt-1 text-sm text-secondary">Measure engagement and manage the student recap experience.</p></div>
      <button onClick={reload} disabled={loading || saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> Refresh</button>
    </header>
    {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm">{error}</div>}
    {message && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">{message}</div>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Semester
        <select value={semester || report.semester} disabled={loading || saving} onChange={e => { if (!dirty || window.confirm('Discard unsaved controls before switching?')) setSemester(e.target.value); }} className="min-h-11 rounded-xl border border-border bg-card px-3">
          {report.availableSemesters.map(key => <option key={key} value={key}>{key.slice(0,9)} · {key.endsWith('-1') ? 'First' : 'Second'} semester</option>)}
        </select>
      </label>
      <span className="text-xs text-secondary">Updated {new Date(report.asOf).toLocaleString()} · Africa/Lagos days</span>
    </div>
    {!report.hasData && <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-secondary">No tracked events in this semester yet. Earlier visits and shares were not recorded; these are not historical usage estimates.</div>}
    <section aria-label="Semester totals" className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-3">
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
      <p className="mt-1 text-xs text-secondary">Daily unique accounts may appear on several dates. Semester uniques are deduplicated separately.</p>
      {selectedDays.length === 0 ? <p className="mt-4 text-sm text-secondary">Daily activity will appear here after a student opens their recap.</p> :
        <div className="mt-4 space-y-3">{selectedDays.map(({day, counts}) => <div key={day} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 text-xs sm:grid-cols-[7rem_minmax(0,1fr)]">
          <span>{day}</span><div className="min-w-0"><div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><strong>{number(counts.view)} views · {number(counts.uniqueView)} unique</strong><span className="text-secondary">{number(counts.attempt)} attempts · {number(counts.shared)} handoffs</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width: (100 * counts.view / max) + '%'}}/></div></div>
        </div>)}</div>}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold">Campus breakdown</h2><p className="mt-1 text-xs text-secondary">First recorded campus per student each semester. Small cohorts stay hidden (fewer than five unique viewers).</p>
      <div className="mt-3 space-y-2">{report.campuses.map(({campus, counts}) => <div key={campus} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3 text-sm"><strong>{schools.find(s => s.id === campus)?.name || campus}</strong><span>{number(counts.uniqueView)} unique · {number(counts.view)} views · {number(counts.attempt)} attempts</span></div>)}</div>
      {report.campuses.length === 0 && <p className="mt-3 text-sm text-secondary">No campus has a large enough tracked cohort yet.</p>}
      {!!report.suppressedCampuses && <p className="mt-2 text-xs text-secondary">{report.suppressedCampuses} small cohort(s) hidden. Global totals include all campuses.</p>}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-bold">Feature controls</h2><p className="mt-1 text-sm text-secondary">Global controls apply to the current student app. Active semester: {report.currentSemester.label} · {report.currentSemester.startKey} – {report.currentSemester.endKey}.</p>
      <div className="mt-4 divide-y divide-border">{toggles.map(([key, title, description]) => <label key={key} className="flex min-h-16 items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs text-secondary">{description}</span></span><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={config[key]} disabled={loading || saving} onChange={e => setConfig({ ...config, [key]: e.target.checked })}/></label>)}</div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">Available from (optional)<input type="date" value={config.startsOn} disabled={saving || loading} onChange={e => setConfig({...config, startsOn:e.target.value})} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3"/></label>
        <label className="min-w-0 text-sm font-semibold">Available through (optional)<input type="date" value={config.endsOn} disabled={saving || loading} onChange={e => setConfig({...config, endsOn:e.target.value})} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3"/></label>
      </div>
      <p className="mt-2 text-xs text-secondary">Dates are inclusive in Africa/Lagos. Leave empty for no extra availability restriction; the existing semester calculation remains unchanged. Already exported images cannot be revoked, and installed older builds need an update.</p>
      <button onClick={save} disabled={!dirty || saving || loading || Boolean(config.startsOn && config.endsOn && config.startsOn > config.endsOn)} className="mt-4 min-h-12 w-full rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto">{saving ? 'Saving…' : 'Save controls'}</button>
      {dirty && <p className="mt-2 text-xs text-secondary">Unsaved changes. Save to apply.</p>}
    </section>
  </main>;
}
