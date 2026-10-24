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
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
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
type AcademicSpaceTab = Exclude<View, 'semester'>;
type SemesterItem = {
  id: string;
  label: string;
  gpa: number;
  source: 'calculated' | 'reported';
  courses?: AcademicCourse[];
};

const grades: LetterGrade[] = ['A', 'B', 'C', 'D', 'E', 'F'];

const DEGREE_CLASSES = [
  { label: 'First Class (4.50 – 5.00)', short: 'First Class', min: 4.5, max: 5.0, color: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
  { label: 'Second Class Upper · 2:1 (3.50 – 4.49)', short: 'Second Class Upper (2:1)', min: 3.5, max: 4.49, color: 'text-primary', bar: 'bg-primary' },
  { label: 'Second Class Lower · 2:2 (2.40 – 3.49)', short: 'Second Class Lower (2:2)', min: 2.4, max: 3.49, color: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
  { label: 'Third Class (1.50 – 2.39)', short: 'Third Class', min: 1.5, max: 2.39, color: 'text-orange-600 dark:text-orange-400', bar: 'bg-orange-500' },
  { label: 'Pass (0.00 – 1.49)', short: 'Pass', min: 0.0, max: 1.49, color: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' },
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
      { id: 'p1', code: 'CSC 101', title: 'Introduction to Computer Science', units: 3, grade: 'A', score: 76 },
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
      { id: 'p5', code: 'CSC 102', title: 'Problem Solving', units: 3, grade: 'A', score: 81 },
      { id: 'p6', code: 'MTH 102', title: 'Calculus', units: 3, grade: 'A', score: 74 },
      { id: 'p7', code: 'CHM 102', title: 'General Chemistry II', units: 3, grade: 'A', score: 70 },
      { id: 'p8', code: 'GST 102', title: 'Philosophy and Logic', units: 2, grade: 'B', score: 66 },
    ],
  },
];

export function AcademicCalculator() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const isPremium = isPremiumActive(profile);
  const records = useAcademicRecords(user?.uid, isPremium);

  const resolveView = (): View => {
    if (location.pathname === '/calculator') return 'semester';
    const requested = searchParams.get('view');
    if (requested === 'semester' || requested === 'import' || requested === 'planner' || requested === 'overview') {
      return requested;
    }
    return 'overview';
  };

  const [view, setView] = useState<View>(resolveView);
  const [enteredCalculatorFromAcademicSpace, setEnteredCalculatorFromAcademicSpace] = useState(false);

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

  const [caInput, setCaInput] = useState('22');
  const [examInput, setExamInput] = useState('52');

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

  const [proPromptFeature, setProPromptFeature] = useState<string | null>(null);

  useEffect(() => {
    setView(resolveView());
  }, [location.pathname, searchParams]);

  const switchAcademicSpaceTab = (nextTab: AcademicSpaceTab) => {
    setEnteredCalculatorFromAcademicSpace(false);
    setView(nextTab);
    if (nextTab === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ view: nextTab }, { replace: true });
    }
  };

  const openCalculatorFromAcademicSpace = () => {
    setEnteredCalculatorFromAcademicSpace(true);
    setView('semester');
    setSearchParams({ view: 'semester' }, { replace: true });
  };

  const handleBack = () => {
    if (view === 'semester' && enteredCalculatorFromAcademicSpace) {
      setEnteredCalculatorFromAcademicSpace(false);
      setView('overview');
      setSearchParams({}, { replace: true });
      return;
    }
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(view === 'semester' ? '/explore' : '/profile', { replace: true });
    }
  };

  const calculation = useMemo(() => calculateSemester(courses), [courses]);
  const semesterItems = useMemo<SemesterItem[]>(
    () => [...records.semesters, ...temporary.filter(temp => !records.semesters.some(saved => saved.id === temp.id))],
    [records.semesters, temporary]
  );
  const cgpa = useMemo(() => calculateCgpa(semesterItems), [semesterItems]);
  const latest = semesterItems[semesterItems.length - 1];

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

  const addCalculatedSemesterToCgpa = () => {
    if (calculation.gpa === null) return;
    const item = {
      id: label.trim() || `semester-${Date.now()}`,
      label: label.trim() || 'Calculated semester',
      gpa: calculation.gpa,
      source: 'calculated' as const,
      courses,
    };
    setTemporary(previous => [...previous.filter(record => record.id !== item.id), item]);
    setNotice(`Added "${item.label}" (${item.gpa.toFixed(2)} GPA) to the CGPA calculation below.`);
  };

  const saveCalculationToAccount = () => {
    if (calculation.gpa === null) return;
    if (!isPremium) {
      setProPromptFeature('Save your semester results with Pro');
      return;
    }
    const item = {
      id: label.trim() || `semester-${Date.now()}`,
      label: label.trim() || 'Semester result',
      gpa: calculation.gpa,
      source: 'calculated' as const,
      courses,
    };
    void records
      .saveSemester(item)
      .then(() => {
        setNotice(`Saved "${item.label}" to your Academic Space records.`);
      })
      .catch(() => setNotice('Could not save this semester. Please try again.'));
  };

  const addReported = () => {
    const gpa = Number(reportedGpa);
    if (!reportedLabel.trim() || !Number.isFinite(gpa) || gpa < 0 || gpa > 5) {
      setNotice('Enter a semester name and a GPA between 0.00 and 5.00.');
      return;
    }
    const item = { id: reportedLabel.trim(), label: reportedLabel.trim(), gpa, source: 'reported' as const };
    setTemporary(previous => [...previous.filter(record => record.id !== item.id), item]);
    setReportedGpa('');
    setNotice(`Added "${item.label}" (${item.gpa.toFixed(2)} GPA) to your CGPA calculation.`);
  };

  const removeSemesterFromCgpa = (id: string) => {
    const isSavedRecord = records.semesters.some(item => item.id === id);
    if (isSavedRecord && isPremium) {
      void records.deleteSemester(id);
    } else {
      setTemporary(previous => previous.filter(item => item.id !== id));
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
          setNotice(`Saved "${nextLabel}" to your Academic Space.`);
          switchAcademicSpaceTab('overview');
        })
        .catch(() => {
          setNotice('Opened in the GPA Calculator. Check the courses below and save when ready.');
          openCalculatorFromAcademicSpace();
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
        ? 'GPA added. Check the courses below to calculate your full semester breakdown.'
        : 'Courses loaded into the GPA Calculator. Check the details below.'
    );
    openCalculatorFromAcademicSpace();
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
      if (!response.ok) throw new Error(data.error || 'Could not calculate that target plan.');
      setPlannerResult(data);
    } catch (error: any) {
      setPlannerMessage(error.message);
    } finally {
      setPlannerLoading(false);
    }
  };

  const academicSpaceTabs: { id: AcademicSpaceTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'import', label: 'Import Result', icon: FileUp },
    { id: 'planner', label: 'Target Plan', icon: Target },
  ];

  const isStandaloneCalculator = view === 'semester';

  return (
    <div className="min-h-screen bg-background pb-28">
      {/* Header: Standalone Calculator vs Academic Space */}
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
              {isStandaloneCalculator ? 'GPA Calculator' : 'Academic Space'}
            </p>
            <h1 className="truncate text-lg font-black text-foreground">
              {isStandaloneCalculator ? 'Calculate GPA & CGPA' : 'Your Academic Records'}
            </h1>
          </div>

          {isStandaloneCalculator ? (
            <button
              type="button"
              onClick={() => {
                setEnteredCalculatorFromAcademicSpace(false);
                navigate('/academic');
              }}
              className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:border-primary"
            >
              Saved results
            </button>
          ) : isPremium ? (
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

        {/* Academic Space Navigation Tabs ONLY appear in Academic Space, NEVER in the standalone GPA Calculator */}
        {!isStandaloneCalculator && (
          <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-4 pb-3 scrollbar-hide">
            {academicSpaceTabs.map(tab => {
              const Icon = tab.icon;
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchAcademicSpaceTab(tab.id)}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                    active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-secondary hover:bg-muted'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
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

        {/* ==================== STANDALONE GPA & CGPA CALCULATOR ==================== */}
        {isStandaloneCalculator && (
          <div className="space-y-5">
            {/* Step 1: Semester GPA Calculator */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-foreground">1. Calculate Semester GPA</h2>
                  <p className="mt-0.5 text-xs text-secondary">
                    Enter your courses, credit units, and grades to calculate your GPA for one semester.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addCourse}
                  className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15"
                >
                  <Plus className="h-3.5 w-3.5" /> Add course
                </button>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-bold text-secondary">
                  Semester name (optional)
                  <input
                    value={label}
                    onChange={event => setLabel(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                    placeholder="e.g. 200L First semester"
                  />
                </label>
              </div>

              <div className="mt-4 space-y-2.5">
                {courses.map((course, index) => (
                  <div key={course.id} className="rounded-xl bg-muted/50 p-3">
                    <div className="grid grid-cols-[1.2fr_.55fr_.65fr_auto] gap-2">
                      <input
                        value={course.code}
                        onChange={event => updateCourse(course.id, 'code', event.target.value.toUpperCase())}
                        className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                        placeholder="Course code"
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
                        Add course title or score (0–100)
                      </summary>
                      <div className="mt-2 grid grid-cols-[1fr_.7fr] gap-2">
                        <input
                          value={course.title}
                          onChange={event => updateCourse(course.id, 'title', event.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                          placeholder="Course title (optional)"
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={course.score}
                          onChange={event => updateCourse(course.id, 'score', event.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                          placeholder="Score (0–100)"
                        />
                      </div>
                    </details>
                  </div>
                ))}
              </div>

              {calculation.errors.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  {[...new Set(calculation.errors)].slice(0, 3).map(error => (
                    <p key={error}>{error}</p>
                  ))}
                </div>
              )}

              {/* Semester GPA Result & Breakdown */}
              <div className="mt-4 rounded-2xl bg-foreground p-4 text-background">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-xs font-bold text-background/70">Semester GPA</p>
                    <p className="mt-1 text-4xl font-black">{formatAcademicNumber(calculation.gpa)}</p>
                  </div>
                  <p className="text-right text-xs text-background/70">
                    {calculation.totalUnits} credit units
                    <br />
                    {calculation.totalWeightedPoints.toFixed(2)} grade points
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    disabled={calculation.gpa === null}
                    onClick={addCalculatedSemesterToCgpa}
                    className="h-11 w-full rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground disabled:opacity-40"
                  >
                    Add semester to CGPA below
                  </button>

                  <button
                    type="button"
                    disabled={calculation.gpa === null && isPremium}
                    onClick={saveCalculationToAccount}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-black uppercase tracking-wider text-background transition hover:bg-white/15 disabled:opacity-40"
                  >
                    <Crown className="h-4 w-4 text-primary" />
                    <span>
                      {isPremium ? 'Save semester to Academic Space' : 'Save semester results with Pro'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowBreakdown(value => !value)}
                  className="mt-2 flex h-10 w-full items-center justify-center gap-2 text-xs font-bold text-background/80"
                >
                  {showBreakdown ? 'Hide calculation breakdown' : 'Show calculation breakdown'}
                  <ChevronDown className={`h-4 w-4 transition-transform ${showBreakdown ? 'rotate-180' : ''}`} />
                </button>
                {showBreakdown && (
                  <div className="mt-3 border-t border-white/15 pt-3 text-xs">
                    <p className="mb-2 text-[11px] text-background/70">
                      Formula: Total grade points ({calculation.totalWeightedPoints.toFixed(2)}) ÷ Total credit units ({calculation.totalUnits})
                    </p>
                    {calculation.courses.map((item, idx) => (
                      <div key={item.course.id} className="flex justify-between py-1">
                        <span>
                          {item.course.code || `Course ${idx + 1}`} · {item.course.units || 0} units × {item.points} pts ({item.course.grade || '—'})
                        </span>
                        <span>{item.weightedPoints.toFixed(2)} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Step 2: Overall CGPA Calculator (Right on the same page!) */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-foreground">2. Calculate Overall CGPA</h2>
                  <p className="mt-0.5 text-xs text-secondary">
                    Add two or more semester GPAs to calculate your cumulative GPA.
                  </p>
                </div>
                <div className="rounded-xl bg-primary/10 px-3.5 py-2 text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Overall CGPA</p>
                  <p className="text-2xl font-black text-primary">{formatAcademicNumber(cgpa.value)}</p>
                </div>
              </div>

              {cgpa.semesters.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-bold text-secondary">
                    Included semesters ({cgpa.semesters.length}) · Average of semester GPAs:
                  </p>
                  {cgpa.semesters.map(item => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-foreground">{item.label}</p>
                        <p className="text-[10px] font-semibold text-secondary">
                          {item.source === 'calculated' ? 'Calculated from courses' : 'Entered GPA'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-black text-primary">{item.gpa.toFixed(2)}</span>
                        <button
                          type="button"
                          onClick={() => removeSemesterFromCgpa(item.id)}
                          className="text-secondary hover:text-rose-600"
                          aria-label={`Remove ${item.label}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-muted/50 px-3.5 py-3 text-xs text-secondary">
                  No semesters added yet. Calculate a semester above or enter a past semester GPA below to calculate your CGPA.
                </p>
              )}

              <div className="mt-4 border-t border-border pt-4">
                <p className="text-xs font-bold text-foreground">Add another semester GPA</p>
                <p className="mt-0.5 text-xs text-secondary">
                  Enter a semester GPA you already know without typing every course.
                </p>
                <div className="mt-2.5 grid grid-cols-[1fr_.6fr_auto] gap-2">
                  <input
                    value={reportedLabel}
                    onChange={event => setReportedLabel(event.target.value)}
                    className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                    placeholder="e.g. 100L First semester"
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
                    Add semester
                  </button>
                </div>
              </div>
            </section>

            {/* Step 3: CA & Exam Score Calculator */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <h2 className="text-sm font-black text-foreground">CA &amp; Exam Score Calculator (30 / 70)</h2>
              <p className="mt-0.5 text-xs text-secondary">
                Enter your CA score (out of 30) and Exam score (out of 70) to see your total score and grade.
              </p>
              <div className="mt-3 grid grid-cols-3 items-center gap-2.5">
                <label className="text-[11px] font-bold text-secondary">
                  CA score (/30)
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
                  Exam score (/70)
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
          </div>
        )}

        {/* ==================== ACADEMIC SPACE: OVERVIEW TAB ==================== */}
        {view === 'overview' && (
          <div className="space-y-5">
            {/* Summary Card */}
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
                  <p className="text-xs font-bold text-primary-foreground/80">Current CGPA</p>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                    {isPremium ? 'Saved to account' : 'Free preview'}
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-4xl font-black tracking-tight">{formatAcademicNumber(cgpa.value)}</p>
                    <p className="mt-1 text-xs text-primary-foreground/80">
                      {cgpa.semesters.length > 0
                        ? `Calculated from ${cgpa.semesters.length} ${cgpa.semesters.length === 1 ? 'semester' : 'semesters'}`
                        : 'No semesters added yet'}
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

                <p className="mt-3 text-xs text-primary-foreground/80">
                  {isPremium
                    ? 'Your saved semester results, GPA progress, and carryover courses.'
                    : 'Calculate your GPA for free anytime. Save your semester results with Pro.'}
                </p>
              </div>
            </section>

            {/* Academic Space Action Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={openCalculatorFromAcademicSpace}
                className="rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Free
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Open GPA Calculator</p>
                <p className="mt-0.5 text-xs text-secondary">Enter courses and grades to calculate GPA or CGPA</p>
              </button>

              <button
                type="button"
                onClick={() => switchAcademicSpaceTab('import')}
                className="rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <FileUp className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Import Result</p>
                <p className="mt-0.5 text-xs text-secondary">Import your result PDF or a photo of your result row</p>
              </button>

              <button
                type="button"
                onClick={() => switchAcademicSpaceTab('planner')}
                className="rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Target className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Plan Target CGPA</p>
                <p className="mt-0.5 text-xs text-secondary">Plan the GPA you need in future semesters</p>
              </button>
            </div>

            {/* Unsaved Session Results (Free users) */}
            {!isPremium && temporary.length > 0 && (
              <section className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-foreground">Semesters from this session</p>
                    <p className="text-xs text-secondary">
                      These results are only stored for this session. Save them to your account with Pro.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProPromptFeature('Save your semester results with Pro')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary/10 px-3 py-2 text-xs font-black text-primary hover:bg-primary/15"
                  >
                    <Crown className="h-3.5 w-3.5" /> Save with Pro
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {temporary.map(item => (
                    <div key={item.id} className="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-bold text-foreground">{item.label}</p>
                        <p className="text-[10px] font-semibold text-secondary">
                          {item.source === 'calculated' ? 'Calculated from courses' : 'Entered GPA'} · Not saved to account
                        </p>
                      </div>
                      <span className="text-base font-black text-primary">{item.gpa.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Saved Academic Records & Carryover Tracking */}
            <div>
              {!isPremium && (
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5">
                    <Crown className="h-4 w-4 text-primary" />
                    <span className="text-xs font-black uppercase tracking-wider text-foreground">
                      Included with PaperStack Pro
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-secondary">Preview</span>
                </div>
              )}

              <PremiumLock
                isPremium={isPremium}
                featureName="Save your semester results and track carryover courses with Pro"
                onAction={() => navigate('/premium')}
              >
                <div className="space-y-4">
                  {/* Degree Class Standing */}
                  <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Award className="h-4 w-4 text-primary" />
                          <p className="text-xs font-black uppercase tracking-wider text-secondary">
                            Degree Class
                          </p>
                        </div>
                        <h3 className={`mt-1 text-base font-black ${standing.current.color}`}>
                          {standing.current.label}
                        </h3>
                      </div>
                      <div className="rounded-xl bg-muted px-3 py-1.5 text-right">
                        <p className="text-[10px] font-bold uppercase text-secondary">CGPA</p>
                        <p className="text-sm font-black text-foreground">
                          {formatAcademicNumber(isPremium ? cgpa.value : displayCgpaForRecord.value)} / 5.00
                        </p>
                      </div>
                    </div>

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
                          You need <b>+{standing.gapToNext.toFixed(2)} CGPA points</b> to reach{' '}
                          <b>{standing.nextClass.short}</b> ({standing.nextClass.min.toFixed(2)}).
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          Your CGPA is in the <b>First Class</b> range (4.50 – 5.00).
                        </span>
                      )}
                      <TrendingUp className="h-4 w-4 shrink-0 text-primary" />
                    </div>
                  </section>

                  {/* Saved Semester Results */}
                  <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-black text-foreground">Saved Semester Results</p>
                        <p className="mt-0.5 text-xs text-secondary">
                          View your saved semesters, course grades, and GPA changes over time.
                        </p>
                      </div>
                      <BookOpen className="h-5 w-5 text-primary" />
                    </div>

                    {displaySemestersForRecord.length > 0 ? (
                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {displaySemestersForRecord.map((item, index) => {
                          const prev = index > 0 ? displaySemestersForRecord[index - 1] : null;
                          const diff = prev ? item.gpa - prev.gpa : null;
                          return (
                            <div key={item.id} className="rounded-xl border border-border/70 bg-muted/40 p-3">
                              <div className="flex items-center justify-between gap-1">
                                <p className="truncate text-xs font-bold text-foreground">{item.label}</p>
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
                                <p className="text-xl font-black text-primary">{item.gpa.toFixed(2)} GPA</p>
                                {diff !== null && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                      diff >= 0
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    }`}
                                  >
                                    {diff >= 0 ? '+' : ''}
                                    {diff.toFixed(2)} from previous
                                  </span>
                                )}
                              </div>
                              {item.courses && item.courses.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {item.courses.slice(0, 4).map(course => (
                                    <span
                                      key={course.id}
                                      className="rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] font-bold text-foreground"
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
                    ) : (
                      <div className="mt-4 rounded-xl bg-muted/50 px-4 py-5 text-center">
                        <p className="text-sm font-bold text-foreground">No saved semester results yet</p>
                        <p className="mt-1 text-xs text-secondary">
                          Open the GPA Calculator or Import Result to save your first semester.
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Carryover Courses */}
                  <section className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-4 dark:border-rose-500/25 dark:bg-rose-500/10">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-black text-rose-900 dark:text-rose-200">
                          Carryover Courses
                        </p>
                        <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
                          Lists any course with grade F and tracks when you pass it in a later semester.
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
                                  <CheckCircle2 className="h-3 w-3" /> Passed in later attempt
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void records.saveAttempt({
                                      id: `retake-${course.code}`,
                                      courseCode: course.code,
                                      grade: 'C',
                                      semesterLabel: 'Passed retake',
                                    })
                                  }
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white hover:bg-rose-700"
                                >
                                  Mark as passed
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center gap-2 rounded-xl bg-background/80 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>No carryover courses recorded.</span>
                        </div>
                      )
                    ) : (
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between rounded-xl bg-background/90 px-3 py-2 text-xs">
                          <span>
                            <b className="text-foreground">CHM 101</b>
                            <span className="ml-2 text-secondary">3 units · 100L First semester</span>
                          </span>
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                            Needs retake
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-background/90 px-3 py-2 text-xs">
                          <span>
                            <b className="text-foreground">GST 105</b>
                            <span className="ml-2 text-secondary">2 units · 100L First semester</span>
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                            Passed in 200L (B)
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

        {/* ==================== ACADEMIC SPACE: IMPORT RESULT TAB ==================== */}
        {view === 'import' && (
          <div>
            <div className="mb-4">
              <h2 className="text-xl font-black text-foreground">Import a Result PDF or Photo</h2>
              <p className="mt-1 text-xs leading-relaxed text-secondary">
                Upload a result PDF or a photo of your result row. Check all extracted courses and grades before calculating or saving.
              </p>
            </div>
            <AcademicResultImport
              onUse={useImportedResult}
              existingLabels={semesterItems.map(item => item.label)}
              isPremium={isPremium}
              onUpgradeClick={reason =>
                setProPromptFeature(reason || 'Save your imported semester results with Pro')
              }
            />
          </div>
        )}

        {/* ==================== ACADEMIC SPACE: TARGET PLAN TAB ==================== */}
        {view === 'planner' && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-foreground">Plan Your Target CGPA</p>
                  <p className="mt-1 text-xs leading-5 text-secondary">
                    {isPremium
                      ? 'Enter the CGPA you want to reach and the number of semesters you have left.'
                      : 'Enter the CGPA you want to reach and the number of semesters you have left. Free users get 3 target plans per month. Pro users get unlimited plans.'}
                  </p>
                </div>
                <Target className="h-5 w-5 shrink-0 text-primary" />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { label: 'First Class (4.50)', val: '4.50' },
                  { label: '4.00 CGPA', val: '4.00' },
                  { label: '2:1 Upper (3.50)', val: '3.50' },
                  { label: '2:2 Lower (2.40)', val: '2.40' },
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
                  Target CGPA (0.00–5.00)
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
                  Semesters remaining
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
                {plannerLoading ? 'Calculating…' : 'Calculate required GPA'}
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
                      ? `You need an average GPA of ${plannerResult.requiredFutureGpa.toFixed(2)} across your next ${futureSemesters} semester${
                          Number(futureSemesters) === 1 ? '' : 's'
                        } to reach a ${Number(target).toFixed(2)} CGPA.`
                      : `To reach ${Number(target).toFixed(2)} in ${futureSemesters} semester${
                          Number(futureSemesters) === 1 ? '' : 's'
                        }, you would need a GPA of ${plannerResult.requiredFutureGpa.toFixed(2)}, which is above the 5.00 maximum. Try adding more semesters or lowering your target CGPA.`}
                  </p>
                  {plannerResult.limit && (
                    <p className="mt-1.5 text-xs opacity-80">
                      {plannerResult.used} of {plannerResult.limit} free target plans used this month.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Unlimited Target Plans with Pro */}
            <PremiumLock
              isPremium={isPremium}
              compact={true}
              featureName="Run unlimited CGPA target plans with Pro"
              onAction={() => navigate('/premium')}
            >
              <section className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs font-black uppercase tracking-wider text-primary">Semester-by-Semester Target</p>
                <h4 className="mt-0.5 text-sm font-black text-foreground">
                  Required GPA for Your Next Semesters
                </h4>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[1, 2, 3].map(semNum => {
                    const req =
                      instantTargetPreview.requiredFutureGpa !== null
                        ? Math.min(5, Math.max(0, instantTargetPreview.requiredFutureGpa))
                        : 4.45;
                    return (
                      <div key={semNum} className="rounded-xl bg-muted/50 p-2.5">
                        <p className="text-[10px] font-bold text-secondary">Semester {semNum}</p>
                        <p className="mt-1 text-base font-black text-foreground">{req.toFixed(2)} GPA</p>
                        <p className="text-[10px] font-semibold text-primary">
                          {req >= 4.5 ? 'Mostly A grades' : req >= 3.8 ? 'A and B grades' : 'B and C grades'}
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

      {/* Clear Free / Pro Upgrade Modal */}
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
                <Crown className="h-3 w-3" /> PaperStack Pro
              </span>
              <h3 className="mt-2 text-lg font-black text-foreground">{proPromptFeature}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                Calculating your GPA and CGPA is free. Saving semester results to your account requires PaperStack Pro.
              </p>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl bg-muted/50 p-3.5 text-xs">
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Save and view your semester results from 100L to 400L</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Track your carryover courses and GPA progress</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Run unlimited CGPA target plans</span>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setProPromptFeature(null)}
                className="h-11 flex-1 rounded-xl border border-border text-xs font-bold text-secondary hover:bg-muted"
              >
                Continue for free
              </button>
              <button
                type="button"
                onClick={() => {
                  setProPromptFeature(null);
                  navigate('/premium');
                }}
                className="flex h-11 flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground shadow-lg shadow-primary/25"
              >
                <Crown className="h-4 w-4" /> Get Pro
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
