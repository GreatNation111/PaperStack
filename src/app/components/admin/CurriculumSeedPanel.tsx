import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Edit3,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { clearCourseDataCaches } from '@/hooks/useData';
import { userFacingError } from '@/utils/userFacingError';

interface DepartmentBreakdownItem {
  id: string;
  name: string;
  courseCount: number;
  verifiedUnitsCount?: number;
  unverifiedUnitsCount?: number;
}

interface ReviewReportItem {
  id: string;
  courseId: string;
  code: string;
  title: string;
  departmentId: string;
  department: string;
  programme: string | null;
  level: string | null;
  semester: string | null;
  option: string | null;
  extractedUnits: number | null;
  page: number | string | null;
  category:
    | 'units_unverified'
    | 'duplicate_or_conflict'
    | 'unresolved_department'
    | 'unresolved_level_or_semester'
    | 'missing_identity';
  flaggedField: string;
  reasons: string[];
  status: 'imported' | 'updated' | 'imported_without_units' | 'staged' | 'skipped';
}

interface SeedPreview {
  source: string;
  sourceRows: number;
  verifiedCourses: number;
  coursesWithVerifiedUnits?: number;
  coursesImportedWithoutUnits?: number;
  verifiedAssociations: number;
  reviewRows: number;
  stagedRows?: number;
  legacySessionCoursesToClean?: number;
  newCourses: number;
  newCoursesToCreate?: number;
  coursesToEnrich?: number;
  reusedCourses: number;
  newDepartments?: number;
  existingDepartments?: number;
  duplicateDepartmentsDetected?: Array<{
    canonicalId: string;
    canonicalName: string;
    docIds: string[];
    names: string[];
  }>;
  duplicateCoursesDetected?: Array<{
    code: string;
    docIds: string[];
    titles: string[];
  }>;
  newAssociations: number;
  preservedAssociations: number;
  categoryCounts?: Record<string, number>;
  departmentBreakdown?: DepartmentBreakdownItem[];
  reviewSample: Array<{ code: string; department: string; page: number | string | null; reasons: string[] }>;
  reviewReport?: ReviewReportItem[];
}

interface SeedResult {
  operationId: string;
  createdCourses: number;
  enrichedCourses?: number;
  reusedCourses: number;
  coursesImportedWithoutUnits?: number;
  migratedLegacySessionCourses?: number;
  createdDepartments?: number;
  createdCatalogCourses?: number;
  createdAssociations: number;
  preservedAssociations: number;
  stagedRows?: number;
  reviewRows: number;
  failedWrites: number;
}

