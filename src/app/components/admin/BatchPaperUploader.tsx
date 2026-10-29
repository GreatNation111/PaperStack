import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  FilePlus2,
  ScanLine,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Trash2,
  Search,
  UploadCloud,
  FileText,
} from 'lucide-react';
import { DocumentScannerModal } from './DocumentScannerModal';
import {
  matchFileToCourse,
  parseBatchFileName,
  searchCatalog,
  suggestCodeFromText,
  type CatalogCourse,
  type MatchCandidate,
  type MatchStatus,
} from '@/utils/batchPaperMatch';
import { findDuplicatePaper } from '@/utils/courseAdmin';
import { uploadPastQuestionPdf } from '@/utils/paperUpload';
import { getPdfPageCount, validatePdfFile } from '@/utils/pdfThumbnail';
import { getConfiguredPdfJs, getPageTextContent } from '@/utils/pdfjsConfig';
import { getAcademicYearOptions, getDefaultAcademicYearOption, normalizePaperSemester } from '@/utils/academicYear';

export interface BatchCourse extends CatalogCourse {
  departmentId?: string;
  departmentIds?: string[];
}

interface BatchPaperUploaderProps {
  isOpen: boolean;
  onClose: () => void;
  courses: BatchCourse[];
  departments: { id: string; name: string }[];
}

type UploadState = 'pending' | 'uploading' | 'success' | 'failed';

interface BatchItem {
  id: string;
  file: File;
  displayName: string;
  fromScanner: boolean;
  pageCount: number | null;
  pageCountError?: string;
  courseId: string | null;
  confirmed: boolean;
  matchStatus: MatchStatus;
  matchReason: string;
  candidates: MatchCandidate[];
  textSuggestion?: string;
  academicYear: string;
  semester: 'First' | 'Second' | 'Unknown';
  type: 'Exam' | 'Test' | 'Assignment';
  upload: UploadState;
  progress: number;
  stage?: string;
  error?: string;
  duplicateOf?: string;
  allowDuplicate?: boolean;
  uploaded?: { pdfUrl?: string; thumbnailUrl?: string };
  paperId?: string;
}

const CONCURRENCY = 2;
let counter = 0;
const nextId = () => `batch_${Date.now()}_${counter++}`;

