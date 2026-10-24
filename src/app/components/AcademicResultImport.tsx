import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  Crown,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { gradeFromScore, type AcademicCourse, type LetterGrade } from '@/utils/academic';
import { inspectResultDocument, readCourses, type ImportedResultDocument } from '@/utils/resultDocumentImport';

interface Props {
  onUse: (result: { label: string; courses: AcademicCourse[]; reportedGpa: number | null; saveToRecord?: boolean }) => void;
  existingLabels: string[];
  isPremium?: boolean;
  onUpgradeClick?: (reason?: string) => void;
}

const GRADES: LetterGrade[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export function AcademicResultImport({ onUse, existingLabels, isPremium = false, onUpgradeClick }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<ImportedResultDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [level, setLevel] = useState('100L');
  const [semester, setSemester] = useState('First semester');
  const [academicYear, setAcademicYear] = useState('');
  const [matricAnchor, setMatricAnchor] = useState('');
  const [reportedGpa, setReportedGpa] = useState('');
  const selected = documents.find(item => item.id === selectedId) || null;
  const [reviewCourses, setReviewCourses] = useState<AcademicCourse[]>([]);
  const [photoConfirmed, setPhotoConfirmed] = useState(false);

  // Interactive Noticeboard Row Focus / Crop state
  const [rowFocusEnabled, setRowFocusEnabled] = useState(true);
  const [rowCenterY, setRowCenterY] = useState(50); // 0 to 100% vertical position on sheet
  const [rowHeightPct, setRowHeightPct] = useState(18); // Height of isolated strip
  const [peekingHeaders, setPeekingHeaders] = useState(false);
  const [enhanceContrast, setEnhanceContrast] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<1 | 1.5 | 2>(1);

  const select = (item: ImportedResultDocument) => {
    setSelectedId(item.id);
    setReviewCourses(
      item.courses.length
        ? item.courses
        : [
            { id: `manual-${Date.now()}-1`, code: '', title: '', units: 3, grade: '', score: '' },
            { id: `manual-${Date.now()}-2`, code: '', title: '', units: 3, grade: '', score: '' },
            { id: `manual-${Date.now()}-3`, code: '', title: '', units: 2, grade: '', score: '' },
          ]
    );
    setReportedGpa(item.extractedGpa === null ? '' : String(item.extractedGpa));
    const isAlreadyCroppedStrip = item.kind === 'image' && item.imageDiagnostics && !item.imageDiagnostics.isLikelyFullSheet;
    setPhotoConfirmed(item.kind === 'pdf' || Boolean(isAlreadyCroppedStrip));
    setRowFocusEnabled(Boolean(item.kind === 'image' && item.imageDiagnostics?.isLikelyFullSheet));
    setEnhanceContrast(Boolean(item.imageDiagnostics?.isLowContrastOrBlurry));
    setPeekingHeaders(false);
    setZoomLevel(1);
  };

  // Re-filter PDF text when student types their Matric Number on a multi-student broadsheet PDF
  useEffect(() => {
    if (!selected || selected.kind !== 'pdf' || !selected.extractedText || !matricAnchor.trim()) return;
    const matched = readCourses(selected.extractedText, matricAnchor);
    if (matched.length > 0) {
      setReviewCourses(matched);
    }
  }, [matricAnchor, selected]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setLoading(true);
    const imported = await Promise.all([...files].map(inspectResultDocument));
    setDocuments(previous => [...previous, ...imported]);
    const firstReviewable = imported.find(item => item.status === 'needs-review') || imported[0];
    if (firstReviewable) select(firstReviewable);
    setLoading(false);
  };

  const updateCourse = (id: string, key: keyof AcademicCourse, value: string) =>
    setReviewCourses(previous =>
      previous.map(course => {
        if (course.id !== id) return course;
        const nextVal = key === 'units' || key === 'score' ? (value === '' ? '' : Number(value)) : value;
        const autoGrade =
          key === 'score' && value !== '' && gradeFromScore(Number(value))
            ? { grade: gradeFromScore(Number(value))!.grade }
            : {};
        return { ...course, [key]: nextVal, ...autoGrade };
      })
    );

  const addCourse = () =>
    setReviewCourses(previous => [
      ...previous,
      { id: `manual-${Date.now()}-${previous.length}`, code: '', title: '', units: 3, grade: '', score: '' },
    ]);

  const removeCourse = (id: string) =>
    setReviewCourses(previous => (previous.length > 1 ? previous.filter(course => course.id !== id) : previous));

  const label = `${level} · ${semester}${academicYear.trim() ? ` · ${academicYear.trim()}` : ''}`;
  const possibleDuplicate = existingLabels.some(item => item.trim().toLowerCase() === label.trim().toLowerCase());
  const gpa = Number(reportedGpa);
  const validCoursesCount = reviewCourses.filter(course => course.grade && course.units !== '' && Number(course.units) > 0).length;
  const hasValidReportedGpa = reportedGpa.trim() !== '' && Number.isFinite(gpa) && gpa >= 0 && gpa <= 5;
  const canUse = Boolean(selected && selected.status !== 'rejected' && photoConfirmed && (validCoursesCount > 0 || hasValidReportedGpa));

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        className="hidden"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        multiple
        onChange={event => void addFiles(event.target.files)}
      />

      {/* Visual Pre-Import Guide: Noticeboard Reality Check */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ScanLine className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black uppercase tracking-wider text-primary">Snapping a School Noticeboard?</p>
            <h3 className="mt-0.5 text-sm font-black text-foreground">
              How to import when 100 students are on one sheet
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Department broadsheets paste dozens of students together. To make sure another student&apos;s grades never mix with yours:
            </p>
          </div>
        </div>

        {/* Visual Do vs Avoid comparison cards */}
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <Check className="h-3 w-3" strokeWidth={3} /> Best · Crop to your row
              </span>
              <span className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-300/80">1 Student</span>
            </div>
            <div className="mt-2 rounded-lg border border-emerald-500/30 bg-background px-2.5 py-2 font-mono text-[10px] text-foreground shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[9px] font-bold text-secondary">
                <span>MATRIC NO</span>
                <span>CSC 201</span>
                <span>MTH 203</span>
                <span>GST 202</span>
                <span>GPA</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 rounded bg-emerald-500/15 px-1.5 py-1 font-black text-emerald-950 dark:text-emerald-200">
                <span>22/0481</span>
                <span>74 A</span>
                <span>65 B</span>
                <span>70 A</span>
                <span>4.50</span>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-secondary">
              Crop closely to <b>your Matric No. row</b> (or upload the full photo and use our built-in <b>Row Isolator</b> below).
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" strokeWidth={2.5} /> Watch out · Uncropped wall
              </span>
              <span className="text-[10px] font-bold text-amber-800/80 dark:text-amber-300/80">100+ Rows</span>
            </div>
            <div className="mt-2 space-y-1 rounded-lg border border-amber-500/20 bg-background/80 px-2.5 py-1.5 font-mono text-[9px] text-secondary/60">
              <div className="flex justify-between blur-[0.4px]"><span>22/0479</span><span>51 C</span><span>45 D</span><span>60 B</span><span>3.10</span></div>
              <div className="flex justify-between text-foreground font-bold"><span>22/0480</span><span>62 B</span><span>58 C</span><span>42 E</span><span>3.45</span></div>
              <div className="flex justify-between blur-[0.4px]"><span>22/0481</span><span>74 A</span><span>65 B</span><span>70 A</span><span>4.50</span></div>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-secondary">
              On a crowded sheet, eyes easily drift to the row above or below. Always lock onto your row and check clarity first.
            </p>
          </div>
        </div>
      </div>

      {/* Upload Dropzone */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex min-h-28 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/35 bg-primary/[0.03] px-5 py-4 text-center transition hover:border-primary hover:bg-primary/[0.07]"
      >
        {loading ? (
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        ) : (
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Upload className="h-5 w-5" />
          </div>
        )}
        <span className="mt-2.5 text-sm font-black text-foreground">
          {documents.length > 0 ? 'Add another result photo or PDF' : 'Select result photo or PDF'}
        </span>
        <span className="mt-1 text-xs text-secondary">
          Cropped noticeboard row, portal screenshot, or PDF · up to 10 MB
        </span>
      </button>

      {/* Uploaded Document Switcher */}
      {documents.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {documents.map(item => (
            <button
              type="button"
              key={item.id}
              onClick={() => select(item)}
              className={`min-w-44 rounded-xl border p-3 text-left transition ${
                selectedId === item.id ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-border bg-card'
              }`}
            >
              <div className="flex items-center gap-2">
                {item.kind === 'pdf' ? (
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                ) : (
                  <ImageIcon className="h-4 w-4 shrink-0 text-primary" />
                )}
                <span className="truncate text-xs font-bold text-foreground">{item.file.name}</span>
              </div>
              <p
                className={`mt-1.5 text-[10px] font-bold ${
                  item.status === 'rejected' ? 'text-rose-600' : 'text-secondary'
                }`}
              >
                {item.status === 'rejected'
                  ? 'Needs another file'
                  : item.imageDiagnostics?.isLikelyFullSheet
                  ? 'Full sheet · Isolate row'
                  : 'Ready to review'}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Active Document Review Workspace */}
      {selected && (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
          {/* Status & Clarity Diagnostics Banner */}
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
              selected.status === 'rejected'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                : selected.imageDiagnostics?.isLowResolution || selected.imageDiagnostics?.isLowContrastOrBlurry
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
                : 'border-primary/20 bg-primary/5 text-foreground'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{selected.message}</p>
              {selected.imageDiagnostics && (
                <p className="mt-0.5 text-[11px] opacity-80">
                  Image size: {selected.imageDiagnostics.width}×{selected.imageDiagnostics.height}px ·{' '}
                  {selected.imageDiagnostics.isLikelyFullSheet
                    ? 'Multi-row sheet format detected'
                    : 'Cropped horizontal row format detected'}
                </p>
              )}
            </div>
          </div>

          {selected.status !== 'rejected' && (
            <>
              {/* Interactive Noticeboard Row Isolator & Header Peek Tool (for Photos) */}
              {selected.kind === 'image' && selected.imageDiagnostics?.previewUrl && (
                <div className="rounded-2xl border border-border bg-muted/30 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crop className="h-4 w-4 text-primary" />
                      <span className="text-xs font-black text-foreground">
                        {rowFocusEnabled ? 'Pinned Noticeboard Row View' : 'Result Photo View'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPeekingHeaders(false);
                          setRowFocusEnabled(value => !value);
                        }}
                        className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                          rowFocusEnabled
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted'
                        }`}
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        {rowFocusEnabled ? 'Row Locked' : 'Isolate My Row'}
                      </button>

                      {rowFocusEnabled && (
                        <button
                          type="button"
                          onClick={() => setPeekingHeaders(value => !value)}
                          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                            peekingHeaders
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-border bg-background text-secondary hover:text-foreground'
                          }`}
                          title="Temporarily look at the top of the noticeboard sheet to check course codes"
                        >
                          <Eye className="h-3 w-3" />
                          {peekingHeaders ? 'Viewing Top Headers' : 'Peek Course Headers'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setEnhanceContrast(value => !value)}
                        className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                          enhanceContrast
                            ? 'border-primary/40 bg-primary/15 text-primary'
                            : 'border-border bg-background text-secondary hover:text-foreground'
                        }`}
                        title="Boost contrast for faded or shadowy noticeboard printouts"
                      >
                        <Sparkles className="h-3 w-3" />
                        Sharpen Ink
                      </button>

                      <button
                        type="button"
                        onClick={() => setZoomLevel(prev => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1))}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-background px-2 text-[11px] font-bold text-secondary hover:text-foreground"
                      >
                        <ZoomIn className="h-3 w-3" />
                        {zoomLevel}x
                      </button>
                    </div>
                  </div>

                  {/* Cropped Strip / Full Image Viewport */}
                  <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-black/90">
                    {rowFocusEnabled ? (
                      <div
                        className="relative w-full overflow-hidden"
                        style={{
                          height: peekingHeaders ? '110px' : `${Math.max(76, Math.round(rowHeightPct * 4.5))}px`,
                        }}
                      >
                        <img
                          src={selected.imageDiagnostics.previewUrl}
                          alt="Isolated result row"
                          className="w-full select-none object-cover"
                          style={{
                            transform: `scale(${zoomLevel})`,
                            transformOrigin: `${peekingHeaders ? '50% 6%' : `50% ${rowCenterY}%`}`,
                            objectPosition: `50% ${peekingHeaders ? 6 : rowCenterY}%`,
                            height: '100%',
                            filter: enhanceContrast ? 'contrast(1.4) brightness(1.06) saturate(0.85)' : undefined,
                          }}
                        />
                        {/* Horizontal reading ruler line so eyes never drift to adjacent student rows */}
                        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-y-2 border-emerald-400/80 bg-emerald-400/10 py-3" />
                        <div className="pointer-events-none absolute left-2 top-1.5 rounded bg-black/75 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                          {peekingHeaders
                            ? 'Top of Sheet · Course Code Headers'
                            : matricAnchor.trim()
                            ? `Locked Row · ${matricAnchor.trim()}`
                            : 'Locked Student Row'}
                        </div>
                      </div>
                    ) : (
                      <div className="max-h-60 overflow-auto">
                        <img
                          src={selected.imageDiagnostics.previewUrl}
                          alt="Uploaded result"
                          className="w-full select-none object-contain transition-transform"
                          style={{
                            transform: `scale(${zoomLevel})`,
                            transformOrigin: 'top left',
                            filter: enhanceContrast ? 'contrast(1.4) brightness(1.06) saturate(0.85)' : undefined,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Row Position & Band Thickness Sliders when Row Focus is active */}
                  {rowFocusEnabled && !peekingHeaders && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-[11px] font-bold text-secondary">
                        Slide up/down to your row ({rowCenterY}%)
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={rowCenterY}
                          onChange={event => {
                            setRowCenterY(Number(event.target.value));
                            setPhotoConfirmed(true);
                          }}
                          className="mt-1.5 h-2 w-full cursor-pointer accent-primary"
                        />
                      </label>
                      <label className="block text-[11px] font-bold text-secondary">
                        Row strip height ({rowHeightPct}%)
                        <input
                          type="range"
                          min={10}
                          max={35}
                          value={rowHeightPct}
                          onChange={event => setRowHeightPct(Number(event.target.value))}
                          className="mt-1.5 h-2 w-full cursor-pointer accent-primary"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Row Identification & Ownership Confirmation */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-muted/30 p-3">
                  <label className="block text-xs font-black text-foreground">
                    Your Matric No. or Serial # <span className="font-normal text-secondary">(recommended)</span>
                    <input
                      value={matricAnchor}
                      onChange={event => setMatricAnchor(event.target.value.toUpperCase())}
                      className="mt-1.5 h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                      placeholder="e.g. 22/0481 or Row #34"
                    />
                  </label>
                  <p className="mt-1 text-[11px] text-secondary">
                    Anchors your row on multi-student sheets so you only transcribe your own scores.
                  </p>
                </div>

                {selected.kind === 'image' && (
                  <button
                    type="button"
                    onClick={() => setPhotoConfirmed(value => !value)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      photoConfirmed
                        ? 'border-emerald-500/30 bg-emerald-500/[0.07]'
                        : 'border-amber-500/40 bg-amber-500/[0.08]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                        photoConfirmed ? 'bg-emerald-600 text-white' : 'border-2 border-amber-500'
                      }`}
                    >
                      {photoConfirmed && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span>
                      <span className="block text-xs font-black text-foreground">
                        I have isolated &amp; verified my own result row
                      </span>
                      <span className="mt-1 block text-[11px] leading-relaxed text-secondary">
                        Confirm that the grades below belong to your row ({matricAnchor.trim() || 'your Matric No.'}) and are legible.
                      </span>
                    </span>
                  </button>
                )}
              </div>

              {/* Semester Metadata */}
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={level}
                  onChange={event => setLevel(event.target.value)}
                  className="h-10 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground"
                >
                  <option>100L</option>
                  <option>200L</option>
                  <option>300L</option>
                  <option>400L</option>
                </select>
                <select
                  value={semester}
                  onChange={event => setSemester(event.target.value)}
                  className="h-10 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground"
                >
                  <option>First semester</option>
                  <option>Second semester</option>
                </select>
                <input
                  value={academicYear}
                  onChange={event => setAcademicYear(event.target.value)}
                  className="col-span-2 h-10 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  placeholder="Academic session (optional), e.g. 2025/2026"
                />
              </div>

              {possibleDuplicate && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  A semester labeled <b>{label}</b> already exists in your record. You can still load it to review before replacing.
                </p>
              )}

              {/* Optional Reported GPA */}
              <div className="rounded-xl bg-muted/50 p-3">
                <label className="text-xs font-bold text-secondary">
                  GPA printed on sheet <span className="font-normal">(optional — leave blank to calculate from courses)</span>
                  <input
                    value={reportedGpa}
                    type="number"
                    min="0"
                    max="5"
                    step="0.01"
                    onChange={event => setReportedGpa(event.target.value)}
                    className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-bold text-foreground"
                    placeholder="e.g. 4.25"
                  />
                </label>
              </div>

              {/* Course-by-Course Review Table */}
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-black text-foreground">
                      Courses on your row {matricAnchor.trim() ? `(${matricAnchor.trim()})` : ''}
                    </p>
                    <p className="text-xs text-secondary">
                      Enter a score (0–100) to auto-fill the grade, or pick the letter grade directly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCourse}
                    className="flex h-9 items-center gap-1 rounded-lg bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Course
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {reviewCourses.map((course, idx) => (
                    <div
                      key={course.id}
                      className="grid grid-cols-[1.1fr_.55fr_.6fr_.6fr_auto] items-center gap-1.5 rounded-xl bg-muted/40 p-2"
                    >
                      <input
                        value={course.code}
                        onChange={event => updateCourse(course.id, 'code', event.target.value.toUpperCase())}
                        className="h-9 min-w-0 rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-foreground"
                        placeholder={`Course ${idx + 1}`}
                      />
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={course.units}
                        onChange={event => updateCourse(course.id, 'units', event.target.value)}
                        className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                        placeholder="Units"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={course.score}
                        onChange={event => updateCourse(course.id, 'score', event.target.value)}
                        className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                        placeholder="Score"
                      />
                      <select
                        value={course.grade}
                        onChange={event => updateCourse(course.id, 'grade', event.target.value)}
                        className="h-9 min-w-0 rounded-lg border border-border bg-background px-1.5 text-xs font-bold text-foreground"
                      >
                        <option value="">Grade</option>
                        {GRADES.map(grade => (
                          <option key={grade} value={grade}>
                            {grade}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeCourse(course.id)}
                        className="grid h-9 w-9 place-items-center rounded-lg text-secondary hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Remove course"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-secondary">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                Your noticeboard photo is processed on your device first — other students&apos; rows are never stored.
              </div>

              {/* Dual Action Buttons: Free Calculator Load vs Pro Direct Transcript Save */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={!canUse}
                  onClick={() =>
                    onUse({
                      label,
                      courses: reviewCourses,
                      reportedGpa: hasValidReportedGpa ? gpa : null,
                      saveToRecord: false,
                    })
                  }
                  className="h-11 w-full rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground transition hover:opacity-95 disabled:opacity-40"
                >
                  Load into GPA Calculator
                </button>

                <button
                  type="button"
                  disabled={!canUse && isPremium}
                  onClick={() => {
                    if (!isPremium) {
                      onUpgradeClick?.('Save imported results permanently to your multi-semester transcript');
                      return;
                    }
                    if (!canUse) return;
                    onUse({
                      label,
                      courses: reviewCourses,
                      reportedGpa: hasValidReportedGpa ? gpa : null,
                      saveToRecord: true,
                    });
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 text-xs font-black uppercase tracking-wider text-primary transition hover:bg-primary/15 disabled:opacity-40"
                >
                  <Crown className="h-4 w-4" />
                  <span>
                    {isPremium ? 'Save Directly to Academic Record' : 'Save to Permanent Transcript · Pro'}
                  </span>
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
