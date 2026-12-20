import { adminSchool,currentLevels } from '@/lib/currentSchool';
import { campusPath } from '@/lib/currentSchool';
import { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  HelpCircle,
  Loader2,
  Pencil,
  Play,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
  BookOpen,
} from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { userFacingError } from '@/utils/userFacingError';
import { useAllCourses, useDepartments, RepeatedQuestionsData, RepeatedQuestion } from '@/hooks/useData';
import {
  deleteRepeatedQuestionGroup,
  publishRepeatedQuestionGroup,
  refreshCourseSummary,
  saveRepeatedQuestionGroup,
  syncPublishedCourseSummaries,
  unpublishRepeatedQuestionGroup,
  updateRepeatedQuestionGroup,
  useAdminPaperExtractions,
  useAdminRepeatedQuestionGroups,
  useAdminRepeatedQuestionJobs,
} from '@/hooks/useRepeatedQuestionsData';
import {
  formatAppearanceCount,
  sourcePaperHref,
  type RepeatClassification,
  type RepeatedQuestionGroup,
} from '@/utils/repeatedQuestions';

type AdminTab = 'review' | 'jobs' | 'manual';

const EMPTY_ITEM: RepeatedQuestion = {
  courseCode: '',
  questions: '',
  updatedAt: null,
};

function serializeItem(item: RepeatedQuestion) {
  const payload: Record<string, unknown> = {
    courseCode: (item.courseCode || '').trim(),
    questions: (item.questions || '').trim(),
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : (item.updatedAt || new Date().toISOString()),
  };
  if (item.courseId) payload.courseId = item.courseId;
  return payload;
}

async function adminFetch(url: string, init?: RequestInit) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in as admin first.');
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Request failed.');
  return payload;
}

