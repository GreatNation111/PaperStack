import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import { clearCourseDataCaches } from '@/hooks/useData';

type DepartmentBreakdownItem = {
  id: string;
  name: string;
  courseCount: number;
};

type Preview = {
  source: string;
  sourceRows: number;
  verifiedCourses: number;
  verifiedAssociations: number;
  reviewRows: number;
  newCourses: number;
  newCoursesToCreate?: number;
  coursesToEnrich?: number;
  reusedCourses: number;
  newDepartments?: number;
  existingDepartments?: number;
  newAssociations: number;
  preservedAssociations: number;
  departmentBreakdown?: DepartmentBreakdownItem[];
  reviewSample: Array<{ code: string; department: string; page: string | number | null; reasons: string[] }>;
};

type Result = {
  operationId: string;
  createdCourses: number;
  enrichedCourses?: number;
  reusedCourses: number;
  createdDepartments?: number;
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
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* handled below */
  }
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
      clearCourseDataCaches();
      const refreshed = await callSeed(user, 'preview');
      setPreview(refreshed.preview as Preview);
    } catch (cause: any) {
      setError(cause?.message || 'Could not seed the verified curriculum records.');
    } finally {
      setBusy(null);
    }
  };

  const actionableCount =
    (preview?.newCourses ?? 0) + (preview?.newDepartments ?? 0) + (preview?.newAssociations ?? 0);

  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-sky-500/20 bg-sky-500/[0.045]">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#E5E5E5]">Seed verified curriculum into Live Courses</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#999]">
              Seeds clean 100L–400L courses and departments directly into your live <b>Courses</b> and <b>Departments</b> database so they appear in Courses Management, the Admin Dashboard, and Student Explore.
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

      {error && (
        <p className="mx-4 mb-4 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300">
          {error}
        </p>
      )}

      {preview && (
        <div className="border-t border-sky-500/15 p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['New live courses to add', preview.newCoursesToCreate ?? preview.newCourses],
              ['Existing courses to enrich', preview.coursesToEnrich ?? 0],
              ['Already in live database', preview.reusedCourses],
              [
                'Departments covered',
                `${(preview.existingDepartments ?? 0) + (preview.newDepartments ?? 0)}${
                  preview.newDepartments ? ` (+${preview.newDepartments} new)` : ''
                }`,
              ],
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-lg border border-[#333] bg-[#101217] px-3 py-2.5">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#777]">{label}</span>
                <strong className="mt-1 block text-lg text-[#E5E5E5]">{count}</strong>
              </div>
            ))}
          </div>

          {preview.departmentBreakdown && preview.departmentBreakdown.length > 0 && (
            <div className="mt-3 rounded-lg border border-[#2A2E37] bg-[#101217]/80 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#888]">
                Clean curriculum courses by department ({preview.verifiedCourses} unique course offerings · {preview.verifiedAssociations} department links)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.departmentBreakdown.map(dept => (
                  <span
                    key={dept.id}
                    className="rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-200"
                  >
                    {dept.name}: {dept.courseCount}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 flex gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-relaxed text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>{preview.reviewRows}</strong> source rows had OCR unit conflicts or duplicate scan flags and are safely skipped so only clean records are added.
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8DA3B8]">
              <ShieldCheck className="h-4 w-4 text-sky-400" /> Writes directly to your live Courses &amp; Departments database without overwriting existing past question papers.
            </span>
            <button
              type="button"
              onClick={() => void seed()}
              disabled={busy !== null || actionableCount === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 text-xs font-black text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'seed' && <Loader2 className="h-4 w-4 animate-spin" />}
              {actionableCount === 0
                ? 'All 630 curriculum courses are in your live database'
                : `Confirm & seed ${preview.newCoursesToCreate ?? preview.newCourses} new courses`}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="mx-4 mb-4 flex gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] p-3 text-xs leading-relaxed text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Seed completed! Added <strong>{result.createdCourses}</strong> new live courses
            {result.enrichedCourses ? `, enriched ${result.enrichedCourses} existing courses,` : ''}
            {result.createdDepartments ? ` and added ${result.createdDepartments} missing departments` : ''} to your database. Your Courses Management list and Admin Dashboard counts have been updated.
          </span>
        </div>
      )}
    </section>
  );
}
