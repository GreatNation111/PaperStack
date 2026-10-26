import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';

type Preview = {
  source: string;
  sourceRows: number;
  verifiedCourses: number;
  verifiedAssociations: number;
  reviewRows: number;
  newCourses: number;
  reusedCourses: number;
  newAssociations: number;
  preservedAssociations: number;
  reviewSample: Array<{ code: string; department: string; page: string | number | null; reasons: string[] }>;
};

type Result = {
  operationId: string;
  createdCourses: number;
  reusedCourses: number;
  createdAssociations: number;
  preservedAssociations: number;
  reviewRows: number;
};

async function callSeed(user: NonNullable<ReturnType<typeof useAuth>['user']>, action: 'preview' | 'seed') {
  const token = await user.getIdToken();
  const response = await fetch('/api/curriculum-seed', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  const text = await response.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* handled below */ }
  if (!response.ok) throw new Error(body?.error || 'Could not contact the secure curriculum service.');
  return body;
}

export function CurriculumSeedPanel() {
  const { user } = useAuth();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<'preview' | 'seed' | null>(null);
  const [error, setError] = useState('');

  const loadPreview = async () => {
    if (!user || busy) return;
    setBusy('preview');
    setError('');
    setResult(null);
    try {
      const body = await callSeed(user, 'preview');
      setPreview(body.preview as Preview);
    } catch (cause: any) {
      setError(cause?.message || 'Could not prepare the curriculum preview.');
    } finally {
      setBusy(null);
    }
  };

  const seed = async () => {
    if (!user || busy || !preview) return;
    setBusy('seed');
    setError('');
    try {
      const body = await callSeed(user, 'seed');
      setResult(body.result as Result);
      await loadPreview();
    } catch (cause: any) {
      setError(cause?.message || 'Could not seed the verified curriculum records.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-sky-500/20 bg-sky-500/[0.045]">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#E5E5E5]">Seed verified curriculum</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#999]">
              Review the proposed catalogue changes first. Only records that passed the validation gate are written; OCR conflicts stay out for review.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadPreview()}
          disabled={busy !== null}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-400/30 px-3 text-xs font-bold text-sky-200 transition hover:bg-sky-500/10 disabled:opacity-50"
        >
          {busy === 'preview' && <Loader2 className="h-4 w-4 animate-spin" />}
          {preview ? 'Refresh preview' : 'Seed Data'}
        </button>
      </div>

      {error && <p className="mx-4 mb-4 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">{error}</p>}

      {preview && (
        <div className="border-t border-sky-500/15 p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Create courses', preview.newCourses],
              ['Reuse courses', preview.reusedCourses],
              ['Add associations', preview.newAssociations],
              ['Keep associations', preview.preservedAssociations],
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-lg border border-[#333] bg-[#101217] px-3 py-2.5">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#777]">{label}</span>
                <strong className="mt-1 block text-lg text-[#E5E5E5]">{count}</strong>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-relaxed text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span><strong>{preview.reviewRows}</strong> source rows need human review and will not be seeded. This includes unclear units and source-total conflicts.</span>
          </div>
          {preview.reviewSample.length > 0 && (
            <p className="mt-2 text-[11px] text-[#888]">Examples: {preview.reviewSample.slice(0, 3).map(item => `${item.code} (${item.department}, p. ${item.page ?? 'unknown'})`).join(' · ')}</p>
          )}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8DA3B8]"><ShieldCheck className="h-4 w-4 text-sky-400" /> Server-authorized, additive, and safe to retry.</span>
            <button
              type="button"
              onClick={() => void seed()}
              disabled={busy !== null || (preview.newCourses === 0 && preview.newAssociations === 0)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 text-xs font-black text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'seed' && <Loader2 className="h-4 w-4 animate-spin" />}
              {preview.newCourses === 0 && preview.newAssociations === 0 ? 'Everything is already seeded' : 'Confirm and seed verified records'}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="mx-4 mb-4 flex gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] p-3 text-xs leading-relaxed text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>Seed completed: {result.createdCourses} courses and {result.createdAssociations} associations were added. Existing records were preserved. Reference: {result.operationId}.</span>
        </div>
      )}
    </section>
  );
}