function fileKey(file: File) {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function BatchPaperUploader({ isOpen, onClose, courses, departments }: BatchPaperUploaderProps) {
  const defaultYear = getDefaultAcademicYearOption().label;
  const yearOptions = useMemo(() => getAcademicYearOptions(), []);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'review' | 'ready' | 'failed' | 'done'>('all');
  const [defaults, setDefaults] = useState({ year: defaultYear, semester: 'First' as BatchItem['semester'], type: 'Exam' as BatchItem['type'] });
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<BatchItem[]>([]);
  const inFlight = useRef<Set<string>>(new Set());
  const runningRef = useRef(false);
  const mounted = useRef(true);

  itemsRef.current = items;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const body = document.body;
    const previous = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = previous;
    };
  }, [isOpen]);

  const courseById = useMemo(() => new Map(courses.map(c => [c.id, c])), [courses]);
  const deptName = useCallback((id?: string) => departments.find(d => d.id === id)?.name || id || '', [departments]);

  const patchItem = useCallback((id: string, patch: Partial<BatchItem>) => {
    setItems(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const describeCourse = (course?: BatchCourse) => {
    if (!course) return '';
    const depts = (course.departmentIds?.length ? course.departmentIds : course.departmentId ? [course.departmentId] : []).map(deptName);
    return [course.level, depts.join(' / ')].filter(Boolean).join(' · ');
  };

  const addFiles = useCallback(
    async (files: File[], fromScanner = false) => {
      setMessage('');
      const known = new Set(itemsRef.current.map(i => fileKey(i.file)));
      const created: BatchItem[] = [];
      const skipped: string[] = [];
      for (const file of files) {
        if (!fromScanner && known.has(fileKey(file))) {
          skipped.push(`${file.name} (already in the queue)`);
          continue;
        }
        const problem = validatePdfFile(file);
        if (problem) {
          skipped.push(`${file.name} (${problem})`);
          continue;
        }
        known.add(fileKey(file));
        const parsed = parseBatchFileName(file.name);
        const match = matchFileToCourse(parsed, courses);
        created.push({
          id: nextId(),
          file,
          displayName: file.name,
          fromScanner,
          pageCount: null,
          courseId: match.courseId,
          confirmed: match.status === 'matched',
          matchStatus: match.status,
          matchReason: match.reason,
          candidates: match.candidates,
          academicYear: parsed.academicYear || defaults.year,
          semester: parsed.semester || defaults.semester,
          type: parsed.type || defaults.type,
          upload: 'pending',
          progress: 0,
        });
      }
      if (skipped.length) setMessage(`Skipped: ${skipped.join('; ')}`);
      if (!created.length) return;
      setItems(prev => [...prev, ...created]);

      // Page counts (and a text-layer course hint when the file name had no code) — sequential to keep memory low.
      for (const item of created) {
        if (!mounted.current) return;
        try {
          const pageCount = await getPdfPageCount(item.file);
          patchItem(item.id, { pageCount });
        } catch (error: any) {
          patchItem(item.id, { pageCountError: 'Page count unavailable' });
        }
        if (item.matchStatus === 'unmatched' && !item.fromScanner) {
          try {
            const pdfjs = await getConfiguredPdfJs();
            const doc = await pdfjs.getDocument({ data: new Uint8Array(await item.file.arrayBuffer()) }).promise;
            try {
              const page = await doc.getPage(1);
              const content = await getPageTextContent(page);
              const text = content.items.map((entry: any) => entry.str || '').join(' ');
              const suggestion = suggestCodeFromText(text);
              if (suggestion) patchItem(item.id, { textSuggestion: suggestion });
            } finally {
              doc.destroy().catch(() => {});
            }
          } catch {
            // No text layer / unreadable: stays unmatched.
          }
        }
      }
    },
    [courses, defaults, patchItem]
  );

  const chooseCourse = (id: string, courseId: string | null) => {
    patchItem(id, {
      courseId,
      confirmed: !!courseId,
      matchStatus: courseId ? 'matched' : 'unmatched',
      matchReason: courseId ? 'Assigned manually by admin' : 'No course selected',
      upload: 'pending',
      error: undefined,
      duplicateOf: undefined,
    });
  };

  const runUpload = useCallback(
    async (item: BatchItem) => {
      const course = item.courseId ? courseById.get(item.courseId) : undefined;
      if (!course) {
        patchItem(item.id, { upload: 'failed', error: 'Choose a course before uploading.' });
        return;
      }
      patchItem(item.id, { upload: 'uploading', progress: 2, error: undefined, stage: 'Checking for duplicates…' });
      try {
        const departmentIds = course.departmentIds?.length ? course.departmentIds : course.departmentId ? [course.departmentId] : [];
        const departmentId = course.departmentId || departmentIds[0] || '';
        const semester = normalizePaperSemester(item.semester);

        if (!item.allowDuplicate) {
          const duplicate = await findDuplicatePaper({
            courseId: course.id,
            code: course.code,
            departmentId,
            departmentIds,
            year: item.academicYear,
            type: item.type,
            semester,
          } as any);
          if (duplicate) {
            patchItem(item.id, {
              upload: 'failed',
              progress: 0,
              stage: undefined,
              duplicateOf: duplicate.id,
              error: `A ${item.type} paper for ${course.code} (${item.academicYear}, ${semester} semester) already exists. Nothing was uploaded.`,
            });
            return;
          }
        }

        const fileToUpload =
          item.displayName !== item.file.name
            ? new File([item.file], item.displayName.endsWith('.pdf') ? item.displayName : `${item.displayName}.pdf`, { type: 'application/pdf' })
            : item.file;

        const result = await uploadPastQuestionPdf({
          courseId: course.id,
          courseCode: course.code,
          departmentId,
          departmentIds,
          file: fileToUpload,
          pageCount: item.pageCount,
          academicYear: item.academicYear,
          semester: item.semester,
          type: item.type,
          status: 'draft',
          reuse: item.uploaded,
          onProgress: pct => patchItem(item.id, { progress: Math.max(2, Math.min(95, pct * 0.9)) }),
          onStage: stage => patchItem(item.id, { stage }),
          onFilesUploaded: urls => patchItem(item.id, { uploaded: urls }),
        });
        patchItem(item.id, { upload: 'success', progress: 100, stage: undefined, paperId: result.paperId, error: undefined });
      } catch (error: any) {
        console.error('Batch upload failed:', error);
        patchItem(item.id, {
          upload: 'failed',
          stage: undefined,
          error: error?.code === 'storage/unauthorized' || error?.code === 'permission-denied'
            ? 'Permission denied — sign in as an admin and try again.'
            : error?.message || 'Upload failed. Retry to continue.',
        });
      } finally {
        inFlight.current.delete(item.id);
      }
    },
    [courseById, patchItem]
  );

  /** Uploads every ready, pending item. One failure never blocks the rest of the queue. */
  const startQueue = useCallback(async () => {
    if (runningRef.current) return; // protection against double-submission
    runningRef.current = true;
    setRunning(true);
    setMessage('');
    try {
      const worker = async () => {
        while (mounted.current) {
          const next = itemsRef.current.find(
            i => i.upload === 'pending' && i.courseId && i.confirmed && !inFlight.current.has(i.id)
          );
          if (!next) return;
          inFlight.current.add(next.id);
          await runUpload(next);
          await new Promise(resolve => setTimeout(resolve, 0)); // let state flush so itemsRef is fresh
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    } finally {
      runningRef.current = false;
      if (mounted.current) setRunning(false);
    }
  }, [runUpload]);

  const retryFailed = () => {
    setItems(prev =>
      prev.map(item =>
        item.upload === 'failed' && item.courseId && item.confirmed ? { ...item, upload: 'pending', error: undefined, progress: 0 } : item
      )
    );
    setTimeout(() => void startQueue(), 50);
  };

  const uploadAnyway = (id: string) => {
    patchItem(id, { allowDuplicate: true, upload: 'pending', error: undefined, duplicateOf: undefined });
    setTimeout(() => void startQueue(), 50);
  };

  const removeItem = (id: string) => {
    const item = itemsRef.current.find(i => i.id === id);
    if (item?.upload === 'uploading') return;
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const applyDefaultsToAll = () => {
    setItems(prev =>
      prev.map(i => (i.upload === 'pending' || i.upload === 'failed' ? { ...i, academicYear: defaults.year, semester: defaults.semester, type: defaults.type } : i))
    );
  };

  const stats = useMemo(() => {
    const ready = items.filter(i => i.upload === 'pending' && i.courseId && i.confirmed).length;
    const review = items.filter(i => i.upload !== 'success' && (!i.courseId || !i.confirmed)).length;
    const failed = items.filter(i => i.upload === 'failed').length;
    const done = items.filter(i => i.upload === 'success').length;
    const uploading = items.filter(i => i.upload === 'uploading').length;
    const overall = items.length ? Math.round(items.reduce((sum, i) => sum + (i.upload === 'success' ? 100 : i.progress), 0) / items.length) : 0;
    return { ready, review, failed, done, uploading, overall };
  }, [items]);

  const visible = items.filter(item => {
    if (filter === 'review') return item.upload !== 'success' && (!item.courseId || !item.confirmed);
    if (filter === 'ready') return item.upload === 'pending' && item.courseId && item.confirmed;
    if (filter === 'failed') return item.upload === 'failed';
    if (filter === 'done') return item.upload === 'success';
    return true;
  });

  const handleClose = () => {
    if (running) {
      setMessage('Uploads are in progress. Wait for them to finish before closing.');
      return;
    }
    if (items.some(i => i.upload !== 'success') && !window.confirm('Close the batch uploader? Files that were not uploaded will be discarded from the queue.')) return;
    setItems([]);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4" style={{ height: '100dvh' }} role="dialog" aria-modal="true" aria-label="Batch past-question upload">
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-[#15161B] text-[#E5E5E5] sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl sm:border sm:border-[#2A2A2F]" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#2A2A2F] px-4 py-3 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold">Batch upload past questions</h2>
            <p className="text-xs text-[#AAA]">
              Each PDF stays one paper with all its pages. Uploads are saved as <strong className="text-amber-300">drafts</strong> — publish them afterwards from each course.
            </p>
          </div>
          <button type="button" onClick={handleClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[#AAA] hover:bg-[#222227]" aria-label="Close batch uploader">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="shrink-0 space-y-3 border-b border-[#2A2A2F] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#4F46E5] px-4 text-sm font-semibold text-white hover:bg-[#4338CA]">
              <FilePlus2 className="h-4 w-4" /> Select PDFs
            </button>
            <button type="button" onClick={() => setScannerOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#333] px-4 text-sm font-semibold hover:border-[#4F46E5]">
              <ScanLine className="h-4 w-4" /> Scan a paper
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="sr-only"
              tabIndex={-1}
              onChange={e => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                void addFiles(files);
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#888]">
              Default session
              <select value={defaults.year} onChange={e => setDefaults(d => ({ ...d, year: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-[#333] bg-[#0F1115] px-2 text-sm normal-case text-[#E5E5E5]">
                {yearOptions.map(o => (
                  <option key={o.key} value={o.label}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#888]">
              Default semester
              <select value={defaults.semester} onChange={e => setDefaults(d => ({ ...d, semester: e.target.value as BatchItem['semester'] }))} className="mt-1 h-10 w-full rounded-lg border border-[#333] bg-[#0F1115] px-2 text-sm normal-case text-[#E5E5E5]">
                <option value="First">First</option>
                <option value="Second">Second</option>
                <option value="Unknown">Not specified</option>
              </select>
            </label>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#888]">
              Default type
              <select value={defaults.type} onChange={e => setDefaults(d => ({ ...d, type: e.target.value as BatchItem['type'] }))} className="mt-1 h-10 w-full rounded-lg border border-[#333] bg-[#0F1115] px-2 text-sm normal-case text-[#E5E5E5]">
                <option>Exam</option>
                <option>Test</option>
                <option>Assignment</option>
              </select>
            </label>
            <button type="button" onClick={applyDefaultsToAll} disabled={!items.length} className="mt-auto h-10 rounded-lg border border-[#333] px-3 text-sm font-semibold hover:border-[#4F46E5] disabled:opacity-40 sm:col-span-2">
              Apply defaults to all unsent
            </button>
          </div>
        </div>

        {/* Summary + filters */}
        {items.length > 0 && (
          <div className="shrink-0 space-y-2 border-b border-[#2A2A2F] px-4 py-3 sm:px-6">
            <div className="h-2 overflow-hidden rounded-full bg-[#2A2A2F]" role="progressbar" aria-valuenow={stats.overall} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-[#4F46E5] transition-all" style={{ width: `${stats.overall}%` }} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {([
                ['all', `All ${items.length}`],
                ['review', `Needs review ${stats.review}`],
                ['ready', `Ready ${stats.ready}`],
                ['failed', `Failed ${stats.failed}`],
                ['done', `Uploaded ${stats.done}`],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setFilter(id)} className={`rounded-full px-3 py-1.5 font-semibold ${filter === id ? 'bg-[#4F46E5] text-white' : 'bg-[#222227] text-[#AAA] hover:text-white'}`}>
                  {label}
                </button>
              ))}
              <span className="ml-auto text-[#888]">Overall {stats.overall}%</span>
            </div>
          </div>
        )}

        {/* Queue (the only scrolling region) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
          {message && <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">{message}</p>}
          {items.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#333] px-6 py-14 text-center text-[#AAA]">
              <FileText className="mb-3 h-10 w-10 opacity-30" />
              <p className="text-sm font-semibold text-[#E5E5E5]">Select the PDFs you already have</p>
              <p className="mt-1 max-w-md text-xs">
                Name them with the course code (e.g. <code>IT 222.pdf</code> or <code>IT 222 - Introduction to Information Technology.pdf</code>) and they are matched to the catalogue automatically. Anything uncertain is held for your review.
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#888]">No items in this filter.</p>
          ) : (
            <ul className="space-y-3">
              {visible.map(item => (
                <BatchRow
                  key={item.id}
                  item={item}
                  courses={courses}
                  course={item.courseId ? courseById.get(item.courseId) : undefined}
                  describeCourse={describeCourse}
                  yearOptions={yearOptions.map(o => o.label)}
                  onPatch={patch => patchItem(item.id, patch)}
                  onChoose={courseId => chooseCourse(item.id, courseId)}
                  onRemove={() => removeItem(item.id)}
                  onRetry={() => {
                    patchItem(item.id, { upload: 'pending', error: undefined, progress: 0 });
                    setTimeout(() => void startQueue(), 50);
                  }}
                  onUploadAnyway={() => uploadAnyway(item.id)}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-[#2A2A2F] bg-[#17181E] px-4 pt-3 sm:flex-row sm:items-center sm:px-6" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
          <p className="text-xs text-[#AAA] sm:flex-1">
            {stats.ready} ready · {stats.review} need review · {stats.done} uploaded · {stats.failed} failed
          </p>
          {stats.failed > 0 && (
            <button type="button" onClick={retryFailed} disabled={running} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#333] px-4 text-sm font-semibold hover:border-[#4F46E5] disabled:opacity-50">
              <RotateCcw className="h-4 w-4" /> Retry failed ({stats.failed})
            </button>
          )}
          <button
            type="button"
            onClick={() => void startQueue()}
            disabled={running || stats.ready === 0}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-5 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
            {running ? `Uploading… (${stats.uploading} active)` : `Upload ${stats.ready} as drafts`}
          </button>
        </div>
      </div>

      <DocumentScannerModal
        courseCode=""
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onComplete={(pdf) => {
          void addFiles([pdf], true);
        }}
        onAddToBatch={pdf => {
          void addFiles([pdf], true);
        }}
      />
    </div>
  );
}

interface BatchRowProps {
  item: BatchItem;
  course?: BatchCourse;
  courses: BatchCourse[];
  yearOptions: string[];
  describeCourse: (course?: BatchCourse) => string;
  onPatch: (patch: Partial<BatchItem>) => void;
  onChoose: (courseId: string | null) => void;
  onRemove: () => void;
  onRetry: () => void;
  onUploadAnyway: () => void;
}

function BatchRow({ item, course, courses, yearOptions, describeCourse, onPatch, onChoose, onRemove, onRetry, onUploadAnyway }: BatchRowProps) {
  const [query, setQuery] = useState('');
  const [changing, setChanging] = useState(false);
  const results = useMemo(() => searchCatalog(courses, query), [courses, query]);
  const locked = item.upload === 'uploading' || item.upload === 'success';
  const needsReview = !item.courseId || !item.confirmed;

  const statusChip = item.upload === 'success'
    ? { label: 'Uploaded as draft', cls: 'bg-emerald-500/15 text-emerald-300' }
    : item.upload === 'uploading'
    ? { label: item.stage || 'Uploading…', cls: 'bg-indigo-500/15 text-indigo-300' }
    : item.upload === 'failed'
    ? { label: 'Failed', cls: 'bg-rose-500/15 text-rose-300' }
    : needsReview
    ? { label: item.matchStatus === 'unmatched' ? 'Unmatched — needs course' : 'Needs review', cls: 'bg-amber-500/15 text-amber-300' }
    : { label: 'Ready', cls: 'bg-sky-500/15 text-sky-300' };

  return (
    <li className={`rounded-xl border p-3 ${needsReview && item.upload !== 'success' ? 'border-amber-500/30' : 'border-[#2A2A2F]'} bg-[#1A1A1F]`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <input
            value={item.displayName}
            disabled={locked}
            onChange={e => onPatch({ displayName: e.target.value })}
            aria-label="File name"
            className="h-9 w-full rounded-lg border border-[#2A2A2F] bg-[#0F1115] px-2.5 text-sm font-semibold text-[#E5E5E5] disabled:opacity-60"
          />
          <p className="mt-1 text-[11px] text-[#888]">
            {item.pageCount !== null ? `${item.pageCount} page${item.pageCount === 1 ? '' : 's'}` : item.pageCountError || 'Counting pages…'} · {(item.file.size / 1024 / 1024).toFixed(2)} MB
            {item.fromScanner ? ' · scanned in PaperStack' : ''}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusChip.cls}`}>{statusChip.label}</span>
        <button type="button" onClick={onRemove} disabled={item.upload === 'uploading'} className="grid h-9 w-9 place-items-center rounded-lg text-[#EF4444] hover:bg-[#EF4444]/10 disabled:opacity-30" aria-label={`Remove ${item.displayName} from batch`}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Course assignment */}
      <div className="mt-2 space-y-2">
        {course && !changing ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0F1115] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold"><span className="text-[#818CF8]">{course.code}</span> · {course.title}</p>
              <p className="truncate text-[11px] text-[#888]">{describeCourse(course)}</p>
              {!item.confirmed && <p className="text-[11px] text-amber-300">Please confirm this course.</p>}
            </div>
            {!locked && (
              <div className="flex gap-2 text-xs font-semibold">
                {!item.confirmed && (
                  <button type="button" onClick={() => onPatch({ confirmed: true })} className="rounded-lg bg-emerald-600 px-3 py-2 text-white">Confirm</button>
                )}
                <button type="button" onClick={() => setChanging(true)} className="rounded-lg border border-[#333] px-3 py-2">Change</button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-amber-200/90">{item.matchReason}</p>
            {item.textSuggestion && (
              <p className="text-[11px] text-sky-200">
                Suggestion from the PDF&apos;s own text (unverified): <strong>{item.textSuggestion}</strong>
                <button type="button" className="ml-2 underline" onClick={() => setQuery(item.textSuggestion || '')}>Search it</button>
              </p>
            )}
            {item.candidates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {item.candidates.map(candidate => (
                  <button
                    key={candidate.course.id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      onChoose(candidate.course.id);
                      setChanging(false);
                    }}
                    className="rounded-lg border border-[#333] px-2.5 py-1.5 text-left text-xs hover:border-[#4F46E5]"
                  >
                    <span className="font-bold text-[#818CF8]">{candidate.course.code}</span> {candidate.course.title}
                    <span className="block text-[10px] text-[#888]">{describeCourse(candidate.course)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[#666]" />
              <input
                value={query}
                disabled={locked}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search course code or title…"
                className="h-9 w-full rounded-lg border border-[#333] bg-[#0F1115] pl-8 pr-2 text-sm"
              />
            </div>
            {results.length > 0 && (
              <ul className="max-h-44 overflow-y-auto rounded-lg border border-[#2A2A2F] bg-[#0F1115]">
                {results.map(result => (
                  <li key={result.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChoose(result.id);
                        setChanging(false);
                        setQuery('');
                      }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-[#222227]"
                    >
                      <span className="font-semibold text-[#818CF8]">{result.code}</span> · {result.title}
                      <span className="block text-[11px] text-[#888]">{describeCourse(result)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {course && changing && (
              <button type="button" onClick={() => setChanging(false)} className="text-xs text-[#AAA] underline">Keep {course.code}</button>
            )}
          </div>
        )}
      </div>

      {/* Metadata */}
      <div className="mt-2 grid grid-cols-3 gap-2">
        <select value={item.academicYear} disabled={locked} onChange={e => onPatch({ academicYear: e.target.value })} aria-label="Academic session" className="h-10 rounded-lg border border-[#2A2A2F] bg-[#0F1115] px-2 text-xs">
          {!yearOptions.includes(item.academicYear) && <option value={item.academicYear}>{item.academicYear}</option>}
          {yearOptions.map(y => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select value={item.semester} disabled={locked} onChange={e => onPatch({ semester: e.target.value as BatchItem['semester'] })} aria-label="Semester" className="h-10 rounded-lg border border-[#2A2A2F] bg-[#0F1115] px-2 text-xs">
          <option value="First">First sem.</option>
          <option value="Second">Second sem.</option>
          <option value="Unknown">Not specified</option>
        </select>
        <select value={item.type} disabled={locked} onChange={e => onPatch({ type: e.target.value as BatchItem['type'] })} aria-label="Paper type" className="h-10 rounded-lg border border-[#2A2A2F] bg-[#0F1115] px-2 text-xs">
          <option>Exam</option>
          <option>Test</option>
          <option>Assignment</option>
        </select>
      </div>

      {(item.upload === 'uploading' || item.upload === 'success') && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#2A2A2F]">
          <div className={`h-full transition-all ${item.upload === 'success' ? 'bg-emerald-500' : 'bg-[#4F46E5]'}`} style={{ width: `${item.progress}%` }} />
        </div>
      )}
      {item.upload === 'success' && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" /> Saved as a draft — students cannot see it until you publish it from the course&apos;s Manage Papers screen.
        </p>
      )}
      {item.upload === 'failed' && item.error && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{item.error}</span>
          {item.duplicateOf ? (
            <button type="button" onClick={onUploadAnyway} className="rounded-lg border border-rose-300/40 px-3 py-1.5 font-semibold">Upload anyway</button>
          ) : (
            <button type="button" onClick={onRetry} className="rounded-lg border border-rose-300/40 px-3 py-1.5 font-semibold">Retry</button>
          )}
        </div>
      )}
    </li>
  );
}