export function RepeatedQuestionsManagement() {
  const [tab, setTab] = useState<AdminTab>('review');

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-32">
      <div className="bg-card border border-border p-6 lg:p-8 rounded-[2rem] shadow-sm">
        <h1 className="text-3xl font-black text-foreground tracking-tight mb-1">Repeated Questions</h1>
        <p className="text-secondary text-xs font-bold uppercase tracking-widest opacity-60">
          Review AI detections, run analysis jobs, then publish only what you verify
        </p>
        <div className="mt-5 flex gap-2 overflow-x-auto">
          {([
            ['review', 'Review queue'],
            ['jobs', 'AI analysis'],
            ['manual', 'Manual curator'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-10 px-4 rounded-xl text-[11px] font-bold uppercase tracking-widest ${
                tab === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-secondary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'review' && <ReviewQueue />}
      {tab === 'jobs' && <AnalysisJobs />}
      {tab === 'manual' && <ManualCurator />}
    </div>
  );
}

function ReviewQueue() {
  const { courses } = useAllCourses();
  const [status, setStatus] = useState<RepeatedQuestionGroup['status'] | 'all'>('pending');
  const { groups, loading } = useAdminRepeatedQuestionGroups();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<RepeatedQuestionGroup | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups.filter((group) => {
      if (status !== 'all' && group.status !== status) return false;
      if (!q) return true;
      return [group.courseCode, group.courseTitle, group.canonicalText].some((value) =>
        String(value || '').toLowerCase().includes(q)
      );
    });
  }, [groups, query, status]);

  const relatedFor = (group: RepeatedQuestionGroup) =>
    groups.filter(
      (item) =>
        (item.courseId && group.courseId && item.courseId === group.courseId) ||
        (item.courseCode &&
          group.courseCode &&
          item.courseCode.trim().toUpperCase() === group.courseCode.trim().toUpperCase() &&
          (!group.departmentId || !item.departmentId || item.departmentId === group.departmentId))
    );

  const enrichGroupWithCatalog = (group: RepeatedQuestionGroup): RepeatedQuestionGroup => {
    const matchedCourse =
      courses.find((c) => c.id === group.courseId) ||
      courses.find(
        (c) =>
          c.code?.trim().toUpperCase() === group.courseCode?.trim().toUpperCase() &&
          (!group.departmentId || c.departmentId === group.departmentId || c.departmentIds?.includes(group.departmentId))
      );
    if (!matchedCourse) return group;
    const deptIds = [
      ...new Set(
        [...(group.departmentIds || []), group.departmentId, matchedCourse.departmentId, ...(matchedCourse.departmentIds || [])].filter(
          Boolean
        ) as string[]
      ),
    ];
    return {
      ...group,
      courseId: group.courseId || matchedCourse.id,
      courseTitle: group.courseTitle || matchedCourse.title,
      departmentId: group.departmentId || matchedCourse.departmentId,
      departmentIds: deptIds,
      level: group.level || matchedCourse.level,
      option: group.option ?? matchedCourse.option ?? null,
    };
  };

  useEffect(() => {
    if (loading || groups.length === 0) return;
    const enriched = groups.map(enrichGroupWithCatalog);
    syncPublishedCourseSummaries(enriched).catch(() => undefined);
  }, [loading, groups.length, courses.length]);

  const notify = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(null), 3500);
  };

  const handlePublish = async (group: RepeatedQuestionGroup) => {
    setBusyId(group.id);
    try {
      const enriched = enrichGroupWithCatalog(group);
      const related = relatedFor(enriched).map(enrichGroupWithCatalog);
      await publishRepeatedQuestionGroup(enriched, related);
      notify(`${group.courseCode} group published.`);
    } catch (error: any) {
      notify(userFacingError(error, 'Could not publish this group.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (group: RepeatedQuestionGroup) => {
    setBusyId(group.id);
    try {
      const enriched = enrichGroupWithCatalog(group);
      const related = relatedFor(enriched).map(enrichGroupWithCatalog);
      await unpublishRepeatedQuestionGroup(enriched, related);
      notify('Group rejected. Students will not see it.');
    } catch (error: any) {
      notify(userFacingError(error, 'Could not reject this group.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      await updateRepeatedQuestionGroup(editing.id, {
        canonicalText: editing.canonicalText,
        classification: editing.classification,
        courseCode: editing.courseCode,
        level: editing.level,
        option: editing.option,
      });
      const enriched = enrichGroupWithCatalog(editing);
      const related = relatedFor(enriched).map((item) =>
        item.id === enriched.id ? enriched : enrichGroupWithCatalog(item)
      );
      if (enriched.courseId) {
        await refreshCourseSummary({
          courseId: enriched.courseId,
          courseCode: enriched.courseCode,
          courseTitle: enriched.courseTitle,
          departmentId: enriched.departmentId,
          departmentIds: enriched.departmentIds,
          level: enriched.level,
          option: enriched.option,
          groups: related,
        });
      }
      setEditing(null);
      notify('Group updated.');
    } catch (error: any) {
      notify(userFacingError(error, 'Could not save edits.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleMerge = async () => {
    if (selectedIds.length !== 2) return;
    const [first, second] = selectedIds.map((id) => groups.find((group) => group.id === id)).filter(Boolean) as RepeatedQuestionGroup[];
    if (!first || !second) return;
    if (first.courseId !== second.courseId) {
      notify('Only merge groups from the same course.');
      return;
    }
    setBusyId(first.id);
    try {
      const appearances = [...(first.appearances || []), ...(second.appearances || [])];
      await updateRepeatedQuestionGroup(first.id, {
        appearances,
        appearanceCount: appearances.length,
        years: [...new Set([...(first.years || []), ...(second.years || [])])],
        semesters: [...new Set([...(first.semesters || []), ...(second.semesters || [])])],
        examTypes: [...new Set([...(first.examTypes || []), ...(second.examTypes || [])])],
      } as Partial<RepeatedQuestionGroup>);
      await deleteRepeatedQuestionGroup(second.id);
      setSelectedIds([]);
      notify('Groups merged. Review the surviving group before publishing.');
    } catch (error: any) {
      notify(userFacingError(error, 'Could not merge groups.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-2xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search course or question text"
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-muted/40 outline-none text-sm font-medium"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {(['pending', 'published', 'rejected', 'all'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={`h-10 px-3 rounded-xl text-[11px] font-bold uppercase tracking-widest ${
                status === value ? 'bg-primary text-primary-foreground' : 'bg-muted text-secondary'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleMerge}
          disabled={selectedIds.length !== 2}
          className="h-10 px-4 rounded-xl text-[11px] font-bold uppercase tracking-widest bg-muted disabled:opacity-40"
        >
          Merge selected
        </button>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-primary/5 text-xs font-bold text-primary">{message}</div>
      )}

      {loading ? (
        <div className="py-20 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center border border-dashed border-border rounded-[2rem]">
          <HelpCircle className="w-10 h-10 mx-auto text-secondary/30 mb-3" />
          <p className="text-sm font-bold text-secondary">No groups in this queue</p>
          <p className="text-xs text-secondary/70 mt-1">Run an analysis job, then review detections here. Nothing is student-visible until you publish.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((group) => {
            const course = courses.find((item) => item.id === group.courseId);
            const selected = selectedIds.includes(group.id);
            return (
              <div key={group.id} className={`bg-card border rounded-2xl p-5 ${selected ? 'border-primary' : 'border-border'}`}>
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <label className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        setSelectedIds((current) =>
                          current.includes(group.id) ? current.filter((id) => id !== group.id) : [...current, group.id]
                        )
                      }
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="text-lg font-black text-foreground">{group.courseCode}</span>
                        <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full ${
                          group.classification === 'exact' ? 'bg-emerald-500/10 text-emerald-700' : 'bg-amber-500/10 text-amber-700'
                        }`}>
                          {group.classification}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full bg-muted text-secondary">
                          {group.status}
                        </span>
                        <span className="text-[11px] font-bold text-secondary">{formatAppearanceCount(group.appearanceCount)}</span>
                      </div>
                      <p className="text-sm font-medium text-foreground leading-relaxed whitespace-pre-wrap">
                        {group.canonicalText}
                      </p>
                      <p className="mt-2 text-[11px] font-semibold text-secondary">
                        {course?.title || group.courseTitle || 'Unknown course'}
                        {group.years.length ? ` · ${group.years.join(', ')}` : ''}
                        {typeof group.confidence === 'number' ? ` · confidence ${(group.confidence * 100).toFixed(0)}%` : ''}
                      </p>
                      <div className="mt-3 space-y-2">
                        {group.appearances.map((appearance, index) => {
                          const href = sourcePaperHref(appearance.pdfUrl, appearance.pageNumber);
                          return (
                            <div key={`${appearance.paperId}-${index}`} className="text-xs bg-muted/40 rounded-xl px-3 py-2 flex items-center justify-between gap-3">
                              <span className="min-w-0 truncate">
                                {appearance.academicYear || 'Year?'} · {appearance.semester || 'Semester?'} · {appearance.examType || 'Paper'} · {appearance.questionNumber || 'Q?'}
                                {appearance.pageNumber ? ` · p.${appearance.pageNumber}` : ''}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                {group.appearances.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const remaining = group.appearances.filter((_, i) => i !== index);
                                      const detached = group.appearances[index];
                                      await updateRepeatedQuestionGroup(group.id, {
                                        appearances: remaining,
                                        appearanceCount: remaining.length,
                                      } as Partial<RepeatedQuestionGroup>);
                                      await saveRepeatedQuestionGroup({
                                        ...group,
                                        id: '',
                                        status: 'pending',
                                        appearances: [detached],
                                        appearanceCount: 1,
                                        years: detached.academicYear ? [detached.academicYear] : [],
                                        canonicalText: detached.questionText || group.canonicalText,
                                        source: 'manual',
                                      });
                                      notify('Appearance detached into a new pending group.');
                                    }}
                                    className="font-bold text-secondary"
                                  >
                                    Split
                                  </button>
                                )}
                                {href && (
                                  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-primary">
                                    PDF <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </label>
                  <div className="flex lg:flex-col gap-2 shrink-0">
                    <button type="button" onClick={() => setEditing(group)} className="h-10 px-3 rounded-xl bg-muted text-[11px] font-bold uppercase tracking-widest inline-flex items-center gap-2">
                      <Pencil className="w-4 h-4" /> Edit
                    </button>
                    {group.status !== 'published' && (
                      <button type="button" disabled={busyId === group.id} onClick={() => handlePublish(group)} className="h-10 px-3 rounded-xl bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-widest">
                        Publish
                      </button>
                    )}
                    {group.status !== 'rejected' && (
                      <button type="button" disabled={busyId === group.id} onClick={() => handleReject(group)} className="h-10 px-3 rounded-xl bg-red-500/10 text-red-600 text-[11px] font-bold uppercase tracking-widest">
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-lg bg-card rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">Edit group</h3>
              <button type="button" onClick={() => setEditing(null)}><X className="w-5 h-5" /></button>
            </div>
            <input
              value={editing.courseCode}
              onChange={(event) => setEditing({ ...editing, courseCode: event.target.value.toUpperCase() })}
              className="w-full h-11 px-4 rounded-xl bg-muted/40 text-sm font-bold"
            />
            <select
              value={editing.classification}
              onChange={(event) => setEditing({ ...editing, classification: event.target.value as RepeatClassification })}
              className="w-full h-11 px-4 rounded-xl bg-muted/40 text-sm font-bold"
            >
              <option value="exact">Exact repeat</option>
              <option value="near">Near repeat</option>
            </select>
            <textarea
              rows={8}
              value={editing.canonicalText}
              onChange={(event) => setEditing({ ...editing, canonicalText: event.target.value })}
              className="w-full p-4 rounded-xl bg-muted/40 text-sm font-medium"
            />
            <button type="button" onClick={handleSaveEdit} className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-bold text-xs uppercase tracking-widest">
              Save changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AnalysisJobs() {
  const { departments } = useDepartments();
  const { courses } = useAllCourses();
  const { jobs, loading } = useAdminRepeatedQuestionJobs();
  const { records: failedRecords } = useAdminPaperExtractions(true);
  const [departmentId, setDepartmentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [level, setLevel] = useState('');
  const [force, setForce] = useState(false);
  const [ai, setAi] = useState<{ configured?: boolean; extractionModel?: string; provider?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    adminFetch(`/api/repeated-questions?school=${adminSchool}`)
      .then((payload) => setAi(payload.ai))
      .catch(() => setAi({ configured: false }));
  }, []);

  const courseOptions = useMemo(
    () => courses.filter((course) => !departmentId || course.departmentId === departmentId || course.departmentIds?.includes(departmentId)),
    [courses, departmentId]
  );

  const notify = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(null), 5000);
  };

  const startJob = async () => {
    setBusy(true);
    try {
      const payload = await adminFetch(`/api/repeated-questions?school=${adminSchool}`, {
        method: 'POST',
        body: JSON.stringify({
          force,
          scope: {
            all: !departmentId && !courseId,
            departmentId: departmentId || undefined,
            courseId: courseId || undefined,
            level: level || undefined,
          },
        }),
      });
      notify(`Queued ${payload.job?.progress?.papersTotal || 0} papers. GitHub Actions extracts them. If a run already finished, start a new one: Actions → Repeated questions worker → Run workflow.`);
    } catch (error: any) {
      notify(userFacingError(error, 'Could not start analysis.'));
    } finally {
      setBusy(false);
    }
  };

  const processNext = async (jobId?: string) => {
    setBusy(true);
    try {
      const payload = await adminFetch(`/api/repeated-questions?action=process&school=${adminSchool}`, {
        method: 'POST',
        body: JSON.stringify(jobId ? { jobId } : {}),
      });
      if (payload.deferred) {
        notify('This button does not extract PDFs. GitHub Actions does. Open Actions → Repeated questions worker → Run workflow.');
      } else {
        notify(
          payload.message
          || payload.error
          || (payload.completed ? 'Job completed.' : `Processed ${payload.processed}/${payload.total}.`)
        );
      }
    } catch (error: any) {
      notify(userFacingError(error, 'Could not process the next paper.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border p-5 ${ai?.configured ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/20 bg-amber-500/5'}`}>
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 mt-0.5" />
          <div>
            <h3 className="text-sm font-black">{ai?.configured ? 'Gemini is connected' : 'Gemini API key required'}</h3>
            <p className="text-xs text-secondary mt-1 leading-relaxed">
              {ai?.configured
                ? `Extraction model: ${ai.extractionModel}. Start analysis only queues papers. Then run GitHub Actions → Repeated questions worker. A run that finished before you queued a job will show complete with nothing processed.`
                : 'Add GEMINI_API_KEY to GitHub Actions and Vercel. Analysis stays in review until you publish groups.'}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="h-12 px-4 rounded-xl bg-muted/40 text-sm font-bold">
          <option value="">All departments</option>
          {departments.map((dept) => (
            <option key={dept.id} value={dept.id}>{dept.name}</option>
          ))}
        </select>
        <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className="h-12 px-4 rounded-xl bg-muted/40 text-sm font-bold">
          <option value="">All courses in scope</option>
          {courseOptions.map((course) => (
            <option key={course.id} value={course.id}>{course.code} · {course.title}</option>
          ))}
        </select>
        <select value={level} onChange={(event) => setLevel(event.target.value)} className="h-12 px-4 rounded-xl bg-muted/40 text-sm font-bold">
          <option value="">All levels</option>
          {currentLevels().map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
        <label className="h-12 px-4 rounded-xl bg-muted/40 text-sm font-bold flex items-center gap-2">
          <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />
          Reprocess existing
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={startJob} className="h-12 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Start analysis
        </button>
        <button type="button" disabled={busy} onClick={() => processNext()} className="h-12 px-5 rounded-xl bg-muted text-xs font-bold uppercase tracking-widest">
          How to extract
        </button>
      </div>

      {message && <div className="p-3 rounded-xl bg-primary/5 text-xs font-bold text-primary">{message}</div>}

      <div className="space-y-3">
        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-secondary">No analysis jobs yet.</p>
        ) : jobs.map((job) => {
          const total = job.progress?.papersTotal || 0;
          const done = job.progress?.papersProcessed || 0;
          const percent = total ? Math.round((done / total) * 100) : 0;
          return (
            <div key={job.id} className="bg-card border border-border rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-sm font-black uppercase tracking-widest">{job.status}</div>
                  <div className="text-xs text-secondary mt-1">
                    {done}/{total} PDFs · {job.progress?.questionsExtracted || 0} questions · {job.progress?.exactGroups || 0} exact · {job.progress?.nearGroups || 0} near
                  </div>
                </div>
                {['queued', 'running'].includes(job.status) && (
                  <button type="button" onClick={() => processNext(job.id)} className="h-10 px-4 rounded-xl bg-muted text-[11px] font-bold uppercase tracking-widest">
                    Continue
                  </button>
                )}
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
              </div>
              {(job.progress?.papersFailed || job.progress?.papersUnreadable) ? (
                <p className="text-[11px] font-bold text-amber-700 mt-2">
                  {job.progress?.papersFailed || 0} failed · {job.progress?.papersUnreadable || 0} unreadable
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {failedRecords.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-5">
          <h3 className="text-sm font-black mb-3">Needs manual review</h3>
          <div className="space-y-2">
            {failedRecords.slice(0, 40).map((record) => (
              <div key={record.id} className="text-xs bg-muted/40 rounded-xl px-3 py-2">
                <span className="font-bold">{record.courseCode || record.paperId}</span>
                <span className="text-secondary"> · {record.status}</span>
                {record.reason ? <span className="text-secondary"> · {record.reason}</span> : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ManualCurator() {
  const { departments } = useDepartments();
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [data, setData] = useState<RepeatedQuestionsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newItem, setNewItem] = useState<RepeatedQuestion>(EMPTY_ITEM);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!selectedDeptId) {
      setData(null);
      setEditingIndex(null);
      setNewItem(EMPTY_ITEM);
      return;
    }

    setLoading(true);
    const unsub = onSnapshot(doc(db, campusPath('repeated_questions'), selectedDeptId), (snap) => {
      if (snap.exists()) {
        setData(snap.data() as RepeatedQuestionsData);
      } else {
        setData({ departmentId: selectedDeptId, items: [] });
      }
      setLoading(false);
    }, () => setLoading(false));

    return () => unsub();
  }, [selectedDeptId]);

  const canSubmit = Boolean(newItem.courseCode.trim() && newItem.questions.trim());

  const resetForm = () => {
    setNewItem(EMPTY_ITEM);
    setEditingIndex(null);
  };

  const handleSubmitItem = () => {
    if (!canSubmit || !data) return;
    const item: RepeatedQuestion = {
      courseCode: newItem.courseCode.trim().toUpperCase(),
      questions: newItem.questions.trim(),
      updatedAt: new Date(),
      ...(newItem.courseId ? { courseId: newItem.courseId } : {}),
    };
    const items = [...data.items];
    if (editingIndex !== null) items[editingIndex] = item;
    else items.unshift(item);
    setData({ ...data, items });
    resetForm();
  };

  const handleSave = async () => {
    if (!selectedDeptId || !data) return;
    setIsSaving(true);
    try {
      await setDoc(doc(db, campusPath('repeated_questions'), selectedDeptId), {
        departmentId: selectedDeptId,
        items: data.items.map(serializeItem),
      });
      setMessage({ type: 'success', text: 'Legacy notes published for this department.' });
    } catch {
      setMessage({ type: 'error', text: 'Could not publish. Sign in again as admin and retry.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-[2rem] p-6">
        <div className="flex items-center gap-3 mb-4">
          <BookOpen className="w-5 h-5 text-secondary opacity-60" />
          <label className="text-[11px] font-bold text-secondary uppercase tracking-widest">Select Department</label>
        </div>
        <select
          value={selectedDeptId}
          onChange={(event) => setSelectedDeptId(event.target.value)}
          className="w-full h-14 px-6 bg-muted/40 rounded-xl text-foreground font-bold outline-none"
        >
          <option value="">-- Choose a Department --</option>
          {departments.map((dept) => (
            <option key={dept.id} value={dept.id}>{dept.name}</option>
          ))}
        </select>
      </div>

      <AnimatePresence mode="wait">
        {!selectedDeptId ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-24 text-center border-2 border-dashed border-border/30 rounded-[2rem]">
            <HelpCircle className="w-12 h-12 text-secondary/10 mx-auto mb-4" />
            <p className="text-sm font-bold text-secondary/50">Manual notes are a fallback. Prefer the review queue for verified groups.</p>
          </motion.div>
        ) : loading ? (
          <div className="py-24 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-4 bg-card border border-border rounded-[2rem] p-6 space-y-4">
              <input
                placeholder="GNS 101"
                value={newItem.courseCode}
                onChange={(event) => setNewItem({ ...newItem, courseCode: event.target.value.toUpperCase() })}
                className="w-full h-12 px-4 bg-muted/30 rounded-xl text-sm font-bold"
              />
              <textarea
                rows={6}
                placeholder="Questions that keep coming back..."
                value={newItem.questions}
                onChange={(event) => setNewItem({ ...newItem, questions: event.target.value })}
                className="w-full p-4 bg-muted/30 rounded-xl text-sm"
              />
              <button type="button" disabled={!canSubmit} onClick={handleSubmitItem} className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-widest disabled:opacity-40">
                {editingIndex !== null ? 'Save changes' : 'Add to list'}
              </button>
              <button type="button" onClick={handleSave} disabled={isSaving} className="w-full h-12 rounded-xl border border-border text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2">
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Publish legacy notes
              </button>
            </div>
            <div className="xl:col-span-8 space-y-3">
              {message && (
                <div className={`p-3 rounded-xl text-xs font-bold ${message.type === 'success' ? 'text-green-600 bg-green-500/5' : 'text-red-600 bg-red-500/5'}`}>
                  {message.type === 'success' ? <CheckCircle className="w-4 h-4 inline mr-2" /> : <AlertCircle className="w-4 h-4 inline mr-2" />}
                  {message.text}
                </div>
              )}
              {(data?.items || []).map((item, index) => (
                <div key={`${item.courseCode}-${index}`} className="bg-card border border-border rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-lg">{item.courseCode}</div>
                      <p className="text-sm text-secondary mt-2 whitespace-pre-wrap">{item.questions}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => { setNewItem(item); setEditingIndex(index); }} className="h-10 px-3 rounded-xl bg-muted"><Pencil className="w-4 h-4" /></button>
                      <button type="button" onClick={() => data && setData({ ...data, items: data.items.filter((_, i) => i !== index) })} className="h-10 px-3 rounded-xl bg-red-500/10 text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
