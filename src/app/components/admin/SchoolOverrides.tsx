import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { postAdminAct } from '@/lib/adminApi';
import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';
import { validatePolicy, type SchoolPolicy } from '@/lib/schoolPolicy';
import type { ResolvedPricing } from '@/lib/pricingPlans';
import type { GlobalConfig } from '@/hooks/useData';
const style = 'mt-1 block h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground';
export function SchoolOverrides({ pricing, global }: { pricing: ResolvedPricing; global: GlobalConfig }) {
  const { schools } = useSchoolDirectory(true);
  const [school, choose] = useState('');
  const [draft, set] = useState<Record<string, string>>({});
  const [status, show] = useState('');
  const [busy, lock] = useState(false);
  const [loaded, ready] = useState('');
  useEffect(() => {
    let live = true;
    ready('');
    show('');
    set({});
    if (school)
      getDoc(doc(db, 'config', 'school_' + school))
        .then((snap) => {
          if (live) {
            set(Object.fromEntries(Object.entries(snap.data() || {}).map(([k, v]) => [k, String(v)])));
            ready(school);
          }
        })
        .catch(() => {
          if (live) show('Could not read settings.');
        });
    return () => {
      live = false;
    };
  }, [school]);
  const field = (key: keyof SchoolPolicy) => ({
    value: draft[key] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      set({ ...draft, [key]: e.target.value }),
    className: style,
  });
  async function save() {
    lock(true);
    show('');
    try {
      const raw = Object.fromEntries(
        Object.entries(draft)
          .filter(([, v]) => v !== '')
          .map(([k, v]) => [
            k,
            k.startsWith('current') ? v : v === 'true' ? true : v === 'false' ? false : Number(v),
          ]),
      );
      const patch = validatePolicy(raw, pricing);
      if (
        !confirm(
          'Save these overrides for ' +
            schools.find((s) => s.id === school)?.name +
            '? Blank fields inherit global defaults.',
        )
      )
        return;
      await postAdminAct('settings', { scope: 'school', school, patch });
      show('School settings saved.');
    } catch (e) {
      show(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      lock(false);
    }
  }
  return (
    <section className="rounded-3xl border border-border bg-card p-5 space-y-4">
      <h2 className="text-xl font-bold">School overrides</h2>
      <p className="text-sm text-secondary">
        Leave fields blank to inherit PaperStack defaults. Web prices apply to new Paystack purchases. Store
        prices are managed separately.
      </p>
      <select
        disabled={busy}
        aria-label="School to customise"
        className={style}
        value={school}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">Choose a school to customise</option>
        {schools.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {school && loaded === school && (
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <label>
            Academic session
            <input {...field('currentSession')} placeholder={global.currentSession} />
          </label>
          <label>
            Semester
            <select {...field('currentSemester')}>
              <option value="">Default · {global.currentSemester}</option>
              <option>1st</option>
              <option>2nd</option>
            </select>
          </label>
          <label>
            Grading scale
            <select {...field('scale')}>
              <option value="">Default · 5 points</option>
              <option value="4">4 points · A 4, B 3, C 2, D 1, F 0</option>
              <option value="5">5 points · A 5 through F 0</option>
            </select>
          </label>
          {pricing.plans.map((p) => (
            <label key={p.id}>
              {p.name} (₦)
              <input type="number" {...field(p.id)} placeholder={String(p.amount)} />
            </label>
          ))}
          {(['freeDailyLimit', 'proDailyLimit'] as const).map((k) => (
            <label key={k}>
              Stacky per day · {k === 'freeDailyLimit' ? 'Free' : 'Pro'}
              <input type="number" {...field(k)} placeholder={String(pricing.stacky[k])} />
            </label>
          ))}
          {(['repeated', 'contributions'] as const).map((k) => (
            <label key={k}>
              {k === 'repeated' ? 'Repeated questions shortcut' : 'Contributor invitations'}
              <select {...field(k)}>
                <option value="">Default · Visible</option>
                <option value="false">Hidden</option>
                <option value="true">Visible</option>
              </select>
            </label>
          ))}
          <p className="sm:col-span-2 text-secondary">
            Confirm grading before use. The four-point preset uses A from 70, B from 60, C from 50 and D from
            45. Saved results are not converted.
          </p>
          <div className="flex gap-3">
            <button className="rounded-xl bg-primary text-white p-3" onClick={save}>
              Save overrides
            </button>
            <button onClick={() => set({})}>Clear fields</button>
          </div>
        </fieldset>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
