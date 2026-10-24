import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Crown,
  FileUp,
  Flame,
  Lock,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { isPremiumActive, useUserProfile } from '@/hooks/useData';
import { useAcademicRecords } from '@/hooks/useAcademicRecords';
import { AcademicResultImport } from '@/app/components/AcademicResultImport';
import { PremiumLock } from '@/app/components/PremiumLock';
import {
  type AcademicCourse,
  calculateCaExam,
  calculateCgpa,
  calculateSemester,
  calculateTargetGpa,
  createEmptyCourse,
  formatAcademicNumber,
  gradeFromScore,
  type LetterGrade,
} from '@/utils/academic';

type View = 'overview' | 'semester' | 'import' | 'planner';
type SemesterItem = {
  id: string;
  label: string;
  gpa: number;
  source: 'calculated' | 'reported';
  courses?: AcademicCourse[];
};

const grades: LetterGrade[] = ['A', 'B', 'C', 'D', 'E', 'F'];

const DEGREE_CLASSES = [
  { label: 'First Class Honours', short: 'First Class', min: 4.5, max: 5.0, color: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
  { label: 'Second Class Upper (2:1)', short: '2:1 Upper', min: 3.5, max: 4.49, color: 'text-primary', bar: 'bg-primary' },
  { label: 'Second Class Lower (2:2)', short: '2:2 Lower', min: 2.4, max: 3.49, color: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
  { label: 'Third Class', short: 'Third Class', min: 1.5, max: 2.39, color: 'text-orange-600 dark:text-orange-400', bar: 'bg-orange-500' },
  { label: 'Pass / Probation', short: 'Pass', min: 0.0, max: 1.49, color: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' },
] as const;

function getDegreeStanding(cgpaValue: number | null) {
  const effective = cgpaValue ?? 4.32;
  const current = DEGREE_CLASSES.find(item => effective >= item.min) || DEGREE_CLASSES[DEGREE_CLASSES.length - 1];
  const nextIndex = DEGREE_CLASSES.indexOf(current) - 1;
  const nextClass = nextIndex >= 0 ? DEGREE_CLASSES[nextIndex] : null;
  const gapToNext = nextClass ? Math.max(0, nextClass.min - effective) : 0;
  return { current, nextClass, gapToNext, percentage: Math.min(100, Math.max(6, (effective / 5) * 100)) };
}

const PREVIEW_SEMESTERS: SemesterItem[] = [
  {
    id: 'preview-100-1',
    label: '100L · First semester',
    gpa: 4.12,
    source: 'calculated',
    courses: [
      { id: 'p1', code: 'CSC 101', title: 'Intro to Computer Science', units: 3, grade: 'A', score: 76 },
      { id: 'p2', code: 'MTH 101', title: 'Elementary Mathematics I', units: 3, grade: 'B', score: 65 },
      { id: 'p3', code: 'PHY 101', title: 'General Physics I', units: 3, grade: 'A', score: 72 },
      { id: 'p4', code: 'GST 101', title: 'Use of English', units: 2, grade: 'B', score: 63 },
    ],
  },
  {
    id: 'preview-100-2',
    label: '100L · Second semester',
    gpa: 4.52,
    source: 'calculated',
    courses: [
      { id: 'p5', code: 'CSC 102', title: 'Problem Solving & Algorithms', units: 3, grade: 'A', score: 81 },
      { id: 'p6', code: 'MTH 102', title: 'Calculus', units: 3, grade: 'A', score: 74 },
      { id: 'p7', code: 'CHM 102', title: 'General Chemistry II', units: 3, grade: 'A', score: 70 },
      { id: 'p8', code: 'GST 102', title: 'Philosophy & Logic', units: 2, grade: 'B', score: 66 },
    ],
  },
];

export function AcademicCalculator() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const isPremium = isPremiumActive(profile);
  const records = useAcademicRecords(user?.uid, isPremium);

  const initialRequested = searchParams.get('view');
  const [view, setView] = useState<View>(
    initialRequested === 'semester' || initialRequested === 'import' || initialRequested === 'planner' || initialRequested === 'overview'
      ? initialRequested
      : 'overview'
  );
  // Track whether the user navigated into a sub-tool from the Academic Space overview in this session
  const [enteredToolFromOverview, setEnteredToolFromOverview] = useState(false);

  const [label, setLabel] = useState('Current semester');
  const [courses, setCourses] = useState<AcademicCourse[]>([
    createEmptyCourse(0),
    createEmptyCourse(1),
    createEmptyCourse(2),
  ]);
  const [temporary, setTemporary] = useState<SemesterItem[]>([]);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [reportedLabel, setReportedLabel] = useState('Previous semester');
  const [reportedGpa, setReportedGpa] = useState('');

  // CA + Exam quick estimator state
  const [caInput, setCaInput] = useState('22');
  const [examInput, setExamInput] = useState('52');

  // Target Planner state
  const [target, setTarget] = useState('4.50');
  const [futureSemesters, setFutureSemesters] = useState('2');
  const [plannerResult, setPlannerResult] = useState<{
    requiredFutureGpa: number;
    achievable: boolean;
    used: number | null;
    limit: number | null;
  } | null>(null);
  const [plannerMessage, setPlannerMessage] = useState('');
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [notice, setNotice] = useState('');

  // Scanner-app style Pro feature modal state
  const [proPromptFeature, setProPromptFeature] = useState<string | null>(null);

  useEffect(() => {
    const requested = searchParams.get('view');
    if (requested === 'semester' || requested === 'import' || requested === 'planner' || requested === 'overview') {
      setView(requested);
    } else {
      setView('overview');
    }
  }, [searchParams]);

  const switchView = (nextView: View, fromOverviewCard = false) => {
    setEnteredToolFromOverview(fromOverviewCard && nextView !== 'overview');
    setView(nextView);
    if (nextView === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ view: nextView }, { replace: true });
    }
  };

  const handleBack = () => {
    if (view !== 'overview' && enteredToolFromOverview) {
      setEnteredToolFromOverview(false);
      setView('overview');
      setSearchParams({}, { replace: true });
      return;
    }
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/profile', { replace: true });
    }
  };

  const calculation = useMemo(() => calculateSemester(courses), [courses]);
  const semesterItems = useMemo<SemesterItem[]>(
    () => [...records.semesters, ...temporary.filter(temp => !records.semesters.some(saved => saved.id === temp.id))],
    [records.semesters, temporary]
  );
  const cgpa = useMemo(() => calculateCgpa(semesterItems), [semesterItems]);
  const latest = semesterItems[semesterItems.length - 1];

  // Visual preview data for Free users so the Pro dashboard lock never looks empty or abstract
  const displaySemestersForRecord = useMemo<SemesterItem[]>(() => {
    if (isPremium) return records.semesters;
    if (semesterItems.length >= 2) return semesterItems;
    if (semesterItems.length === 1) return [PREVIEW_SEMESTERS[0], semesterItems[0]];
    return PREVIEW_SEMESTERS;
  }, [isPremium, records.semesters, semesterItems]);

  const displayCgpaForRecord = useMemo(() => calculateCgpa(displaySemestersForRecord), [displaySemestersForRecord]);
  const standing = useMemo(
    () => getDegreeStanding(isPremium ? cgpa.value : displayCgpaForRecord.value),
    [cgpa.value, displayCgpaForRecord.value, isPremium]
  );

  const carryovers = useMemo(
    () =>
      records.semesters.flatMap(record =>
        (record.courses || [])
          .filter(course => course.grade === 'F')
          .map(course => ({
            ...course,
            semester: record.label,
            resolved: records.attempts.some(
              attempt =>
                attempt.courseCode.trim().toUpperCase() === course.code.trim().toUpperCase() && attempt.grade !== 'F'
            ),
          }))
      ),
    [records.attempts, records.semesters]
  );

  const caExamPreview = useMemo(() => {
    const caNormalized = Math.min(100, Math.max(0, (Number(caInput) / 30) * 100));
    const examNormalized = Math.min(100, Math.max(0, (Number(examInput) / 70) * 100));
    return calculateCaExam(caNormalized, examNormalized);
  }, [caInput, examInput]);

  const instantTargetPreview = useMemo(
    () =>
      calculateTargetGpa(
        cgpa.semesters.length ? cgpa.semesters.map(item => item.gpa) : [4.12],
        Number(target) || 4.5,
        Number(futureSemesters) || 2
      ),
    [cgpa.semesters, futureSemesters, target]
  );

  const updateCourse = (id: string, key: keyof AcademicCourse, value: string) =>
    setCourses(previous =>
      previous.map(course => {
        if (course.id !== id) return course;
        const next = key === 'units' || key === 'score' ? (value === '' ? '' : Number(value)) : value;
        return {
          ...course,
          [key]: next,
          ...(key === 'score' && value !== '' && gradeFromScore(Number(value))
            ? { grade: gradeFromScore(Number(value))!.grade }
            : {}),
        };
      })
    );

  const addCourse = () => setCourses(previous => [...previous, createEmptyCourse(previous.length)]);
  const removeCourse = (id: string) =>
    setCourses(previous => (previous.length > 1 ? previous.filter(course => course.id !== id) : previous));

  const saveCalculation = (requireProSave = false) => {
    if (calculation.gpa === null) return;
    if (requireProSave && !isPremium) {
      setProPromptFeature('Save your semester GPA & course breakdown permanently to your Academic Record');
      return;
    }
    const item = {
      id: label.trim() || `semester-${Date.now()}`,
      label: label.trim() || 'Semester result',
      gpa: calculation.gpa,
      source: 'calculated' as const,
      courses,
    };
    if (isPremium) {
      void records
        .saveSemester(item)
        .then(() => {
          setNotice('Semester saved permanently to your Pro academic record.');
          switchView('overview');
        })
        .catch(() => setNotice('This record could not be saved. Please try again.'));
    } else {
      setTemporary(previous => [...previous.filter(record => record.id !== item.id), item]);
      setNotice('Added to your temporary session CGPA. Upgrade to Pro anytime to save it permanently.');
      switchView('overview');
    }
  };

  const addReported = () => {
    const gpa = Number(reportedGpa);
    if (!reportedLabel.trim() || !Number.isFinite(gpa) || gpa < 0 || gpa > 5) return;
    const item = { id: reportedLabel.trim(), label: reportedLabel.trim(), gpa, source: 'reported' as const };
    if (isPremium) {
      void records
        .saveSemester(item)
        .then(() => {
          setReportedGpa('');
          setNotice('Reported GPA saved to your academic record.');
        })
        .catch(() => setNotice('Could not save that semester right now.'));
    } else {
      setTemporary(previous => [...previous.filter(record => record.id !== item.id), item]);
      setReportedGpa('');
      setNotice('Reported GPA added to this session preview.');
    }
  };

  const useImportedResult = ({
    label: nextLabel,
    courses: nextCourses,
    reportedGpa: importedGpa,
    saveToRecord,
  }: {
    label: string;
    courses: AcademicCourse[];
    reportedGpa: number | null;
    saveToRecord?: boolean;
  }) => {
    setLabel(nextLabel);
    setCourses(nextCourses);
    const calculatedFromImport = calculateSemester(nextCourses);
    const effectiveGpa = calculatedFromImport.gpa ?? importedGpa;

    if (saveToRecord && isPremium && effectiveGpa !== null) {
      void records
        .saveSemester({
          id: nextLabel,
          label: nextLabel,
          gpa: effectiveGpa,
          source: calculatedFromImport.gpa !== null ? 'calculated' : 'reported',
          courses: nextCourses,
        })
        .then(() => {
          setNotice(`${nextLabel} saved directly to your academic record.`);
          switchView('overview');
        })
        .catch(() => {
          setNotice('Loaded into calculator. Review and save when ready.');
          switchView('semester');
        });
      return;
    }

    if (importedGpa !== null) {
      setTemporary(previous => [
        ...previous.filter(item => item.id !== nextLabel),
        { id: nextLabel, label: nextLabel, gpa: importedGpa, source: 'reported', courses: nextCourses },
      ]);
    }
    setNotice(
      importedGpa !== null
        ? 'Reported GPA added. Review the courses below before saving.'
        : 'Result details loaded into the GPA calculator. Review them below.'
    );
    switchView('semester');
  };

  const runPlanner = async () => {
    if (!user) return;
    setPlannerLoading(true);
    setPlannerMessage('');
    setPlannerResult(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/academic-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          target: Number(target),
          futureSemesters: Number(futureSemesters),
          semesterGpas: cgpa.semesters.map(item => item.gpa),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create that plan.');
      setPlannerResult(data);
    } catch (error: any) {
      setPlannerMessage(error.message);
    } finally {
      setPlannerLoading(false);
    }
  };

  const tabs: { id: View; label: string; icon: typeof BarChart3; badge?: string }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'semester', label: 'Calculator', icon: Calculator },
    { id: 'import', label: 'Import Result', icon: FileUp, badge: !isPremium ? 'PRO' : undefined },
    { id: 'planner', label: 'Target Plan', icon: Target, badge: !isPremium ? 'PRO' : undefined },
  ];

  return (
    <div className="min-h-screen bg-background pb-28">
      {/* Sticky Header with Unified Tab Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={handleBack}
            className="grid h-10 w-10 place-items-center rounded-full text-secondary hover:bg-muted"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[.16em] text-primary">
              {view === 'semester'
                ? 'GPA Calculator'
                : view === 'import'
                ? 'Result Slip & Noticeboard Import'
                : view === 'planner'
                ? 'CGPA Target Simulator'
                : 'Academic Space'}
            </p>
            <h1 className="truncate text-lg font-black text-foreground">
              {view === 'semester'
                ? 'Calculate your semester'
                : view === 'import'
                ? 'Import & verify result'
                : view === 'planner'
                ? 'Plan your target CGPA'
                : 'Your results & standing'}
            </h1>
          </div>
          {isPremium ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-primary">
              <Crown className="h-3 w-3" /> Pro
            </span>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/premium')}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-primary-foreground shadow-sm"
            >
              <Crown className="h-3 w-3" /> Get Pro
            </button>
          )}
        </div>

        <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-4 pb-3 scrollbar-hide">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchView(tab.id, false)}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                  active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-secondary hover:bg-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                      active ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5">
        {notice && (
          <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs font-semibold text-foreground">
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice('')} className="text-secondary hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {view === 'overview' && (
          <div className="space-y-5">
            {/* Hero CGPA Summary Card */}
            <section
              className="relative overflow-hidden rounded-3xl bg-primary p-5 text-primary-foreground shadow-sm"
              style={{
                backgroundImage: 'url(/feature-art/academic-dashboard-bg.svg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-primary-foreground/80">
                    {isPremium ? 'Official Personal Transcript' : 'Session CGPA Calculator'}
                  </p>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                    {isPremium ? 'Synced to Cloud' : 'Free Session Mode'}
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-4xl font-black tracking-tight">{formatAcademicNumber(cgpa.value)}</p>
                    <p className="mt-1 text-xs text-primary-foreground/80">
                      {cgpa.semesters.length > 0
                        ? `CGPA across ${cgpa.semesters.length} ${cgpa.semesters.length === 1 ? 'semester' : 'semesters'}`
                        : 'No semester calculated in this session yet'}
                    </p>
                  </div>
                  {latest && (
                    <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-right backdrop-blur-sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary-foreground/75">
                        Latest GPA
                      </p>
                      <p className="text-lg font-black">{latest.gpa.toFixed(2)}</p>
                    </div>
                  )}
                </div>

                {!isPremium && temporary.length > 0 && (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-black/25 px-3 py-2 backdrop-blur-sm">
                    <span className="text-[11px] font-semibold text-white/90">
                      Unsaved session result ({temporary.length} semester{temporary.length === 1 ? '' : 's'}) — will reset if you close the app.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setProPromptFeature('Save your calculated semesters permanently across devices')
                      }
                      className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-primary"
                    >
                      Save · Pro
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Quick Tool Cards (with clear Free vs Pro badges) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => switchView('semester', true)}
                className="group rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Free
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">GPA Calculator</p>
                <p className="mt-0.5 text-xs text-secondary">Enter courses, units &amp; CA/Exam scores</p>
              </button>

              <button
                type="button"
                onClick={() => switchView('import', true)}
                className="group rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-primary">
                    <Crown className="h-3 w-3" /> {isPremium ? 'Pro Active' : 'Pro Record'}
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Snap / Import Result</p>
                <p className="mt-0.5 text-xs text-secondary">Isolate your noticeboard row or PDF slip</p>
              </button>

              <button
                type="button"
                onClick={() => switchView('planner', true)}
                className="group rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Target className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-primary">
                    <Crown className="h-3 w-3" /> {isPremium ? 'Unlimited' : '3 Free / Pro'}
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Target CGPA Planner</p>
                <p className="mt-0.5 text-xs text-secondary">See exact GPA needed for First Class / 2:1</p>
              </button>
            </div>

            {/* Temporary Session Semesters (for Free users who calculated a result in this session) */}
            {!isPremium && temporary.length > 0 && (
              <section className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-foreground">Temporary Session Calculations</p>
                    <p className="text-xs text-secondary">
                      Visible for this session only. Lock them into your permanent transcript with Pro.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProPromptFeature('Save your semester history permanently across 100L–400L')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary/10 px-3 py-2 text-xs font-black text-primary hover:bg-primary/15"
                  >
                    <Crown className="h-3.5 w-3.5" /> Save All
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {temporary.map(item => (
                    <div key={item.id} className="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-foreground">{item.label}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Temporary session result · Not saved
                        </p>
                      </div>
                      <span className="text-base font-black text-primary">{item.gpa.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== PRO VISUAL DASHBOARD (Real for Pro, Visual Preview inside PremiumLock for Free!) ==================== */}
            <div>
              {!isPremium && (
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5">
                    <Crown className="h-4 w-4 text-primary" />
                    <span className="text-xs font-black uppercase tracking-wider text-foreground">
                      What You Get With PaperStack Pro
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-secondary">Interactive visual preview</span>
                </div>
              )}

              <PremiumLock
                isPremium={isPremium}
                featureName="Your permanent 100L–400L transcript, degree class standing & carryover radar"
                onAction={() => navigate('/premium')}
              >
                <div className="space-y-4">
                  {/* 1. Degree Class Standing & Honours Meter */}
                  <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Award className="h-4 w-4 text-primary" />
                          <p className="text-xs font-black uppercase tracking-wider text-secondary">
                            Degree Class Standing
                          </p>
                        </div>
                        <h3 className={`mt-1 text-base font-black ${standing.current.color}`}>
                          {standing.current.label}
                        </h3>
                      </div>
                      <div className="rounded-xl bg-muted px-3 py-1.5 text-right">
                        <p className="text-[10px] font-bold uppercase text-secondary">Standing CGPA</p>
                        <p className="text-sm font-black text-foreground">
                          {formatAcademicNumber(isPremium ? cgpa.value : displayCgpaForRecord.value)} / 5.00
                        </p>
                      </div>
                    </div>

                    {/* Visual Progress Bar with Degree Class Threshold Ticks */}
                    <div className="mt-3">
                      <div className="relative h-3 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${standing.current.bar}`}
                          style={{ width: `${standing.percentage}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[10px] font-bold text-secondary">
                        <span>1.50 (3rd)</span>
                        <span>2.40 (2:2)</span>
                        <span>3.50 (2:1)</span>
                        <span className="text-emerald-600 dark:text-emerald-400">4.50 (1st Class)</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-xs">
                      {standing.nextClass ? (
                        <span className="font-semibold text-foreground">
                          You are <b>{standing.gapToNext.toFixed(2)} CGPA points</b> away from{' '}
                          <b>{standing.nextClass.short}</b> ({standing.nextClass.min.toFixed(2)}).
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          You are in the <b>First Class Honours</b> bracket (4.50+). Keep this momentum!
                        </span>
                      )}
                      <TrendingUp className="h-4 w-4 shrink-0 text-primary" />
                    </div>
                  </section>

                  {/* 2. Multi-Semester GPA Trajectory & Saved Transcript */}
                  <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-black text-foreground">Saved Semester Transcript &amp; Trend</p>
                        <p className="mt-0.5 text-xs text-secondary">
                          Every semester GPA, unit load, and course breakdown saved in one place.
                        </p>
                      </div>
                      <BookOpen className="h-5 w-5 text-primary" />
                    </div>

                    {displaySemestersForRecord.length > 0 ? (
                      <>
                        {/* Visual Bar Trend across Semesters */}
                        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          {displaySemestersForRecord.map((item, index) => {
                            const prev = index > 0 ? displaySemestersForRecord[index - 1] : null;
                            const diff = prev ? item.gpa - prev.gpa : null;
                            return (
                              <div key={item.id} className="rounded-xl border border-border/70 bg-muted/40 p-3">
                                <div className="flex items-center justify-between gap-1">
                                  <p className="truncate text-[11px] font-bold text-secondary">{item.label}</p>
                                  {isPremium && (
                                    <button
                                      type="button"
                                      onClick={() => void records.deleteSemester(item.id)}
                                      className="text-secondary/60 hover:text-rose-600"
                                      aria-label={`Delete ${item.label}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                                <div className="mt-1.5 flex items-baseline justify-between">
                                  <p className="text-xl font-black text-foreground">{item.gpa.toFixed(2)}</p>
                                  {diff !== null && (
                                    <span
                                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                                        diff >= 0
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {diff >= 0 ? '↑ +' : '↓ '}
                                      {diff.toFixed(2)}
                                    </span>
                                  )}
                                </div>
                                {item.courses && item.courses.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1">
                                    {item.courses.slice(0, 4).map(course => (
                                      <span
                                        key={course.id}
                                        className="rounded bg-background px-1.5 py-0.5 text-[10px] font-bold text-foreground border border-border/60"
                                      >
                                        {course.code || 'Course'}: {course.grade || '—'}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="mt-4 rounded-xl bg-muted/50 px-4 py-5 text-center">
                        <p className="text-sm font-bold text-foreground">Your Pro transcript is ready</p>
                        <p className="mt-1 text-xs text-secondary">
                          Calculate or import your first semester result to start tracking your multi-semester trend.
                        </p>
                      </div>
                    )}
                  </section>

                  {/* 3. Carryover & Retake Radar */}
                  <section className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-4 dark:border-rose-500/25 dark:bg-rose-500/10">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-black text-rose-900 dark:text-rose-200">
                          Carryover &amp; Retake Radar
                        </p>
                        <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
                          Automatically flags any failed course (F) and tracks whether a later semester cleared it.
                        </p>
                      </div>
                      <Flame className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                    </div>

                    {isPremium ? (
                      carryovers.length > 0 ? (
                        <div className="mt-3 space-y-2">
                          {carryovers.map(course => (
                            <div
                              key={`${course.semester}-${course.id}`}
                              className="flex items-center justify-between gap-2 rounded-xl bg-background/90 px-3 py-2.5 text-xs shadow-sm"
                            >
                              <div>
                                <span className="font-black text-foreground">{course.code || 'Course'}</span>
                                <span className="ml-2 text-secondary">
                                  ({course.units || 0} units · {course.semester})
                                </span>
                              </div>
                              {course.resolved ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" /> Cleared in retake
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void records.saveAttempt({
                                      id: `retake-${course.code}`,
                                      courseCode: course.code,
                                      grade: 'C',
                                      semesterLabel: 'Retake cleared',
                                    })
                                  }
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white hover:bg-rose-700"
                                >
                                  Mark Cleared
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center gap-2 rounded-xl bg-background/80 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Zero outstanding carryovers across your saved semesters.</span>
                        </div>
                      )
                    ) : (
                      /* Visual Preview for Free Users inside PremiumLock */
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between rounded-xl bg-background/90 px-3 py-2 text-xs">
                          <span>
                            <b className="text-foreground">CHM 101</b>
                            <span className="ml-2 text-secondary">3 Units · 100L First semester</span>
                          </span>
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                            Needs retake
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-background/90 px-3 py-2 text-xs">
                          <span>
                            <b className="text-foreground">GST 105</b>
                            <span className="ml-2 text-secondary">2 Units · 100L First semester</span>
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                            Cleared in 200L (B)
                          </span>
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              </PremiumLock>
            </div>
          </div>
        )}

        {/* ==================== SEMESTER CALCULATOR TAB ==================== */}
        {view === 'semester' && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-border bg-card p-4">
              <label className="text-xs font-bold text-secondary">
                Semester name
                <input
                  value={label}
                  onChange={event => setLabel(event.target.value)}
                  className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
                  placeholder="e.g. 200L · First semester"
                />
              </label>
            </section>

            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-black text-foreground">Course results</p>
                  <p className="mt-1 text-xs text-secondary">Score is optional. Typing a score (0–100) sets its grade automatically.</p>
                </div>
                <button
                  type="button"
                  onClick={addCourse}
                  className="flex h-9 items-center gap-1 rounded-lg bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15"
                >
                  <Plus className="h-3.5 w-3.5" /> Course
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {courses.map((course, index) => (
                  <div key={course.id} className="rounded-xl bg-muted/50 p-3">
                    <div className="grid grid-cols-[1.2fr_.55fr_.65fr_auto] gap-2">
                      <input
                        value={course.code}
                        onChange={event => updateCourse(course.id, 'code', event.target.value.toUpperCase())}
                        className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                        placeholder="Code (e.g. CSC 201)"
                      />
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={course.units}
                        onChange={event => updateCourse(course.id, 'units', event.target.value)}
                        className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                        placeholder="Units"
                      />
                      <select
                        value={course.grade}
                        onChange={event => updateCourse(course.id, 'grade', event.target.value)}
                        className="h-10 min-w-0 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground"
                      >
                        <option value="">Grade</option>
                        {grades.map(grade => (
                          <option key={grade}>{grade}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeCourse(course.id)}
                        className="h-10 w-10 rounded-lg text-secondary hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remove course ${index + 1}`}
                      >
                        <Trash2 className="mx-auto h-4 w-4" />
                      </button>
                    </div>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] font-bold text-secondary">
                        Add course title or raw score (0–100)
                      </summary>
                      <div className="mt-2 grid grid-cols-[1fr_.7fr] gap-2">
                        <input
                          value={course.title}
                          onChange={event => updateCourse(course.id, 'title', event.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                          placeholder="Course title"
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={course.score}
                          onChange={event => updateCourse(course.id, 'score', event.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                          placeholder="Score / 100"
                        />
                      </div>
                    </details>
                  </div>
                ))}
              </div>
            </section>

            {calculation.errors.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                {[...new Set(calculation.errors)].slice(0, 3).map(error => (
                  <p key={error}>{error}</p>
                ))}
              </div>
            )}

            {/* Calculated GPA Result Card with Free + Pro Actions */}
            <section className="rounded-2xl bg-foreground p-4 text-background">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs font-bold text-background/65">Semester GPA</p>
                  <p className="mt-1 text-4xl font-black">{formatAcademicNumber(calculation.gpa)}</p>
                </div>
                <p className="text-right text-xs text-background/65">
                  {calculation.totalUnits} credit units
                  <br />
                  {calculation.totalWeightedPoints.toFixed(2)} quality points
                </p>
              </div>

              {isPremium ? (
                <button
                  type="button"
                  disabled={calculation.gpa === null}
                  onClick={() => saveCalculation(true)}
                  className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-black text-primary-foreground disabled:opacity-40"
                >
                  <Crown className="h-4 w-4" /> Save semester to Pro Record
                </button>
              ) : (
                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    disabled={calculation.gpa === null}
                    onClick={() => saveCalculation(false)}
                    className="h-11 w-full rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground disabled:opacity-40"
                  >
                    Use in temporary CGPA (this session)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProPromptFeature('Save this semester permanently to your 100L–400L Academic Record & track carryovers')
                    }
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-black uppercase tracking-wider text-background transition hover:bg-white/15"
                  >
                    <Crown className="h-4 w-4 text-primary" />
                    <span>Save Permanently to Academic Record · Pro</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowBreakdown(value => !value)}
                className="mt-2 flex h-10 w-full items-center justify-center gap-2 text-xs font-bold text-background/75"
              >
                Point breakdown <ChevronDown className={`h-4 w-4 transition-transform ${showBreakdown ? 'rotate-180' : ''}`} />
              </button>
              {showBreakdown && (
                <div className="mt-3 border-t border-white/15 pt-3 text-xs">
                  {calculation.courses.map(item => (
                    <div key={item.course.id} className="flex justify-between py-1">
                      <span>
                        {item.course.code || 'Untitled'} · {item.course.grade || '—'} ({item.course.units || 0}u)
                      </span>
                      <span>{item.weightedPoints.toFixed(2)} pts</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* CA (30) + Exam (70) Quick Grade Estimator */}
            <section className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-black text-foreground">CA + Exam Score Checker (30 / 70)</p>
                  <p className="mt-0.5 text-xs text-secondary">
                    Check what your Continuous Assessment (out of 30) and Exam (out of 70) add up to.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 items-center gap-2.5">
                <label className="text-[11px] font-bold text-secondary">
                  CA Score (/30)
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={caInput}
                    onChange={event => setCaInput(event.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
                <label className="text-[11px] font-bold text-secondary">
                  Exam Score (/70)
                  <input
                    type="number"
                    min="0"
                    max="70"
                    value={examInput}
                    onChange={event => setExamInput(event.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
                <div className="rounded-xl bg-primary/10 px-3 py-2 text-center">
                  <p className="text-[10px] font-bold uppercase text-secondary">Total &amp; Grade</p>
                  <p className="text-base font-black text-primary">
                    {caExamPreview.total !== null ? `${Math.round(caExamPreview.total)}% · ${caExamPreview.grade || 'F'}` : '--'}
                  </p>
                </div>
              </div>
            </section>

            {/* Quick Reported GPA Adder */}
            <section className="rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-black text-foreground">Add a known past semester GPA</p>
              <p className="mt-1 text-xs text-secondary">
                Already know a past semester&apos;s GPA without entering every course? Add it here.
              </p>
              <div className="mt-3 grid grid-cols-[1fr_.6fr_auto] gap-2">
                <input
                  value={reportedLabel}
                  onChange={event => setReportedLabel(event.target.value)}
                  className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  placeholder="e.g. 100L · First semester"
                />
                <input
                  value={reportedGpa}
                  onChange={event => setReportedGpa(event.target.value)}
                  type="number"
                  min="0"
                  max="5"
                  step="0.01"
                  className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  placeholder="GPA (0–5)"
                />
                <button
                  type="button"
                  onClick={addReported}
                  className="h-10 rounded-lg bg-primary px-3.5 text-xs font-black text-primary-foreground"
                >
                  Add
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ==================== IMPORT RESULT TAB ==================== */}
        {view === 'import' && (
          <div>
            <div className="mb-4">
              <h2 className="text-xl font-black text-foreground">Import &amp; Verify Your Result</h2>
              <p className="mt-1 text-xs leading-relaxed text-secondary">
                Snap your row on a school noticeboard or upload a result PDF. Isolate your row so other students&apos; scores never mix with yours.
              </p>
            </div>
            <AcademicResultImport
              onUse={useImportedResult}
              existingLabels={semesterItems.map(item => item.label)}
              isPremium={isPremium}
              onUpgradeClick={reason =>
                setProPromptFeature(reason || 'Save imported results permanently to your Academic Record')
              }
            />
          </div>
        )}

        {/* ==================== TARGET PLANNER TAB ==================== */}
        {view === 'planner' && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-foreground">Degree Class &amp; CGPA Target Simulator</p>
                  <p className="mt-1 text-xs leading-5 text-secondary">
                    {isPremium
                      ? 'Pro unlocked: Run unlimited graduation & semester target simulations.'
                      : 'Pick a target class or CGPA below. Free includes 3 verified simulations per month; Pro is unlimited.'}
                  </p>
                </div>
                <Target className="h-5 w-5 shrink-0 text-primary" />
              </div>

              {/* Quick Degree Class Target Pills */}
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { label: 'First Class (4.50)', val: '4.50' },
                  { label: 'Strong 2:1 (4.00)', val: '4.00' },
                  { label: '2:1 Boundary (3.50)', val: '3.50' },
                  { label: '2:2 Boundary (2.40)', val: '2.40' },
                ].map(preset => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setTarget(preset.val)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      target === preset.val
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-secondary hover:text-foreground'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="text-xs font-bold text-secondary">
                  Target CGPA
                  <input
                    value={target}
                    onChange={event => setTarget(event.target.value)}
                    type="number"
                    min="0"
                    max="5"
                    step="0.01"
                    className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
                  />
                </label>
                <label className="text-xs font-bold text-secondary">
                  Future semesters left
                  <input
                    value={futureSemesters}
                    onChange={event => setFutureSemesters(event.target.value)}
                    type="number"
                    min="1"
                    max="20"
                    className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={plannerLoading}
                onClick={runPlanner}
                className="mt-4 h-11 w-full rounded-xl bg-primary text-sm font-black text-primary-foreground disabled:opacity-50"
              >
                {plannerLoading ? 'Calculating pathway…' : 'Calculate Required GPA'}
              </button>

              {plannerMessage && <p className="mt-3 text-xs font-semibold text-rose-600">{plannerMessage}</p>}

              {plannerResult && (
                <div
                  className={`mt-4 rounded-xl p-4 ${
                    plannerResult.achievable
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200'
                      : 'border border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200'
                  }`}
                >
                  <p className="text-sm font-black">
                    {plannerResult.achievable
                      ? `You need an average GPA of ${plannerResult.requiredFutureGpa.toFixed(2)} over your next ${futureSemesters} semester${
                          Number(futureSemesters) === 1 ? '' : 's'
                        } to reach ${Number(target).toFixed(2)}.`
                      : `Reaching ${Number(target).toFixed(2)} in ${futureSemesters} semester${
                          Number(futureSemesters) === 1 ? '' : 's'
                        } would require ${plannerResult.requiredFutureGpa.toFixed(2)} GPA (above the 5.00 max). Try increasing the number of semesters.`}
                  </p>
                  {plannerResult.limit && (
                    <p className="mt-1.5 text-xs opacity-80">
                      {plannerResult.used}/{plannerResult.limit} free monthly target scenarios used.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Pro Multi-Semester Graduation Pathway Visual Card (Scanner-App Style Tease for Free Users) */}
            <PremiumLock
              isPremium={isPremium}
              compact={true}
              featureName="Unlimited CGPA simulations & semester-by-semester graduation roadmap"
              onAction={() => navigate('/premium')}
            >
              <section className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-primary">Pro Graduation Roadmap</p>
                    <h4 className="mt-0.5 text-sm font-black text-foreground">
                      Semester-by-Semester Target Breakdown
                    </h4>
                  </div>
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[1, 2, 3].map(semNum => {
                    const req =
                      instantTargetPreview.requiredFutureGpa !== null
                        ? Math.min(5, Math.max(0, instantTargetPreview.requiredFutureGpa))
                        : 4.45;
                    return (
                      <div key={semNum} className="rounded-xl bg-muted/50 p-2.5">
                        <p className="text-[10px] font-bold text-secondary">Next Sem {semNum}</p>
                        <p className="mt-1 text-base font-black text-foreground">{req.toFixed(2)} GPA</p>
                        <p className="text-[10px] font-semibold text-primary">
                          {req >= 4.5 ? 'Mostly A grades' : req >= 3.8 ? 'Mix of A & B' : 'Steady B / C mix'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            </PremiumLock>
          </div>
        )}
      </main>

      {/* Scanner-App Style Pro Feature Modal when a Free User Clicks a Pro Action */}
      {proPromptFeature && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setProPromptFeature(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Lock className="h-6 w-6" />
              </div>
              <button
                type="button"
                onClick={() => setProPromptFeature(null)}
                className="rounded-full p-1.5 text-secondary hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-primary">
                <Crown className="h-3 w-3" /> PaperStack Pro Feature
              </span>
              <h3 className="mt-2 text-lg font-black text-foreground">{proPromptFeature}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                The calculator is free whenever you need a quick GPA check. Upgrade to <b>PaperStack Pro</b> to unlock your permanent academic record:
              </p>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl bg-muted/50 p-3.5 text-xs">
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Save every semester (100L–400L) permanently in the cloud</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Live Degree Class standing meter (First Class / 2:1 progress)</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Automatic carryover &amp; retake tracking + unlimited CGPA plans</span>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setProPromptFeature(null)}
                className="h-11 flex-1 rounded-xl border border-border text-xs font-bold text-secondary hover:bg-muted"
              >
                Keep using free
              </button>
              <button
                type="button"
                onClick={() => {
                  setProPromptFeature(null);
                  navigate('/premium');
                }}
                className="flex h-11 flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground shadow-lg shadow-primary/25"
              >
                <Crown className="h-4 w-4" /> See Pro Plans
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AcademicCalculator;