const CATEGORY_LABELS: Record<string, { label: string; badgeClass: string }> = {
  units_unverified: {
    label: 'Unverified Units (Imported)',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  duplicate_or_conflict: {
    label: 'Duplicate / Scan Conflict',
    badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  },
  unresolved_department: {
    label: 'Unresolved Department',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  unresolved_level_or_semester: {
    label: 'Unresolved Level/Semester',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  missing_identity: {
    label: 'Missing Code/Title',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
};

const STATUS_BADGES: Record<string, { text: string; className: string }> = {
  imported: { text: 'Imported (Verified)', className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  updated: { text: 'Updated', className: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  imported_without_units: {
    text: 'Imported · Confirm Units in GPA',
    className: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  staged: { text: 'Staged for Admin Fix', className: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  skipped: { text: 'Skipped Duplicate', className: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30' },
};

export function CurriculumSeedPanel() {
  const [preview, setPreview] = useState<SeedPreview | null>(null);
  const [result, setResult] = useState<SeedResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const [showReviewReport, setShowReviewReport] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [editingItem, setEditingItem] = useState<ReviewReportItem | null>(null);
  const [editUnits, setEditUnits] = useState<string>('');
  const [editTitle, setEditTitle] = useState<string>('');
  const [editLevel, setEditLevel] = useState<string>('100L');
  const [editSemester, setEditSemester] = useState<'First' | 'Second'>('First');
  const [savingResolution, setSavingResolution] = useState(false);
  const [resolutionNotice, setResolutionNotice] = useState('');

  const callEndpoint = async (body: Record<string, unknown>) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Sign in as an administrator first.');
    const response = await fetch('/api/curriculum-seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error || 'Could not contact the curriculum service.');
    }
    return payload;
  };

  const loadPreview = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await callEndpoint({ action: 'preview' });
      setPreview(payload.preview || null);
    } catch (err: any) {
      setError(userFacingError(err, 'Could not load curriculum preview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPreview();
  }, []);

  const runSeed = async () => {
    if (seeding) return;
    setSeeding(true);
    setError('');
    setResult(null);
    setResolutionNotice('');
    try {
      const payload = await callEndpoint({ action: 'seed' });
      setResult(payload.result || null);
      clearCourseDataCaches();
      await loadPreview();
    } catch (err: any) {
      setError(userFacingError(err, 'Could not seed curriculum data.'));
    } finally {
      setSeeding(false);
    }
  };

  const openResolveModal = (item: ReviewReportItem) => {
    setEditingItem(item);
    setEditTitle(item.title || '');
    setEditUnits(item.extractedUnits && item.extractedUnits > 0 ? String(item.extractedUnits) : '');
    setEditLevel(item.level || '100L');
    setEditSemester(item.semester === 'Second' ? 'Second' : 'First');
    setResolutionNotice('');
  };

  const handleSaveResolution = async () => {
    if (!editingItem || savingResolution) return;
    setSavingResolution(true);
    setError('');
    try {
      const payload = await callEndpoint({
        action: 'resolve_item',
        code: editingItem.code,
        title: editTitle.trim() || editingItem.title,
        departmentId: editingItem.departmentId || 'industrial_tech',
        level: editLevel,
        semester: editSemester,
        units: editUnits.trim() ? Number(editUnits) : null,
      });
      if (payload.preview) setPreview(payload.preview);
      clearCourseDataCaches();
      setResolutionNotice(
        `Saved ${editingItem.code} (${editUnits.trim() ? `${editUnits} units verified` : 'metadata updated'}) to the permanent catalogue.`
      );
      setEditingItem(null);
    } catch (err: any) {
      setError(userFacingError(err, 'Could not save course resolution.'));
    } finally {
      setSavingResolution(false);
    }
  };

  const filteredReportItems = useMemo(() => {
    const items = preview?.reviewReport || [];
    return items.filter(item => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (reportSearch.trim()) {
        const q = reportSearch.trim().toLowerCase();
        const hay = `${item.code} ${item.title} ${item.department} ${item.reasons.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [preview?.reviewReport, selectedCategory, reportSearch]);

  const hasPendingWork = Boolean(
    preview &&
      (preview.newCourses > 0 ||
        (preview.newDepartments || 0) > 0 ||
        (preview.legacySessionCoursesToClean || 0) > 0)
  );

  return (
    <section className="mb-6 rounded-2xl border border-[#2A2A2F] bg-[#1A1A1F] p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#818CF8]">
            <Database className="h-4 w-4" />
            Curriculum Catalogue & Safe Seeder
          </div>
          <h2 className="mt-1 text-lg font-semibold text-[#E5E5E5]">
            Sync permanent curriculum courses across all 10 departments
          </h2>
          <p className="mt-1 text-xs text-[#AAA] max-w-3xl">
            Creates and updates permanent curriculum courses without tying them to a single academic session. Courses with unverified OCR credit units are still imported for Past Questions, Course Management, and Timetables, while prompting students to confirm units in the GPA Calculator.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadPreview()}
            disabled={loading || seeding}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#333] px-3.5 text-xs font-semibold text-[#DDD] hover:border-[#4F46E5] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Refresh preview
          </button>
          <button
            type="button"
            onClick={() => setShowReviewReport(prev => !prev)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#333] bg-[#0F1115] px-3.5 text-xs font-semibold text-[#DDD] hover:border-[#4F46E5]"
          >
            <Filter className="h-4 w-4 text-[#818CF8]" />
            {showReviewReport ? 'Hide Review Report' : `Review Report (${preview?.reviewRows ?? 0})`}
            {showReviewReport ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void runSeed()}
            disabled={loading || seeding || !hasPendingWork}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#4F46E5] px-4 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-50"
          >
            {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
            {preview && !hasPendingWork ? 'All Courses Synced' : 'Seed & Reconcile Courses'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {resolutionNotice && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{resolutionNotice}</span>
        </div>
      )}

      {preview && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888]">Valid Offerings</div>
              <div className="mt-1 text-xl font-bold text-[#E5E5E5]">{preview.verifiedCourses}</div>
              <div className="text-xs text-[#888]">
                {preview.coursesWithVerifiedUnits ?? preview.verifiedCourses} verified units ·{' '}
                {preview.coursesImportedWithoutUnits ?? 0} unit-confirm
              </div>
            </div>
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888]">Ready to Sync</div>
              <div className="mt-1 text-xl font-bold text-[#22C55E]">{preview.newCourses}</div>
              <div className="text-xs text-[#888]">
                {preview.newCoursesToCreate ?? preview.newCourses} new · {preview.coursesToEnrich ?? 0} to enrich
              </div>
            </div>
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888]">Already in DB</div>
              <div className="mt-1 text-xl font-bold text-[#E5E5E5]">{preview.reusedCourses}</div>
              <div className="text-xs text-[#888]">Existing courses & papers kept</div>
            </div>
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888]">Session Migration</div>
              <div className="mt-1 text-xl font-bold text-[#38BDF8]">{preview.legacySessionCoursesToClean ?? 0}</div>
              <div className="text-xs text-[#888]">Legacy course sessions to clean</div>
            </div>
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888]">Flagged / Staged</div>
              <div className="mt-1 text-xl font-bold text-[#F59E0B]">{preview.reviewRows}</div>
              <div className="text-xs text-[#888]">
                {preview.categoryCounts?.units_unverified ?? 0} unverified units · {preview.stagedRows ?? 0} staged
              </div>
            </div>
          </div>

          {((preview.duplicateDepartmentsDetected?.length || 0) > 0 ||
            (preview.duplicateCoursesDetected?.length || 0) > 0) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1.5">
              <div className="font-bold uppercase tracking-wider text-amber-300">
                Canonical Deduplication Safeguard Report
              </div>
              {(preview.duplicateDepartmentsDetected?.length || 0) > 0 && (
                <p>
                  • Detected {preview.duplicateDepartmentsDetected!.length} canonical department(s) with multiple existing records (
                  {preview.duplicateDepartmentsDetected!
                    .map(d => `${d.canonicalName}: [${d.names.join(', ')}]`)
                    .join('; ')}
                  ). Seeding reuses the canonical department record without creating new duplicates.
                </p>
              )}
              {(preview.duplicateCoursesDetected?.length || 0) > 0 && (
                <p>
                  • Detected {preview.duplicateCoursesDetected!.length} course code(s) with multiple existing docs. Seeding consolidates shared courses into a single canonical course identity.
                </p>
              )}
            </div>
          )}

          {preview.departmentBreakdown && preview.departmentBreakdown.length > 0 && (
            <div className="rounded-xl border border-[#2A2A2F] bg-[#0F1115] p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#888] mb-2">
                Courses by Department (Verified Units + Imported Without Units)
              </div>
              <div className="flex flex-wrap gap-2">
                {preview.departmentBreakdown.map(dept => (
                  <span
                    key={dept.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2A2F] bg-[#1A1A1F] px-2.5 py-1 text-xs text-[#DDD]"
                  >
                    <span>{dept.name}</span>
                    <span className="rounded bg-[#4F46E5]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#818CF8]">
                      {dept.courseCount}
                    </span>
                    {typeof dept.unverifiedUnitsCount === 'number' && dept.unverifiedUnitsCount > 0 && (
                      <span
                        className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                        title="Courses imported without verified credit units (students confirm units in GPA calculator)"
                      >
                        {dept.unverifiedUnitsCount} unit-review
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Sync complete: {result.createdCourses} new courses added, {result.enrichedCourses ?? 0} courses enriched,{' '}
            {result.reusedCourses} existing courses preserved
            {result.migratedLegacySessionCourses
              ? `, ${result.migratedLegacySessionCourses} legacy course session tags cleaned`
              : ''}
            {result.coursesImportedWithoutUnits
              ? `, ${result.coursesImportedWithoutUnits} courses imported with unverified units`
              : ''}
            .
          </span>
        </div>
      )}

      {showReviewReport && preview && (
        <div className="mt-5 rounded-2xl border border-[#2A2A2F] bg-[#0F1115] p-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#E5E5E5]">
                Curriculum Validation, Staging & Field-Level Review Report
              </h3>
              <p className="text-xs text-[#999] mt-0.5">
                Courses with valid code, title, department, level, and semester are already imported into the live catalogue even when their OCR units need confirmation. Click <strong>Verify / Edit</strong> on any row to set verified units or resolve staged records.
              </p>
            </div>
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-[#777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reportSearch}
                onChange={e => setReportSearch(e.target.value)}
                placeholder="Search code, title, dept..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#1A1A1F] border border-[#2A2A2F] text-xs text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { key: 'all', label: `All Flagged (${preview.reviewReport?.length ?? 0})` },
              {
                key: 'units_unverified',
                label: `Unverified Units (${preview.categoryCounts?.units_unverified ?? 0})`,
              },
              {
                key: 'duplicate_or_conflict',
                label: `Duplicates / Scan Conflicts (${preview.categoryCounts?.duplicate_or_conflict ?? 0})`,
              },
              {
                key: 'unresolved_department',
                label: `Unresolved Dept (${preview.categoryCounts?.unresolved_department ?? 0})`,
              },
              {
                key: 'unresolved_level_or_semester',
                label: `Unresolved Level/Sem (${preview.categoryCounts?.unresolved_level_or_semester ?? 0})`,
              },
              {
                key: 'missing_identity',
                label: `Missing Code/Title (${preview.categoryCounts?.missing_identity ?? 0})`,
              },
            ].map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedCategory(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  selectedCategory === tab.key
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-[#1A1A1F] text-[#AAA] border-[#2A2A2F] hover:text-[#E5E5E5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {editingItem && (
            <div className="rounded-xl border border-[#4F46E5]/40 bg-[#1A1A1F] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#818CF8]">
                  Resolve & Persist Canonical Course Record: {editingItem.code}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="text-xs text-[#999] hover:text-white"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[#AAA] mb-1">Course Title</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0F1115] border border-[#333] text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#AAA] mb-1">Verified Credit Units</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    placeholder="e.g. 2 or 3"
                    value={editUnits}
                    onChange={e => setEditUnits(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#0F1115] border border-[#333] text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#AAA] mb-1">Level</label>
                    <select
                      value={editLevel}
                      onChange={e => setEditLevel(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg bg-[#0F1115] border border-[#333] text-xs text-white"
                    >
                      <option value="100L">100L</option>
                      <option value="200L">200L</option>
                      <option value="300L">300L</option>
                      <option value="400L">400L</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#AAA] mb-1">Semester</label>
                    <select
                      value={editSemester}
                      onChange={e => setEditSemester(e.target.value === 'Second' ? 'Second' : 'First')}
                      className="w-full h-9 px-2 rounded-lg bg-[#0F1115] border border-[#333] text-xs text-white"
                    >
                      <option value="First">First</option>
                      <option value="Second">Second</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#888]">
                  Department: {editingItem.department} · PDF Page {editingItem.page ?? 'N/A'} · Extracted units:{' '}
                  {editingItem.extractedUnits ?? 'None'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSaveResolution()}
                  disabled={savingResolution}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-50"
                >
                  {savingResolution && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Verified Correction
                </button>
              </div>
            </div>
          )}

          <div className="max-h-96 overflow-y-auto divide-y divide-[#2A2A2F] rounded-xl border border-[#2A2A2F]">
            {filteredReportItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#777]">No review items match this filter.</div>
            ) : (
              filteredReportItems.slice(0, 120).map(item => {
                const catInfo = CATEGORY_LABELS[item.category] || {
                  label: item.category,
                  badgeClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
                };
                const statusInfo = STATUS_BADGES[item.status] || {
                  text: item.status,
                  className: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
                };
                return (
                  <div
                    key={item.id}
                    className="p-3 bg-[#141418] hover:bg-[#1C1C22] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#818CF8]">{item.code}</span>
                        <span className="text-xs font-medium text-[#E5E5E5]">{item.title}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${catInfo.badgeClass}`}>
                          {catInfo.label}
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded border font-medium ${statusInfo.className}`}>
                          {statusInfo.text}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#999] flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Dept: {item.department}</span>
                        {item.programme && <span>Programme: {item.programme}</span>}
                        {item.option && <span>Option: {item.option}</span>}
                        <span>
                          Level/Sem: {item.level || '—'} · {item.semester || '—'}
                        </span>
                        <span>
                          Extracted Units: <strong>{item.extractedUnits ?? 'Blank'}</strong>
                        </span>
                        <span>Source Page: {item.page ?? '—'}</span>
                      </div>
                      <div className="text-[11px] text-amber-300/90">
                        Flagged field: <strong>{item.flaggedField}</strong> — {item.reasons.join(', ')}
                      </div>
                    </div>
                    {item.status !== 'skipped' && (
                      <button
                        type="button"
                        onClick={() => openResolveModal(item)}
                        className="shrink-0 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#333] bg-[#1A1A1F] px-3 text-xs font-medium text-[#DDD] hover:border-[#4F46E5] hover:text-white"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#818CF8]" />
                        Verify / Edit
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
