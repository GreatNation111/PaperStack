import { useState } from 'react';
import { doc, runTransaction, updateDoc, getDocs, collection, limit, query } from 'firebase/firestore';
import { GraduationCap, Plus } from 'lucide-react';
import { db } from '@/lib/firebase';
import { UNN, YABA, schoolLevels, validSchool, type School } from '@/lib/campus';
import { adminSchool, selectAdminSchool, bindSchool } from '@/lib/currentSchool';
import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';

export function SchoolBar({
  page,
  open,
  children,
}: {
  page: string;
  open: () => void;
  children: React.ReactNode;
}) {
  const { schools, state } = useSchoolDirectory(true);
  if (page === 'users') return <>{children}</>;
  const selected = schools.find((s) => s.id === adminSchool);
  if (selected) bindSchool(selected);
  const global = ['admins', 'settings', 'activity'].includes(page);
  return (
    <>
      <div className="mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-foreground lg:mx-8">
        <GraduationCap size={22} />
        <label className="min-w-0 flex-1 text-xs text-secondary">
          School workspace
          <select
            aria-label="School workspace"
            className="block w-full bg-card py-1 text-base font-semibold text-foreground"
            value={selected?.id || ''}
            onChange={(e) => {
              if (confirm('Switch school? Unsaved edits will be lost.')) selectAdminSchool(e.target.value);
            }}
          >
            {!selected && <option value="">Choose school</option>}
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {!s.published ? ' · Draft' : ''}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white" onClick={open}>
          Schools
        </button>
      </div>
      {page === 'dashboard' && (
        <p className="mx-8 mt-3 text-sm text-secondary">
          Account metrics and app activity cover all schools. The catalogue follows your selection.
        </p>
      )}
      {global && <p className="mx-8 mt-3 text-sm text-secondary">These controls apply to all schools.</p>}
      {state === 'error' && (
        <p role="alert" className="m-5 text-amber-600">
          School directory unavailable. Check the deployed Firestore rules.
        </p>
      )}
      {selected || page === 'schools' ? children : <p className="p-8">Loading school…</p>}
    </>
  );
}
export function Schools() {
  const { schools, state } = useSchoolDirectory(true);
  const [name, setName] = useState(YABA.name),
    [levels, setLevels] = useState(YABA.levels.join(', '));
  const [error, fail] = useState(''),
    [busy, setBusy] = useState(false);
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unable to save school.');
    } finally {
      setBusy(false);
    }
  }
  async function publish(s: School) {
    const list = await getDocs(query(collection(db, 'schools', s.id, 'departments'), limit(1)));
    if (list.empty) throw Error('Add at least one department before publishing.');
    if (confirm('Make ' + s.name + ' available to students?'))
      await updateDoc(doc(db, 'schools', s.id), { published: true });
  }
  return (
    <section className="mx-auto max-w-4xl space-y-6 p-5 text-foreground lg:p-8">
      <div>
        <h1 className="text-3xl font-bold">Schools</h1>
        <p className="mt-2 text-secondary">
          Build each catalogue in draft. Publish it when students can start using it.
        </p>
      </div>
      <form
        className="space-y-4 rounded-3xl border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            const title = name.trim();
            const id =
              title.toLowerCase() === YABA.name.toLowerCase()
                ? YABA.id
                : title
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '')
                    .slice(0, 30);
            const choices = schoolLevels(levels);
            if (
              !validSchool(id) ||
              id === UNN.id ||
              schools.some((s) => s.name.toLowerCase() === title.toLowerCase())
            )
              throw Error('Use a unique school and campus name.');
            if (
              !choices.length ||
              choices.some((l) => !['100L', '200L', '300L', '400L', ...YABA.levels].includes(l))
            )
              throw Error('Use 100L through 400L or ND1, ND2, HND1, HND2.');
            const ref = doc(db, 'schools', id);
            await runTransaction(db, async (tx) => {
              if ((await tx.get(ref)).exists()) throw Error('This school already exists.');
              tx.set(ref, { name: title, levels: choices, published: false });
            });
            setName('');
            setLevels(UNN.levels.join(', '));
          });
        }}
      >
        <h2 className="text-xl font-semibold">Add a school</h2>
        <label className="block text-sm">
          School and campus
          <input
            required
            maxLength={90}
            className="mt-2 block w-full rounded-xl border border-border bg-background p-3 text-base"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          Levels, separated by commas
          <input
            className="mt-2 block w-full rounded-xl border border-border bg-background p-3 text-base"
            value={levels}
            onChange={(e) => setLevels(e.target.value)}
          />
        </label>
        <button
          disabled={busy || state !== 'ready'}
          className="flex items-center gap-2 rounded-xl bg-primary px-4 py-3 font-medium text-white disabled:opacity-50"
        >
          <Plus size={18} /> Create draft
        </button>
      </form>
      {error && (
        <p role="alert" className="text-red-500">
          {error}
        </p>
      )}
      {schools.map((s) => (
        <div
          key={s.id}
          className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-card p-5"
        >
          <div className="flex-1">
            <h2 className="font-bold">{s.name}</h2>
            <p className="mt-1 text-sm text-secondary">
              {s.published ? 'Live' : 'Draft'} · {s.levels.join(' · ')}
            </p>
          </div>
          {adminSchool === s.id ? (
            <span className="text-sm font-semibold">Selected</span>
          ) : (
            <button
              onClick={() => selectAdminSchool(s.id)}
              className="rounded-xl border border-border px-4 py-2"
            >
              Open
            </button>
          )}
          {!s.published && (
            <button
              disabled={busy}
              onClick={() => act(() => publish(s))}
              className="rounded-xl bg-primary px-4 py-2 text-white"
            >
              Publish
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
