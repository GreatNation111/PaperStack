import { useEffect, useMemo, useRef, useState } from 'react';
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
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from '@/lib/toast';
import { userFacingError } from '@/utils/userFacingError';
import { useAuth } from '@/app/context/AuthContext';
import { isPremiumActive, useCourses, useDepartments, useGlobalConfig, useUserProfile } from '@/hooks/useData';
import { useAcademicRecords } from '@/hooks/useAcademicRecords';
import { AcademicResultImport } from '@/app/components/AcademicResultImport';
import { PremiumLock } from '@/app/components/PremiumLock';
import {
  type AcademicCourse,
  buildSemesterSelectionKey,
  calculateCgpa,
  calculateRequiredExamScores,
  calculateSemester,
  calculateTargetCgpaFromSummary,
  calculateTargetSemesterPlan,
  createEmptyCourse,
  formatAcademicNumber,
  getCalculatorDraftStorageKey,
  gradeFromScore,
  hasMeaningfulCalculatorDraft,
  type LetterGrade,
  normalizeDraftOwnerId,
  parseCalculatorDraft,
  type PlannedCourseInput,
  serializeCalculatorDraft,
} from '@/utils/academic';
import { trackAcademicFeatureUsage } from '@/utils/academicAnalytics';
import {
  formatOptionDisplay,
  getCurriculumCoursesForSelection,
  parseLevelAndSemesterLabel,
} from '@/data/curriculum';

type View = 'overview' | 'semester' | 'planner';
type AcademicSpaceTab = Exclude<View, 'semester'>;

type EditableSemesterRow = {
  id: string;
  label: string;
  gpaInput: string;
  source: 'calculated' | 'reported';
  courses?: AcademicCourse[];
};

const grades: LetterGrade[] = ['A', 'B', 'C', 'D', 'E', 'F'];

const STANDARD_SEMESTER_OPTIONS = [
  '100L · First semester',
  '100L · Second semester',
  '200L · First semester',
  '200L · Second semester',
  '300L · First semester',
  '300L · Second semester',
  '400L · First semester',
  '400L · Second semester',
] as const;

const COMPLETED_SEMESTER_OPTIONS = [
  { value: '0', label: '0 semesters (Starting 100L)' },
  { value: '1', label: '1 semester (100L 1st)' },
  { value: '2', label: '2 semesters (End of 100L)' },
  { value: '3', label: '3 semesters (200L 1st)' },
  { value: '4', label: '4 semesters (End of 200L)' },
  { value: '5', label: '5 semesters (300L 1st)' },
  { value: '6', label: '6 semesters (End of 300L)' },
  { value: '7', label: '7 semesters (400L 1st)' },
  { value: '8', label: '8 semesters (End of 400L)' },
] as const;

const FUTURE_SEMESTER_OPTIONS = [
  { value: '1', label: 'Next 1 semester (half session)' },
  { value: '2', label: 'Next 2 semesters (1 academic session / 1 year)' },
  { value: '3', label: 'Next 3 semesters (1.5 academic sessions)' },
  { value: '4', label: 'Next 4 semesters (2 academic sessions / 2 years)' },
  { value: '5', label: 'Next 5 semesters (2.5 academic sessions)' },
  { value: '6', label: 'Next 6 semesters (3 academic sessions / 3 years)' },
  { value: '7', label: 'Next 7 semesters (3.5 academic sessions)' },
  { value: '8', label: 'Next 8 semesters (4 academic sessions / 4 years)' },
] as const;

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

function defaultExpectedSemestersForLevel(level?: string): number | undefined {
  if (!level) return undefined;
  if (level.startsWith('100')) return 2;
  if (level.startsWith('200')) return 4;
  if (level.startsWith('300')) return 6;
  if (level.startsWith('400')) return 8;
  return undefined;
}

const PREVIEW_SEMESTERS = [
  {
    id: 'preview-100-1',
    label: '100L · First semester',
    gpa: 4.12,
    source: 'calculated' as const,
    courses: [
      { id: 'p1', code: 'CSC 101', title: 'Introduction to Computer Science', units: 3, grade: 'A' as LetterGrade, score: 76 },
      { id: 'p2', code: 'MTH 101', title: 'Elementary Mathematics I', units: 3, grade: 'B' as LetterGrade, score: 65 },
      { id: 'p3', code: 'PHY 101', title: 'General Physics I', units: 3, grade: 'A' as LetterGrade, score: 72 },
      { id: 'p4', code: 'GST 101', title: 'Use of English', units: 2, grade: 'B' as LetterGrade, score: 63 },
    ],
  },
  {
    id: 'preview-100-2',
    label: '100L · Second semester',
    gpa: 4.52,
    source: 'calculated' as const,
    courses: [
      { id: 'p5', code: 'CSC 102', title: 'Problem Solving', units: 3, grade: 'A' as LetterGrade, score: 81 },
      { id: 'p6', code: 'MTH 102', title: 'Calculus', units: 3, grade: 'A' as LetterGrade, score: 74 },
      { id: 'p7', code: 'CHM 102', title: 'General Chemistry II', units: 3, grade: 'A' as LetterGrade, score: 70 },
      { id: 'p8', code: 'GST 102', title: 'Philosophy and Logic', units: 2, grade: 'B' as LetterGrade, score: 66 },
    ],
  },
];

export function AcademicCalculator() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const { departments } = useDepartments();
  const { config } = useGlobalConfig();
  const { courses: savedDepartmentCourses } = useCourses(profile?.departmentId);
  const isPremium = isPremiumActive(profile);
  const records = useAcademicRecords(user?.uid, isPremium);

  const resolveView = (): View => {
    if (location.pathname === '/calculator') return 'semester';
    const requested = searchParams.get('view');
    if (requested === 'import') return 'semester';
    if (requested === 'semester' || requested === 'planner' || requested === 'overview') {
      return requested;
    }
    return 'overview';
  };

  const [view, setView] = useState<View>(resolveView);
  const [enteredCalculatorFromAcademicSpace, setEnteredCalculatorFromAcademicSpace] = useState(false);

  // Standalone CGPA Calculator: editable semester GPA rows
  const [semesterRows, setSemesterRows] = useState<EditableSemesterRow[]>([
    { id: 'sem-1', label: '100L · First semester', gpaInput: '', source: 'reported' },
    { id: 'sem-2', label: '100L · Second semester', gpaInput: '', source: 'reported' },
  ]);
  const [expectedSemestersInput, setExpectedSemestersInput] = useState<string>('');
  const [showCgpaBreakdown, setShowCgpaBreakdown] = useState(true);

  // Supporting tools inside standalone calculator
  const [showCourseGpaTool, setShowCourseGpaTool] = useState(false);
  const [showImportToolInCalculator, setShowImportToolInCalculator] = useState(
    () => searchParams.get('view') === 'import' || searchParams.get('tool') === 'import'
  );

  // Supporting Semester GPA Calculator state
  const [label, setLabel] = useState('100L · First semester');
  const [hasInitializedLabelFromProfile, setHasInitializedLabelFromProfile] = useState(false);
  const [courses, setCourses] = useState<AcademicCourse[]>([
    createEmptyCourse(0),
    createEmptyCourse(1),
    createEmptyCourse(2),
  ]);
  const [coursesBySelection, setCoursesBySelection] = useState<Record<string, AcademicCourse[]>>({});
  const [semesterCourseFeedback, setSemesterCourseFeedback] = useState<{
    type: 'info' | 'warning' | 'success';
    text: string;
  } | null>(null);
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null);
  const courseRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const courseCodeInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Target ref and row highlight state for CGPA calculator section
  const cgpaSectionRef = useRef<HTMLElement | null>(null);
  const [highlightedSemesterRowId, setHighlightedSemesterRowId] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // Target Planner #1 state (Plan your target CGPA)
  const [plannerCurrentCgpa, setPlannerCurrentCgpa] = useState('');
  const [plannerCompletedSemesters, setPlannerCompletedSemesters] = useState('');
  const [plannerHasCustomSummary, setPlannerHasCustomSummary] = useState(false);
  const [target, setTarget] = useState('4.50');
  const [futureSemesters, setFutureSemesters] = useState('2');
  const [plannerResult, setPlannerResult] = useState<{
    currentAverage: number | null;
    completedSemesters: number;
    requiredFutureGpa: number;
    achievable: boolean;
    maxAchievableCgpa: number | null;
    used: number | null;
    limit: number | null;
  } | null>(null);
  const [plannerMessage, setPlannerMessage] = useState('');
  const [plannerLoading, setPlannerLoading] = useState(false);

  // Target Planner #2 state (Plan course grades for your target semester GPA)
  const [targetSemesterGpaInput, setTargetSemesterGpaInput] = useState('4.20');
  const [planSemesterLabel, setPlanSemesterLabel] = useState('100L · First semester');
  const [plannedCourses, setPlannedCourses] = useState<PlannedCourseInput[]>([
    { id: 'plan-1', code: 'Course 1', units: 3 },
    { id: 'plan-2', code: 'Course 2', units: 3 },
    { id: 'plan-3', code: 'Course 3', units: 2 },
    { id: 'plan-4', code: 'Course 4', units: 2 },
  ]);
  const [plannedCoursesBySelection, setPlannedCoursesBySelection] = useState<Record<string, PlannedCourseInput[]>>({});
  const [coursePlanMessage, setCoursePlanMessage] = useState<{
    type: 'info' | 'warning' | 'success';
    text: string;
  } | null>(null);
  const [highlightedPlannedCourseId, setHighlightedPlannedCourseId] = useState<string | null>(null);
  const plannedCourseRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const plannedCourseInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Target Planner #3 state (Calculate the exam score you need)
  const [caScoreForTarget, setCaScoreForTarget] = useState('20');
  const [caInputMode, setCaInputMode] = useState<'marks30' | 'percent100'>('marks30');
  const [assessmentScheme, setAssessmentScheme] = useState<'30_70' | '40_60' | 'custom'>('30_70');
  const [customCaWeight, setCustomCaWeight] = useState('30');

  // Draft persistence state (Free & Pro)
  const [draftRestoredBanner, setDraftRestoredBanner] = useState(false);
  const hydratedDraftOwnerRef = useRef<string | null>(null);
  const restoredMeaningfulDraftRef = useRef(false);

  const activeCaWeight = useMemo(() => {
    if (assessmentScheme === '30_70') return 30;
    if (assessmentScheme === '40_60') return 40;
    const parsed = Number(customCaWeight);
    return Number.isFinite(parsed) && parsed >= 10 && parsed <= 90 ? Math.round(parsed) : 30;
  }, [assessmentScheme, customCaWeight]);
  const activeExamWeight = 100 - activeCaWeight;

  const [notice, setNotice] = useState('');
  const [proPromptFeature, setProPromptFeature] = useState<string | null>(null);

  const currentDepartmentName = useMemo(
    () => departments.find(department => department.id === profile?.departmentId)?.name || profile?.departmentId || '',
    [departments, profile?.departmentId]
  );

  const getSelectionKeyForLabel = (targetLabel: string) =>
    buildSemesterSelectionKey(profile?.departmentId || currentDepartmentName, profile?.option, targetLabel);

  // Hydrate account-scoped draft from localStorage once auth state is known
  useEffect(() => {
    if (authLoading || typeof window === 'undefined') return;
    const ownerId = normalizeDraftOwnerId(user?.uid);
    if (hydratedDraftOwnerRef.current === ownerId) return;
    hydratedDraftOwnerRef.current = ownerId;

    try {
      const storageKey = getCalculatorDraftStorageKey(user?.uid);
      const raw = window.localStorage.getItem(storageKey);
      const draft = parseCalculatorDraft(raw, user?.uid);
      if (draft && hasMeaningfulCalculatorDraft(draft)) {
        restoredMeaningfulDraftRef.current = true;
        setSemesterRows(draft.semesterRows);
        if (draft.expectedSemestersInput) {
          setExpectedSemestersInput(draft.expectedSemestersInput);
        }
        setShowCourseGpaTool(draft.showCourseGpaTool);
        setLabel(draft.label);
        setCoursesBySelection(draft.coursesBySelection || {});
        if (draft.courses && draft.courses.length > 0) {
          setCourses(draft.courses);
          setHasInitializedLabelFromProfile(true);
        }
        setPlannerCurrentCgpa(draft.plannerCurrentCgpa);
        setPlannerCompletedSemesters(draft.plannerCompletedSemesters);
        setPlannerHasCustomSummary(draft.plannerHasCustomSummary);
        setTarget(draft.target);
        setFutureSemesters(draft.futureSemesters);
        setTargetSemesterGpaInput(draft.targetSemesterGpaInput);
        setPlanSemesterLabel(draft.planSemesterLabel);
        setPlannedCoursesBySelection(draft.plannedCoursesBySelection || {});
        if (draft.plannedCourses && draft.plannedCourses.length > 0) {
          setPlannedCourses(draft.plannedCourses);
        }
        setCaScoreForTarget(draft.caScoreForTarget);
        setCaInputMode(draft.caInputMode);
        setAssessmentScheme(draft.assessmentScheme);
        setCustomCaWeight(draft.customCaWeight);
        setDraftRestoredBanner(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [authLoading, user?.uid]);

  // Keep per-selection course map synchronized with active `courses` and `plannedCourses`
  useEffect(() => {
    if (authLoading || hydratedDraftOwnerRef.current === null) return;
    const selKey = getSelectionKeyForLabel(label);
    setCoursesBySelection(prev => {
      if (prev[selKey] === courses) return prev;
      return { ...prev, [selKey]: courses };
    });
  }, [courses, label, profile?.departmentId, profile?.option, currentDepartmentName, authLoading]);

  useEffect(() => {
    if (authLoading || hydratedDraftOwnerRef.current === null) return;
    const selKey = getSelectionKeyForLabel(planSemesterLabel);
    setPlannedCoursesBySelection(prev => {
      if (prev[selKey] === plannedCourses) return prev;
      return { ...prev, [selKey]: plannedCourses };
    });
  }, [plannedCourses, planSemesterLabel, profile?.departmentId, profile?.option, currentDepartmentName, authLoading]);

  // Automatically persist calculator draft to localStorage (debounced) for both Free and Pro users
  useEffect(() => {
    if (authLoading || typeof window === 'undefined') return;
    const ownerId = normalizeDraftOwnerId(user?.uid);
    if (hydratedDraftOwnerRef.current !== ownerId) return;

    const timer = window.setTimeout(() => {
      try {
        const storageKey = getCalculatorDraftStorageKey(user?.uid);
        const draftPayload = {
          view,
          semesterRows,
          expectedSemestersInput,
          showCourseGpaTool,
          label,
          courses,
          coursesBySelection,
          plannerCurrentCgpa,
          plannerCompletedSemesters,
          plannerHasCustomSummary,
          target,
          futureSemesters,
          targetSemesterGpaInput,
          planSemesterLabel,
          plannedCourses,
          plannedCoursesBySelection,
          caScoreForTarget,
          caInputMode,
          assessmentScheme,
          customCaWeight,
        };
        const parsedCheck = parseCalculatorDraft(serializeCalculatorDraft(draftPayload, user?.uid), user?.uid);
        if (parsedCheck && hasMeaningfulCalculatorDraft(parsedCheck)) {
          window.localStorage.setItem(storageKey, serializeCalculatorDraft(draftPayload, user?.uid));
        }
      } catch {
        // Ignore storage quota errors
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    authLoading,
    user?.uid,
    view,
    semesterRows,
    expectedSemestersInput,
    showCourseGpaTool,
    label,
    courses,
    coursesBySelection,
    plannerCurrentCgpa,
    plannerCompletedSemesters,
    plannerHasCustomSummary,
    target,
    futureSemesters,
    targetSemesterGpaInput,
    planSemesterLabel,
    plannedCourses,
    plannedCoursesBySelection,
    caScoreForTarget,
    caInputMode,
    assessmentScheme,
    customCaWeight,
  ]);

  // Helper to build semester courses for any selected Level & Semester label
  const buildCurriculumCoursesForLabel = (targetLabel: string) => {
    const parsed = parseLevelAndSemesterLabel(targetLabel);
    if (!parsed) return { rows: [], parsed: null };
    const rows = getCurriculumCoursesForSelection({
      departmentId: profile?.departmentId,
      departmentName: currentDepartmentName,
      departmentIdOrName: profile?.departmentId || currentDepartmentName,
      programme: profile?.programme,
      level: parsed.level,
      semester: parsed.semester,
      option: profile?.option,
      savedCourses: savedDepartmentCourses,
    });
    return { rows, parsed };
  };

  // Populate Semester GPA Calculator when profile/department loads or when user changes the Level & semester dropdown
  const applySemesterCoursesForLabel = (
    targetLabel: string,
    triggeredByUser = false,
    forceReloadFromCatalog = false
  ) => {
    setLabel(targetLabel);
    const selKey = getSelectionKeyForLabel(targetLabel);

    // If switching between levels/semesters and the user already has edited courses saved for that selection, restore them
    const existingSelectionDraft = coursesBySelection[selKey];
    const hasEditedSelectionDraft =
      !forceReloadFromCatalog &&
      Array.isArray(existingSelectionDraft) &&
      existingSelectionDraft.length > 0 &&
      existingSelectionDraft.some(
        c =>
          c.grade !== '' ||
          c.score !== '' ||
          (!c.id.startsWith('catalog-') && (c.code.trim() !== '' || c.title.trim() !== ''))
      );

    if (hasEditedSelectionDraft) {
      setCourses(existingSelectionDraft);
      if (triggeredByUser) {
        setSemesterCourseFeedback({
          type: 'info',
          text: `Restored your ${existingSelectionDraft.length} in-progress ${
            existingSelectionDraft.length === 1 ? 'course' : 'courses'
          } for ${targetLabel}. Tap "Load semester courses" if you want to reset to the department catalogue.`,
        });
      }
      return;
    }

    if (!profile?.departmentId || profile.departmentId === 'General') {
      if (triggeredByUser) {
        setSemesterCourseFeedback({
          type: 'warning',
          text: 'Select your department in Profile to automatically load your semester courses, or add courses manually below.',
        });
      }
      return;
    }

    const { rows, parsed } = buildCurriculumCoursesForLabel(targetLabel);
    if (rows.length === 0) {
      if (triggeredByUser) {
        setCourses([]);
        setCoursesBySelection(prev => ({ ...prev, [selKey]: [] }));
        setSemesterCourseFeedback({
          type: 'info',
          text: `No saved curriculum courses were found for ${targetLabel}${
            profile?.option ? ` (${formatOptionDisplay(profile.option)})` : ''
          }. Use "+ Add course" to enter your courses manually.`,
        });
      }
      return;
    }

    const mappedCourses: AcademicCourse[] = rows.map((item, index) => ({
      id: `catalog-${item.id || item.key}-${index}`,
      code: item.code,
      title: item.title,
      units: item.unitsVerified && typeof item.units === 'number' && item.units > 0 ? item.units : '',
      unitsVerified: item.unitsVerified,
      option: item.option,
      grade: '',
      score: '',
    }));

    setCourses(mappedCourses);
    setCoursesBySelection(prev => ({ ...prev, [selKey]: mappedCourses }));
    const unverifiedCount = mappedCourses.filter(c => c.units === '' || c.unitsVerified === false).length;
    if (unverifiedCount > 0) {
      setSemesterCourseFeedback({
        type: 'warning',
        text: `Loaded ${mappedCourses.length} courses for ${parsed?.level || ''} ${parsed?.semester || ''} semester. Please confirm credit units for ${unverifiedCount} ${
          unverifiedCount === 1 ? 'course' : 'courses'
        } marked "Confirm units".`,
      });
    } else {
      setSemesterCourseFeedback({
        type: 'success',
        text: `Loaded ${mappedCourses.length} courses for ${parsed?.level || ''} ${parsed?.semester || ''} semester${
          profile?.option ? ` · ${formatOptionDisplay(profile.option)}` : ''
        }.`,
      });
    }
  };

  // Populate Target Planner #2 courses for a selected Level & semester label
  const applyPlannedCoursesForLabel = (
    targetLabel: string,
    triggeredByUser = false,
    forceReloadFromCatalog = false
  ) => {
    setPlanSemesterLabel(targetLabel);
    const selKey = getSelectionKeyForLabel(targetLabel);
    const existingPlanDraft = plannedCoursesBySelection[selKey];
    if (
      !forceReloadFromCatalog &&
      Array.isArray(existingPlanDraft) &&
      existingPlanDraft.length > 0 &&
      existingPlanDraft.some(c => !c.id.startsWith('catalog-plan-') && c.code.trim() !== '' && !/^Course \d+$/i.test(c.code.trim()))
    ) {
      setPlannedCourses(existingPlanDraft);
      return;
    }

    if (!profile?.departmentId || profile.departmentId === 'General') {
      if (triggeredByUser) {
        setCoursePlanMessage({
          type: 'warning',
          text: 'Choose your department and level in Profile to load your semester courses automatically, or enter your courses below.',
        });
      }
      return;
    }

    const { rows, parsed } = buildCurriculumCoursesForLabel(targetLabel);
    if (rows.length === 0) {
      if (triggeredByUser) {
        setCoursePlanMessage({
          type: 'info',
          text: `No curriculum courses found for ${targetLabel}. You can add your courses manually using "+ Add course".`,
        });
      }
      return;
    }

    const mapped: PlannedCourseInput[] = rows.map((item, index) => ({
      id: `catalog-plan-${item.id || item.key}-${index}`,
      code: item.code,
      title: item.title,
      units: item.unitsVerified && typeof item.units === 'number' && item.units > 0 ? item.units : '',
      unitsVerified: item.unitsVerified,
    }));

    setPlannedCourses(mapped);
    setPlannedCoursesBySelection(prev => ({ ...prev, [selKey]: mapped }));
    const missingUnits = mapped.filter(c => c.units === '' || c.unitsVerified === false).length;
    setCoursePlanMessage({
      type: missingUnits > 0 ? 'warning' : 'success',
      text:
        missingUnits > 0
          ? `Loaded ${mapped.length} courses for ${parsed?.level || ''} ${parsed?.semester || ''} semester. Enter credit units for ${missingUnits} ${
              missingUnits === 1 ? 'course' : 'courses'
            } to complete your grade plan.`
          : `Loaded ${mapped.length} courses for ${parsed?.level || ''} ${parsed?.semester || ''} semester.`,
    });
  };

  // Auto-initialize default semester label & courses from student's profile once loaded
  useEffect(() => {
    if (authLoading) return;
    if (!profile?.departmentId || profile.departmentId === 'General') return;

    // Check if the current courses list is still just untouched placeholder rows
    const isUntouchedPlaceholders =
      courses.length > 0 &&
      courses.every(
        c =>
          !c.id.startsWith('catalog-') &&
          c.code.trim() === '' &&
          c.title.trim() === '' &&
          c.grade === '' &&
          c.score === ''
      );

    if (hasInitializedLabelFromProfile && !isUntouchedPlaceholders) return;

    const defaultLevel = profile.level && ['100L', '200L', '300L', '400L'].includes(profile.level) ? profile.level : '100L';
    const defaultSem = config.currentSemester === 'Second' ? 'Second' : 'First';
    const initialLabel = restoredMeaningfulDraftRef.current ? label : `${defaultLevel} · ${defaultSem} semester`;
    setHasInitializedLabelFromProfile(true);
    applySemesterCoursesForLabel(initialLabel, false);
    applyPlannedCoursesForLabel(restoredMeaningfulDraftRef.current ? planSemesterLabel : initialLabel, false);
  }, [
    authLoading,
    hasInitializedLabelFromProfile,
    profile?.departmentId,
    profile?.level,
    profile?.programme,
    profile?.option,
    config.currentSemester,
    savedDepartmentCourses.length,
  ]);

  const clearCalculatorDraftAndReset = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(getCalculatorDraftStorageKey(user?.uid));
      } catch {
        // Ignore storage errors
      }
    }
    restoredMeaningfulDraftRef.current = false;
    setDraftRestoredBanner(false);
    setCoursesBySelection({});
    setPlannedCoursesBySelection({});
    if (isPremium && records.semesters.length > 0) {
      setSemesterRows(
        records.semesters.map(saved => ({
          id: saved.id,
          label: saved.label,
          gpaInput: String(saved.gpa),
          source: saved.source,
          courses: saved.courses,
        }))
      );
    } else {
      setSemesterRows([
        { id: 'sem-1', label: '100L · First semester', gpaInput: '', source: 'reported' },
        { id: 'sem-2', label: '100L · Second semester', gpaInput: '', source: 'reported' },
      ]);
    }
    const suggestedExpected = defaultExpectedSemestersForLevel(profile?.level);
    setExpectedSemestersInput(suggestedExpected ? String(suggestedExpected) : '');
    setPlannerHasCustomSummary(false);
    setPlannerCurrentCgpa('');
    setPlannerCompletedSemesters('');
    setTarget('4.50');
    setFutureSemesters('2');
    setPlannerResult(null);
    setPlannerMessage('');

    const defaultLevel = profile?.level && ['100L', '200L', '300L', '400L'].includes(profile.level) ? profile.level : '100L';
    const defaultSem = config.currentSemester === 'Second' ? 'Second' : 'First';
    const resetLabel = `${defaultLevel} · ${defaultSem} semester`;
    if (profile?.departmentId && profile.departmentId !== 'General') {
      applySemesterCoursesForLabel(resetLabel, false, true);
      applyPlannedCoursesForLabel(resetLabel, false, true);
    } else {
      setLabel(resetLabel);
      setCourses([createEmptyCourse(0), createEmptyCourse(1), createEmptyCourse(2)]);
    }
    setNotice('Cleared your calculator draft and reset the form.');
  };

  useEffect(() => {
    const nextView = resolveView();
    setView(nextView);
    if (searchParams.get('view') === 'import' || searchParams.get('tool') === 'import') {
      setShowImportToolInCalculator(true);
    }
  }, [location.pathname, searchParams]);

  // Track Academic Space visits for Admin Dashboard analytics
  useEffect(() => {
    if (view === 'overview' && user?.uid) {
      void trackAcademicFeatureUsage(user.uid, 'academic_space_opened', {
        deduplicatePerSession: true,
        userLevel: profile?.level,
      });
    }
  }, [view, user?.uid, profile?.level]);

  // Initialize expected semesters from user's profile level if not manually changed
  useEffect(() => {
    if (expectedSemestersInput === '' && profile?.level) {
      const suggested = defaultExpectedSemestersForLevel(profile.level);
      if (suggested) setExpectedSemestersInput(String(suggested));
    }
  }, [profile?.level, expectedSemestersInput]);

  // Sync saved Pro records into the editable semester rows if the user hasn't entered custom values yet
  useEffect(() => {
    if (records.semesters.length > 0) {
      setSemesterRows(previous => {
        const hasAnyInput = previous.some(row => row.gpaInput.trim() !== '');
        if (hasAnyInput) {
          const existingIds = new Set(previous.map(r => r.id));
          const missingSaved = records.semesters
            .filter(saved => !existingIds.has(saved.id))
            .map(saved => ({
              id: saved.id,
              label: saved.label,
              gpaInput: String(saved.gpa),
              source: saved.source,
              courses: saved.courses,
            }));
          return missingSaved.length ? [...missingSaved, ...previous] : previous;
        }
        return records.semesters.map(saved => ({
          id: saved.id,
          label: saved.label,
          gpaInput: String(saved.gpa),
          source: saved.source,
          courses: saved.courses,
        }));
      });
    }
  }, [records.semesters]);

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

  const openImportFromAcademicSpace = () => {
    setEnteredCalculatorFromAcademicSpace(true);
    setShowImportToolInCalculator(true);
    setView('semester');
    setSearchParams({ view: 'semester', tool: 'import' }, { replace: true });
  };

  const handleBack = () => {
    if (view === 'semester' && enteredCalculatorFromAcademicSpace) {
      navigate('/profile', { replace: true });
      return;
    }
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(view === 'semester' ? '/explore' : '/profile', { replace: true });
    }
  };

  // Validate and parse semester GPA rows for CGPA calculation
  const parsedSemesterEntries = useMemo(() => {
    const validItems: { id: string; label: string; gpa: number; source: 'calculated' | 'reported'; courses?: AcademicCourse[] }[] = [];
    const invalidRows: { id: string; label: string; reason: string }[] = [];
    const emptyRows: { id: string; label: string }[] = [];

    semesterRows.forEach((row, index) => {
      const displayLabel = row.label.trim() || `Semester ${index + 1}`;
      const trimmedGpa = row.gpaInput.trim();
      if (trimmedGpa === '') {
        emptyRows.push({ id: row.id, label: displayLabel });
        return;
      }
      const numericGpa = Number(trimmedGpa);
      if (!Number.isFinite(numericGpa) || numericGpa < 0 || numericGpa > 5) {
        invalidRows.push({
          id: row.id,
          label: displayLabel,
          reason: `Enter a valid GPA between 0.00 and 5.00 for ${displayLabel}.`,
        });
        return;
      }
      validItems.push({
        id: row.id,
        label: displayLabel,
        gpa: numericGpa,
        source: row.source,
        courses: row.courses,
      });
    });

    return { validItems, invalidRows, emptyRows };
  }, [semesterRows]);

  const expectedSemestersNumber = useMemo(() => {
    const num = Number(expectedSemestersInput);
    return expectedSemestersInput.trim() !== '' && Number.isInteger(num) && num > 0 ? num : undefined;
  }, [expectedSemestersInput]);

  const cgpa = useMemo(
    () => calculateCgpa(parsedSemesterEntries.validItems, expectedSemestersNumber),
    [parsedSemesterEntries.validItems, expectedSemestersNumber]
  );

  const calculation = useMemo(() => calculateSemester(courses), [courses]);
  const latest = cgpa.semesters[cgpa.semesters.length - 1];

  // Track CGPA and Semester GPA calculations for Admin Dashboard analytics
  useEffect(() => {
    if (cgpa.semesters.length > 0 && cgpa.value !== null && user?.uid) {
      void trackAcademicFeatureUsage(user.uid, 'cgpa_calculated', {
        deduplicatePerSession: true,
        userLevel: profile?.level,
      });
    }
  }, [cgpa.semesters.length, cgpa.value, user?.uid, profile?.level]);

  useEffect(() => {
    if (calculation.gpa !== null && calculation.totalUnits > 0 && user?.uid) {
      void trackAcademicFeatureUsage(user.uid, 'semester_gpa_calculated', {
        deduplicatePerSession: true,
        userLevel: profile?.level,
      });
    }
  }, [calculation.gpa, calculation.totalUnits, user?.uid, profile?.level]);

  // Sync default current CGPA & completed semesters into Target Planner when user hasn't typed custom values
  useEffect(() => {
    if (!plannerHasCustomSummary) {
      setPlannerCurrentCgpa(cgpa.value !== null ? cgpa.value.toFixed(2) : '');
      setPlannerCompletedSemesters(String(cgpa.semesters.length));
    }
  }, [cgpa.value, cgpa.semesters.length, plannerHasCustomSummary]);

  const displaySemestersForRecord = useMemo(() => {
    if (isPremium) return records.semesters;
    if (cgpa.semesters.length >= 2) return cgpa.semesters;
    if (cgpa.semesters.length === 1) return [PREVIEW_SEMESTERS[0], cgpa.semesters[0]];
    return PREVIEW_SEMESTERS;
  }, [isPremium, records.semesters, cgpa.semesters]);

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

  // Target Semester GPA & Course Grade Combination calculation (Section 8.1)
  const semesterTargetPlan = useMemo(
    () => calculateTargetSemesterPlan(plannedCourses, Number(targetSemesterGpaInput)),
    [plannedCourses, targetSemesterGpaInput]
  );

  // Target Course Exam Score calculation (Section 8.3)
  const examScoreTargets = useMemo(() => {
    if (caScoreForTarget.trim() === '') {
      return {
        valid: false,
        caContribution: null,
        caWeight: activeCaWeight,
        examWeight: activeExamWeight,
        error: 'Enter your CA score to calculate the exam mark you need.',
        targets: [],
      };
    }
    return calculateRequiredExamScores(
      Number(caScoreForTarget),
      caInputMode,
      activeCaWeight,
      activeExamWeight
    );
  }, [caScoreForTarget, caInputMode, activeCaWeight, activeExamWeight]);

  // Local preview for Target CGPA so explanations are always accurate
  const localTargetCgpaPreview = useMemo(() => {
    const currentVal = plannerCurrentCgpa.trim() === '' ? 0 : Number(plannerCurrentCgpa);
    const completedVal = plannerCompletedSemesters.trim() === '' ? 0 : Number(plannerCompletedSemesters);
    return calculateTargetCgpaFromSummary(currentVal, completedVal, Number(target), Number(futureSemesters));
  }, [plannerCurrentCgpa, plannerCompletedSemesters, target, futureSemesters]);

  // Handlers for Semester GPA rows in CGPA Calculator
  const updateSemesterRow = (id: string, key: 'label' | 'gpaInput', value: string) => {
    setSemesterRows(previous =>
      previous.map(row => (row.id === id ? { ...row, [key]: value, ...(key === 'gpaInput' ? { source: 'reported' } : {}) } : row))
    );
  };

  const addSemesterRow = () => {
    if (semesterRows.length >= STANDARD_SEMESTER_OPTIONS.length) {
      setNotice('All 8 semesters (100L to 400L) are already listed.');
      return;
    }
    setSemesterRows(previous => {
      const usedLabels = new Set(previous.map(item => item.label));
      const nextLabel =
        STANDARD_SEMESTER_OPTIONS.find(option => !usedLabels.has(option)) ||
        STANDARD_SEMESTER_OPTIONS[Math.min(previous.length, STANDARD_SEMESTER_OPTIONS.length - 1)];
      return [
        ...previous,
        {
          id: `sem-${Date.now()}-${previous.length + 1}`,
          label: nextLabel,
          gpaInput: '',
          source: 'reported',
        },
      ];
    });
  };

  const removeSemesterRow = (id: string) => {
    const isSavedInFirestore = isPremium && records.semesters.some(item => item.id === id);
    if (isSavedInFirestore) {
      void records.deleteSemester(id);
    }
    setSemesterRows(previous =>
      previous.length > 1
        ? previous.filter(row => row.id !== id)
        : [{ id: `sem-${Date.now()}`, label: '100L · First semester', gpaInput: '', source: 'reported' }]
    );
  };

  // Handlers for Course-level Semester GPA Calculator
  const updateCourse = (id: string, key: keyof AcademicCourse, value: string) =>
    setCourses(previous =>
      previous.map(course => {
        if (course.id !== id) return course;
        const next = key === 'units' || key === 'score' ? (value === '' ? '' : Number(value)) : value;
        return {
          ...course,
          [key]: next,
          ...(key === 'units' && value !== '' && Number(value) > 0 ? { unitsVerified: true } : {}),
          ...(key === 'score' && value !== '' && gradeFromScore(Number(value))
            ? { grade: gradeFromScore(Number(value))!.grade }
            : {}),
        };
      })
    );

  const addCourse = () => {
    const newCourse = createEmptyCourse(courses.length);
    setCourses(previous => [...previous, newCourse]);
    setHighlightedCourseId(newCourse.id);
    setSemesterCourseFeedback({
      type: 'info',
      text: 'Added a new course row below. Enter the course code, credit units, and grade.',
    });
    window.setTimeout(() => {
      const rowEl = courseRowRefs.current[newCourse.id];
      if (rowEl && typeof rowEl.scrollIntoView === 'function') {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      const inputEl = courseCodeInputRefs.current[newCourse.id];
      if (inputEl && typeof inputEl.focus === 'function') {
        inputEl.focus();
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedCourseId(current => (current === newCourse.id ? null : current));
    }, 2200);
  };

  const loadMySemesterCourses = () => {
    applySemesterCoursesForLabel(label, true, true);
  };

  const loadMySemesterPlan = () => {
    applyPlannedCoursesForLabel(planSemesterLabel, true, true);
  };

  // Allow deleting the last remaining course down to []
  const removeCourse = (id: string) => {
    setCourses(previous => previous.filter(course => course.id !== id));
  };

  const useCalculatedSemesterInCgpa = () => {
    // 1. Validation & error feedback
    if (calculation.gpa === null || isNaN(calculation.gpa)) {
      toast.error('Please assign grades to your courses to calculate a semester GPA first.');
      return;
    }
    if (calculation.errors && calculation.errors.length > 0) {
      toast.error(calculation.errors[0] || 'Please resolve course errors before using this semester GPA.');
      return;
    }
    if (calculation.totalUnits <= 0) {
      toast.error('Total credit units must be greater than zero.');
      return;
    }

    const targetLabel = label.trim() || `Semester ${semesterRows.length + 1}`;
    const formattedGpa = calculation.gpa.toFixed(2);

    // 2. Prevent duplicate additions
    const existingIdenticalRow = semesterRows.find(
      row => row.label.trim().toLowerCase() === targetLabel.toLowerCase() && row.gpaInput.trim() === formattedGpa
    );

    let targetId: string;
    let actionType: 'already_exists' | 'updated' | 'added';

    if (existingIdenticalRow) {
      targetId = existingIdenticalRow.id;
      actionType = 'already_exists';
    } else {
      const existingIndex = semesterRows.findIndex(
        row => row.label.trim().toLowerCase() === targetLabel.toLowerCase() || row.gpaInput.trim() === ''
      );

      if (existingIndex >= 0) {
        targetId = semesterRows[existingIndex].id;
        actionType = semesterRows[existingIndex].gpaInput.trim() !== '' ? 'updated' : 'added';
        setSemesterRows(previous =>
          previous.map((row, idx) =>
            idx === existingIndex
              ? { ...row, label: targetLabel, gpaInput: formattedGpa, source: 'calculated', courses }
              : row
          )
        );
      } else {
        targetId = `calc-${Date.now()}`;
        actionType = 'added';
        setSemesterRows(previous => [
          ...previous,
          {
            id: targetId,
            label: targetLabel,
            gpaInput: formattedGpa,
            source: 'calculated',
            courses,
          },
        ]);
      }
    }

    // 3. Highlight destination semester row
    setHighlightedSemesterRowId(targetId);
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedSemesterRowId(null);
    }, 2500);

    // 4. Success / Informational feedback
    if (actionType === 'already_exists') {
      toast.info(`"${targetLabel}" (${formattedGpa} GPA) is already in your CGPA calculation.`);
    } else if (actionType === 'updated') {
      toast.success(`Updated "${targetLabel}" in your CGPA calculation.`);
    } else {
      toast.success('Semester GPA added to your CGPA calculation.');
    }

    setSemesterCourseFeedback({
      type: 'success',
      text: `Added "${targetLabel}" (${formattedGpa} GPA) to your CGPA calculation above.`,
    });

    // 5. Smoothly scroll to the CGPA calculator section above
    requestAnimationFrame(() => {
      cgpaSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const saveAllEnteredSemestersToAccount = async () => {
    if (!isPremium) {
      setProPromptFeature('Save your semester results with Pro');
      return;
    }
    if (parsedSemesterEntries.validItems.length === 0) {
      setNotice('Enter at least one valid semester GPA before saving.');
      return;
    }
    try {
      for (const item of parsedSemesterEntries.validItems) {
        await records.saveSemester(item);
      }
      setNotice('Saved your semester results to Academic Space.');
    } catch {
      setNotice('Could not save your semester results. Please try again.');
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
    const calculatedFromImport = calculateSemester(nextCourses);
    const derivedGpa = calculatedFromImport.gpa;
    const effectiveGpa = importedGpa ?? derivedGpa;
    const effectiveSource: 'reported' | 'calculated' =
      importedGpa !== null ? 'reported' : 'calculated';

    void trackAcademicFeatureUsage(user?.uid, 'result_imported', {
      userLevel: profile?.level,
    });

    if (nextCourses.some(c => c.code || c.grade || c.units !== '')) {
      setLabel(nextLabel);
      setCourses(nextCourses);
    }

    if (effectiveGpa !== null) {
      setSemesterRows(previous => {
        const filtered = previous.filter(
          row => row.label.trim().toLowerCase() !== nextLabel.trim().toLowerCase() && row.gpaInput.trim() !== ''
        );
        return [
          ...filtered,
          {
            id: nextLabel,
            label: nextLabel,
            gpaInput: effectiveGpa.toFixed(2),
            source: effectiveSource,
            courses: nextCourses,
          },
        ];
      });
    }

    if (saveToRecord && isPremium && effectiveGpa !== null) {
      void records
        .saveSemester({
          id: nextLabel,
          label: nextLabel,
          gpa: effectiveGpa,
          source: effectiveSource,
          courses: nextCourses,
        })
        .then(() => {
          setNotice(`Saved "${nextLabel}" (${effectiveGpa.toFixed(2)} GPA) to your Academic Space.`);
        })
        .catch(() => {
          setNotice('Loaded imported result into the calculator.');
        });
      return;
    }

    setShowImportToolInCalculator(false);
    if (effectiveGpa !== null) {
      setNotice(
        importedGpa !== null
          ? `Added reported GPA (${importedGpa.toFixed(2)}) for "${nextLabel}" to your CGPA calculation.`
          : `Calculated ${effectiveGpa.toFixed(2)} GPA from imported courses for "${nextLabel}" and added it to your CGPA calculation.`
      );
    } else {
      setShowCourseGpaTool(true);
      setSemesterCourseFeedback({
        type: 'info',
        text: 'Imported courses loaded. Enter any missing credit units or grades below to calculate the semester GPA.',
      });
    }
  };

  // Handlers for Target Semester GPA course rows (Section 8.1)
  const updatePlannedCourse = (id: string, key: 'code' | 'units' | 'title', value: string) => {
    setPlannedCourses(previous =>
      previous.map(item =>
        item.id === id
          ? {
              ...item,
              [key]: key === 'units' ? (value === '' ? '' : Number(value)) : value,
              ...(key === 'units' && value !== '' && Number(value) > 0 ? { unitsVerified: true } : {}),
            }
          : item
      )
    );
  };

  const addPlannedCourse = () => {
    const newId = `plan-${Date.now()}-${plannedCourses.length + 1}`;
    setPlannedCourses(previous => [
      ...previous,
      { id: newId, code: '', title: '', units: 3, unitsVerified: true },
    ]);
    setHighlightedPlannedCourseId(newId);
    setCoursePlanMessage({
      type: 'info',
      text: 'Added a new course row below. Enter the course code and credit units.',
    });
    window.setTimeout(() => {
      const rowEl = plannedCourseRowRefs.current[newId];
      if (rowEl && typeof rowEl.scrollIntoView === 'function') {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      const inputEl = plannedCourseInputRefs.current[newId];
      if (inputEl && typeof inputEl.focus === 'function') {
        inputEl.focus();
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedPlannedCourseId(current => (current === newId ? null : current));
    }, 2200);
  };

  // Allow deleting the last remaining planned course down to []
  const removePlannedCourse = (id: string) =>
    setPlannedCourses(previous => previous.filter(item => item.id !== id));

  // Run Target CGPA calculation via backend API (with seamless client-side fallback if offline or local dev)
  const runPlanner = async () => {
    if (!user) return;
    const currentNum = plannerCurrentCgpa.trim() === '' ? 0 : Number(plannerCurrentCgpa);
    const completedNum = plannerCompletedSemesters.trim() === '' ? 0 : Number(plannerCompletedSemesters);
    const targetNum = Number(target);
    const futureNum = Number(futureSemesters);

    if (!Number.isFinite(currentNum) || currentNum < 0 || currentNum > 5) {
      setPlannerMessage('Enter a current CGPA between 0.00 and 5.00.');
      return;
    }
    if (!Number.isInteger(completedNum) || completedNum < 0 || completedNum > 20) {
      setPlannerMessage('Enter the number of completed semesters (0 to 20).');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum < 0 || targetNum > 5) {
      setPlannerMessage('Enter a target CGPA between 0.00 and 5.00.');
      return;
    }
    if (!Number.isInteger(futureNum) || futureNum < 1 || futureNum > 20) {
      setPlannerMessage('Enter at least 1 future semester.');
      return;
    }

    setPlannerLoading(true);
    setPlannerMessage('');
    setPlannerResult(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/academic-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          currentCgpa: currentNum,
          completedSemesters: completedNum,
          target: targetNum,
          futureSemesters: futureNum,
          semesterGpas: cgpa.semesters.map(item => item.gpa),
        }),
      });
      const responseText = await response.text();
      let data: any = null;
      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        if (response.status === 429 && data?.error) {
          throw new Error(data.error);
        }
        if (response.status === 400 && data?.error) {
          throw new Error(data.error);
        }
        // Fallback to deterministic local calculation if serverless endpoint is unreachable
        const fallback = calculateTargetCgpaFromSummary(currentNum, completedNum, targetNum, futureNum);
        if (fallback.requiredFutureGpa === null) {
          throw new Error(data?.error || 'Check your target CGPA and semester numbers and try again.');
        }
        data = {
          ...fallback,
          requiredFutureGpa: fallback.requiredFutureGpa,
          used: null,
          limit: null,
        };
      }

      if (!data || typeof data.requiredFutureGpa !== 'number') {
        throw new Error('The planning result was incomplete. Please try again.');
      }

      setPlannerResult(data);
      void trackAcademicFeatureUsage(user.uid, 'target_planner_used', {
        userLevel: profile?.level,
      });
      if (data.achievable && typeof data.requiredFutureGpa === 'number') {
        setTargetSemesterGpaInput(data.requiredFutureGpa.toFixed(2));
      }
    } catch (error: any) {
      setPlannerMessage(userFacingError(error, 'Could not calculate that target plan. Please try again.'));
    } finally {
      setPlannerLoading(false);
    }
  };

  const academicSpaceTabs: { id: AcademicSpaceTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'planner', label: 'Target Planner', icon: Target },
  ];

  const isStandaloneCalculator = view === 'semester';

  return (
    <div className="min-h-screen bg-background pb-28">
      {/* Header */}
      <header
        className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-xl"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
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
              {isStandaloneCalculator ? 'CGPA Calculator' : 'Academic Space'}
            </p>
            <h1 className="truncate text-lg font-black text-foreground">
              {isStandaloneCalculator ? 'Calculate your CGPA' : 'Your Academic Records'}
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
              View saved results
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

        {/* Academic Space Navigation Tabs ONLY appear in Academic Space, NEVER in the standalone CGPA Calculator */}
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
        {draftRestoredBanner && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-950 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Your unfinished calculation was restored automatically.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearCalculatorDraftAndReset}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/30 bg-background/80 px-2.5 py-1 text-[11px] font-bold text-foreground hover:bg-background"
              >
                <RotateCcw className="h-3 w-3" /> Clear form
              </button>
              <button
                type="button"
                onClick={() => setDraftRestoredBanner(false)}
                className="text-secondary hover:text-foreground"
                aria-label="Dismiss restored draft notice"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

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

        {/* ==================== STANDALONE CGPA CALCULATOR (EXPLORE) ==================== */}
        {isStandaloneCalculator && (
          <div className="space-y-5">
            {/* Primary Section: Enter Semester GPAs to Calculate CGPA */}
            <section ref={cgpaSectionRef} id="cgpa-calculator-section" className="scroll-mt-20 rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-black text-foreground">Enter your semester GPAs</h2>
                  <p className="mt-0.5 text-xs text-secondary">
                    Enter the semester GPAs from your result sheets to calculate your cumulative GPA.
                  </p>
                </div>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={clearCalculatorDraftAndReset}
                    title="Clear form and reset draft"
                    className="flex h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-secondary hover:border-rose-300 hover:text-rose-600 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                  <button
                    type="button"
                    onClick={addSemesterRow}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add semester GPA
                  </button>
                </div>
              </div>

              {/* Expected Semesters Context Selector */}
              <div className="mt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2.5">
                <label htmlFor="expected-semesters-select" className="text-xs font-semibold text-secondary">
                  Semesters completed in school so far:
                </label>
                <select
                  id="expected-semesters-select"
                  value={expectedSemestersInput}
                  onChange={event => setExpectedSemestersInput(event.target.value)}
                  className="h-9 w-full sm:w-auto rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="">Not specified</option>
                  <option value="1">1 semester (100L 1st)</option>
                  <option value="2">2 semesters (End of 100L)</option>
                  <option value="3">3 semesters (200L 1st)</option>
                  <option value="4">4 semesters (End of 200L)</option>
                  <option value="5">5 semesters (300L 1st)</option>
                  <option value="6">6 semesters (End of 300L)</option>
                  <option value="7">7 semesters (400L 1st)</option>
                  <option value="8">8 semesters (End of 400L)</option>
                </select>
              </div>

              {/* Editable Semester Rows */}
              <div className="mt-4 space-y-2.5">
                {semesterRows.map((row, index) => (
                  <div
                    key={row.id}
                    id={`cgpa-row-${row.id}`}
                    className={`rounded-xl p-2.5 sm:p-3 transition-all duration-500 ${
                      row.id === highlightedSemesterRowId
                        ? 'bg-primary/10 ring-2 ring-primary ring-offset-2 ring-offset-background'
                        : 'bg-muted/50'
                    }`}
                  >
                    <div className="flex flex-col sm:grid sm:grid-cols-[1.2fr_.65fr_auto] items-stretch sm:items-center gap-2">
                      <select
                        value={row.label}
                        onChange={event => updateSemesterRow(row.id, 'label', event.target.value)}
                        aria-label={`Select level and semester for row ${index + 1}`}
                        className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                      >
                        {!STANDARD_SEMESTER_OPTIONS.includes(row.label as (typeof STANDARD_SEMESTER_OPTIONS)[number]) &&
                          row.label && <option value={row.label}>{row.label}</option>}
                        {STANDARD_SEMESTER_OPTIONS.map(option => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          max="5"
                          step="0.01"
                          value={row.gpaInput}
                          onChange={event => updateSemesterRow(row.id, 'gpaInput', event.target.value)}
                          className="h-10 flex-1 min-w-0 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground focus:outline-none focus:border-primary"
                          placeholder="GPA (0.00–5.00)"
                        />
                        <button
                          type="button"
                          onClick={() => removeSemesterRow(row.id)}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-secondary hover:bg-rose-50 hover:text-rose-600 transition-colors"
                          aria-label={`Remove ${row.label || `Semester ${index + 1}`}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {row.gpaInput.trim() !== '' && (
                      <p className="mt-1.5 text-[11px] font-semibold text-secondary">
                        {row.source === 'calculated'
                          ? 'Calculated from course grades and credit units'
                          : 'Entered semester GPA'}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Validation errors for invalid GPA inputs */}
              {parsedSemesterEntries.invalidRows.length > 0 && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  {parsedSemesterEntries.invalidRows.map(item => (
                    <p key={item.id}>{item.reason}</p>
                  ))}
                </div>
              )}

              {/* CGPA Calculation Result & Transparency Box */}
              <div
                className="relative mt-4 overflow-hidden rounded-2xl bg-[#071E1B] p-4 text-white shadow-md"
                style={{
                  backgroundImage: 'url(/feature-art/cgpa-result-bg.svg)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-white/80">Calculated CGPA</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                            cgpa.semesters.length > 0 && cgpa.isPartialHistory
                              ? 'bg-amber-400/20 text-amber-200'
                              : 'bg-white/15 text-white/95'
                          }`}
                        >
                          {cgpa.semesters.length === 0
                            ? 'Enter semester GPAs above'
                            : cgpa.isPartialHistory
                            ? `Based on ${cgpa.semesters.length} of ${cgpa.expectedSemesters} semesters`
                            : `Based on ${cgpa.semesters.length} entered ${cgpa.semesters.length === 1 ? 'semester' : 'semesters'}`}
                        </span>
                      </div>
                      <p className="mt-1 text-4xl font-black text-white">{formatAcademicNumber(cgpa.value)}</p>
                    </div>
                    {cgpa.semesters.length > 0 && (
                      <p className="text-right text-xs text-white/80">
                        {cgpa.semesters.length} {cgpa.semesters.length === 1 ? 'semester' : 'semesters'} included
                        <br />
                        Sum of GPAs: {cgpa.sum.toFixed(2)}
                      </p>
                    )}
                  </div>

                  {/* Incomplete History / Missing Semester Notice */}
                  {cgpa.semesters.length > 0 && (cgpa.missingSemesters > 0 || parsedSemesterEntries.emptyRows.length > 0) && (
                    <div className="mt-3 rounded-xl border border-amber-400/35 bg-black/25 px-3 py-2.5 text-xs text-amber-100 backdrop-blur-xs">
                      {cgpa.missingSemesters > 0 && (
                        <p className="font-semibold">
                          Some semester results are missing: this result is calculated from {cgpa.semesters.length} entered{' '}
                          {cgpa.semesters.length === 1 ? 'semester' : 'semesters'} out of {cgpa.expectedSemesters} expected. Missing semesters are not counted as zero.
                        </p>
                      )}
                      {parsedSemesterEntries.emptyRows.length > 0 && (
                        <p className={cgpa.missingSemesters > 0 ? 'mt-1' : ''}>
                          Excluded blank {parsedSemesterEntries.emptyRows.length === 1 ? 'entry' : 'entries'}:{' '}
                          {parsedSemesterEntries.emptyRows.map(r => r.label).join(', ')}.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Calculation Breakdown Toggle */}
                  {cgpa.semesters.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowCgpaBreakdown(value => !value)}
                        className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 border-t border-white/15 pt-2 text-xs font-bold text-white/85 hover:text-white"
                      >
                        {showCgpaBreakdown ? 'Hide calculation breakdown' : 'Show calculation breakdown'}
                        <ChevronDown className={`h-4 w-4 transition-transform ${showCgpaBreakdown ? 'rotate-180' : ''}`} />
                      </button>

                      {showCgpaBreakdown && (
                        <div className="mt-2.5 space-y-1.5 text-xs text-white/90">
                          <p className="text-[11px] text-white/75">
                            Method: Average of included semester GPAs ({cgpa.sum.toFixed(2)} ÷ {cgpa.semesters.length} ={' '}
                            {formatAcademicNumber(cgpa.value)})
                          </p>
                          {cgpa.semesters.map(item => (
                            <div key={item.id} className="flex items-center justify-between py-0.5">
                              <span>
                                {item.label}{' '}
                                <span className="text-[10px] text-white/65">
                                  ({item.source === 'calculated' ? 'Calculated from courses' : 'Entered GPA'})
                                </span>
                              </span>
                              <span className="font-bold text-white">{item.gpa.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {/* Optional Save / Plan Actions */}
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => void saveAllEnteredSemestersToAccount()}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-black text-[#071E1B] shadow-xs transition hover:bg-white/90"
                    >
                      <Crown className="h-3.5 w-3.5 text-primary" />
                      <span>{isPremium ? 'Save results to Academic Space' : 'Save your semester results with Pro'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEnteredCalculatorFromAcademicSpace(false);
                        navigate('/academic?view=planner');
                      }}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/15"
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>Plan your target GPA</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Supporting Tool 1: Semester GPA Calculator from Courses */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <button
                type="button"
                onClick={() => setShowCourseGpaTool(value => !value)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-foreground">
                      Calculate or verify a semester GPA from courses
                    </h2>
                    <p className="mt-0.5 text-xs text-secondary">
                      Choose a level and semester to load your department courses, or add courses manually.
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-secondary transition-transform ${showCourseGpaTool ? 'rotate-180' : ''}`}
                />
              </button>

              {showCourseGpaTool && (
                <div className="mt-4 border-t border-border pt-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <label className="flex-1 text-xs font-bold text-secondary">
                      Level &amp; semester
                      <select
                        value={label}
                        onChange={event => applySemesterCoursesForLabel(event.target.value, true)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                      >
                        {!STANDARD_SEMESTER_OPTIONS.includes(label as (typeof STANDARD_SEMESTER_OPTIONS)[number]) &&
                          label && <option value={label}>{label}</option>}
                        {STANDARD_SEMESTER_OPTIONS.map(option => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={loadMySemesterCourses}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-primary/25 px-3 text-xs font-bold text-primary hover:bg-primary/10"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Load semester courses
                      </button>
                      <button
                        type="button"
                        onClick={addCourse}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add course
                      </button>
                    </div>
                  </div>

                  {/* Contextual feedback inside the Semester GPA Calculator card */}
                  {semesterCourseFeedback && (
                    <div
                      className={`mt-3 flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                        semesterCourseFeedback.type === 'warning'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                          : semesterCourseFeedback.type === 'success'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                          : 'border-primary/25 bg-primary/5 text-foreground'
                      }`}
                    >
                      <span>{semesterCourseFeedback.text}</span>
                      <button
                        type="button"
                        onClick={() => setSemesterCourseFeedback(null)}
                        className="text-secondary hover:text-foreground"
                        aria-label="Dismiss message"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {courses.length === 0 ? (
                    <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
                      <p className="text-xs font-bold text-foreground">No courses in this semester list</p>
                      <p className="mt-1 text-xs text-secondary">
                        Load your department courses for {label} or add a course manually.
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={loadMySemesterCourses}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-primary/30 px-3 text-xs font-bold text-primary hover:bg-primary/10"
                        >
                          <BookOpen className="h-3.5 w-3.5" /> Load semester courses
                        </button>
                        <button
                          type="button"
                          onClick={addCourse}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add course
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {courses.map((course, index) => {
                        const isHighlighted = highlightedCourseId === course.id;
                        const needsUnitConfirmation =
                          course.unitsVerified === false && (course.units === '' || Number(course.units) <= 0);
                        return (
                          <div
                            key={course.id}
                            ref={el => {
                              courseRowRefs.current[course.id] = el;
                            }}
                            className={`rounded-xl border p-3 transition-all ${
                              isHighlighted
                                ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                                : needsUnitConfirmation
                                ? 'border-amber-500/40 bg-amber-500/5'
                                : 'border-transparent bg-muted/50'
                            }`}
                          >
                            <div className="grid grid-cols-[1.15fr_.6fr_.65fr_auto] items-center gap-2">
                              <input
                                ref={el => {
                                  courseCodeInputRefs.current[course.id] = el;
                                }}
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
                                className={`h-10 min-w-0 rounded-lg border bg-background px-2.5 text-xs font-semibold text-foreground ${
                                  needsUnitConfirmation ? 'border-amber-500' : 'border-border'
                                }`}
                                placeholder={needsUnitConfirmation ? 'Confirm' : 'Units'}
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
                                className="grid h-10 w-10 place-items-center rounded-lg text-secondary hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Remove course ${course.code || index + 1}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            {needsUnitConfirmation && (
                              <p className="mt-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                Confirm units: Credit units were not clear on the department handout—enter your course units above.
                              </p>
                            )}

                            <div className="mt-2 grid grid-cols-[1fr_.55fr] gap-2">
                              <input
                                value={course.title}
                                onChange={event => updateCourse(course.id, 'title', event.target.value)}
                                className="h-8 min-w-0 rounded-lg border border-border/70 bg-background/80 px-2.5 text-[11px] text-foreground placeholder:text-secondary"
                                placeholder="Course title (optional)"
                              />
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={course.score}
                                onChange={event => updateCourse(course.id, 'score', event.target.value)}
                                className="h-8 min-w-0 rounded-lg border border-border/70 bg-background/80 px-2.5 text-[11px] text-foreground placeholder:text-secondary"
                                placeholder="Score 0–100 (opt)"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {courses.length > 0 && calculation.errors.length > 0 && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      {[...new Set(calculation.errors)].slice(0, 3).map(error => (
                        <p key={error}>{error}</p>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 rounded-xl bg-muted p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-secondary">Calculated Semester GPA</p>
                        <p className="text-2xl font-black text-foreground">{formatAcademicNumber(calculation.gpa)}</p>
                      </div>
                      <p className="text-right text-xs text-secondary">
                        {calculation.totalUnits} credit units
                        <br />
                        {calculation.totalWeightedPoints.toFixed(2)} grade points
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={useCalculatedSemesterInCgpa}
                      className={`mt-3 h-10 w-full rounded-xl bg-primary text-xs font-black text-primary-foreground transition-opacity ${
                        calculation.gpa === null ? 'opacity-50 cursor-not-allowed' : 'hover:bg-primary/90'
                      }`}
                    >
                      Use this semester GPA in CGPA calculation above
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowBreakdown(value => !value)}
                      className="mt-2 flex h-8 w-full items-center justify-center gap-1 text-xs font-bold text-secondary"
                    >
                      {showBreakdown ? 'Hide course breakdown' : 'Show course breakdown'}
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showBreakdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showBreakdown && (
                      <div className="mt-2 border-t border-border pt-2 text-xs text-secondary">
                        <p className="mb-1.5 text-[11px]">
                          Method: Sum of (credit units × grade point) ÷ Total credit units ({calculation.totalWeightedPoints.toFixed(2)} ÷ {calculation.totalUnits})
                        </p>
                        {calculation.courses.map((item, idx) => (
                          <div key={item.course.id} className="flex justify-between py-0.5 text-foreground">
                            <span>
                              {item.course.code || `Course ${idx + 1}`} · {item.course.units || 0} units × {item.points} pts ({item.course.grade || '—'})
                            </span>
                            <span>{item.weightedPoints.toFixed(2)} pts</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Supporting Tool 2: Import Result PDF or Photo */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <button
                type="button"
                onClick={() => setShowImportToolInCalculator(value => !value)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-foreground">Import your result PDF or photo</h2>
                    <p className="mt-0.5 text-xs text-secondary">
                      Upload a result sheet to review and add its semester GPA or courses to your calculation.
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-secondary transition-transform ${showImportToolInCalculator ? 'rotate-180' : ''}`}
                />
              </button>

              {showImportToolInCalculator && (
                <div className="mt-4 border-t border-border pt-4">
                  <AcademicResultImport
                    onUse={useImportedResult}
                    existingLabels={cgpa.semesters.map(item => item.label)}
                    isPremium={isPremium}
                    onUpgradeClick={reason => setProPromptFeature(reason || 'Save your semester results with Pro')}
                  />
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== ACADEMIC SPACE: OVERVIEW TAB ==================== */}
        {view === 'overview' && (
          <div className="space-y-5">
            {/* Academic Summary */}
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
                  <p className="text-xs font-bold text-primary-foreground/80">Academic Summary</p>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                    {isPremium ? 'Saved record' : 'Current session'}
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-4xl font-black tracking-tight">{formatAcademicNumber(cgpa.value)}</p>
                    <p className="mt-1 text-xs text-primary-foreground/85">
                      {cgpa.semesters.length > 0
                        ? cgpa.isPartialHistory
                          ? `Based on ${cgpa.semesters.length} of ${cgpa.expectedSemesters} expected semesters`
                          : `Based on ${cgpa.semesters.length} ${cgpa.semesters.length === 1 ? 'semester' : 'semesters'}`
                        : 'No semester results added yet'}
                    </p>
                  </div>
                  {latest && (
                    <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-right backdrop-blur-sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-primary-foreground/75">
                        Latest semester GPA
                      </p>
                      <p className="text-lg font-black">{latest.gpa.toFixed(2)}</p>
                    </div>
                  )}
                </div>

                <p className="mt-3 text-xs text-primary-foreground/80">
                  {isPremium
                    ? 'View your saved semester results, carryover courses, and target plans.'
                    : 'Calculate your CGPA for free anytime. Save your semester results and track carryovers with Pro.'}
                </p>
              </div>
            </section>

            {/* Primary Actions */}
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
                <p className="mt-3 text-sm font-black text-foreground">Calculate your CGPA</p>
                <p className="mt-0.5 text-xs text-secondary">Enter semester GPAs or calculate from course grades</p>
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
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-primary">
                    <Crown className="h-3 w-3" /> {isPremium ? 'Pro' : '3 Free · Pro'}
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Plan your target GPA</p>
                <p className="mt-0.5 text-xs text-secondary">Calculate the GPA and exam scores you need next</p>
              </button>

              <button
                type="button"
                onClick={openImportFromAcademicSpace}
                className="rounded-2xl border border-border bg-card p-4 text-left transition hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    In Calculator
                  </span>
                </div>
                <p className="mt-3 text-sm font-black text-foreground">Import result PDF or photo</p>
                <p className="mt-0.5 text-xs text-secondary">Open calculator to extract GPA from a result sheet</p>
              </button>
            </div>

            {/* Saved Results, Progress & Carryover Courses */}
            <div>
              {!isPremium && (
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5">
                    <Crown className="h-4 w-4 text-primary" />
                    <span className="text-xs font-black uppercase tracking-wider text-foreground">
                      Saved Academic History (Pro)
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-secondary">Preview</span>
                </div>
              )}

              <PremiumLock
                isPremium={isPremium}
                featureName="Save your semester results and track your academic progress across semesters with Pro"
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
                            Degree Class Standing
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
                          Your recorded semester GPAs, sources, and GPA changes between semesters.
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
                              <p className="mt-0.5 text-[10px] font-semibold text-secondary">
                                {item.source === 'calculated' ? 'Calculated from courses' : 'Reported semester GPA'}
                              </p>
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
                          Use the CGPA Calculator or Import Result to save your semester results.
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Carryover Courses */}
                  <section className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-4 dark:border-rose-500/25 dark:bg-rose-500/10">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-black text-rose-900 dark:text-rose-200">
                          Track Carryover Courses
                        </p>
                        <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
                          Lists any course with grade F from your saved semesters and shows if a later attempt was recorded.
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
                                  <CheckCircle2 className="h-3 w-3" /> Later attempt recorded
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void records.saveAttempt({
                                      id: `retake-${course.code}`,
                                      courseCode: course.code,
                                      grade: 'C',
                                      semesterLabel: 'Later attempt recorded',
                                    })
                                  }
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white hover:bg-rose-700"
                                >
                                  Record later pass
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center gap-2 rounded-xl bg-background/80 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>No carryover courses recorded in your saved semesters.</span>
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
                            Still outstanding
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-background/90 px-3 py-2 text-xs">
                          <span>
                            <b className="text-foreground">GST 105</b>
                            <span className="ml-2 text-secondary">2 units · 100L First semester</span>
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                            Later attempt recorded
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

        {/* ==================== ACADEMIC SPACE: TARGET PLANNER TAB (MAIN PRO VALUE) ==================== */}
        {view === 'planner' && (
          <div className="space-y-5">
            {/* Distinction Notice: Projected Plans vs Actual Results */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground">
              <b>Planning mode:</b> Calculations on this page are projected targets based on your assumptions. They are never saved as actual semester results.
            </div>

            {/* 8.2 Target CGPA Planner */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-foreground">1. Plan your target CGPA</h2>
                  <p className="mt-1 text-xs leading-5 text-secondary">
                    {isPremium
                      ? 'Enter your current CGPA, completed semesters, and target CGPA to calculate the semester GPA you need.'
                      : 'Enter your current CGPA, completed semesters, and target CGPA. Free includes 3 target plans per month; Pro gives you unlimited target planning.'}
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

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-secondary">
                  Current CGPA (0.00–5.00)
                  <input
                    value={plannerCurrentCgpa}
                    onChange={event => {
                      setPlannerHasCustomSummary(true);
                      setPlannerCurrentCgpa(event.target.value);
                    }}
                    type="number"
                    min="0"
                    max="5"
                    step="0.01"
                    placeholder="e.g. 3.75"
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
                <label className="text-xs font-bold text-secondary">
                  Completed semesters so far (0–8)
                  <select
                    value={plannerCompletedSemesters || '0'}
                    onChange={event => {
                      setPlannerHasCustomSummary(true);
                      setPlannerCompletedSemesters(event.target.value);
                    }}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  >
                    {COMPLETED_SEMESTER_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-secondary">
                  Target CGPA (0.00–5.00)
                  <input
                    value={target}
                    onChange={event => setTarget(event.target.value)}
                    type="number"
                    min="0"
                    max="5"
                    step="0.01"
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
                <label className="text-xs font-bold text-secondary">
                  Remaining / future semesters to reach target
                  <select
                    value={futureSemesters}
                    onChange={event => setFutureSemesters(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  >
                    {FUTURE_SEMESTER_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-normal text-secondary">
                    1 academic session = 2 semesters.
                  </span>
                </label>
              </div>

              <button
                type="button"
                disabled={plannerLoading}
                onClick={() => void runPlanner()}
                className="mt-4 h-11 w-full rounded-xl bg-primary text-xs font-black uppercase tracking-wider text-primary-foreground disabled:opacity-50"
              >
                {plannerLoading ? 'Calculating target plan…' : 'Calculate required semester GPA'}
              </button>

              {plannerMessage && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  <p>{plannerMessage}</p>
                  {!isPremium && plannerMessage.toLowerCase().includes('pro') && (
                    <button
                      type="button"
                      onClick={() => navigate('/premium')}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-black text-primary-foreground"
                    >
                      <Crown className="h-3.5 w-3.5" /> Get Pro to continue creating target plans
                    </button>
                  )}
                </div>
              )}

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
                      ? Number(futureSemesters) === 1
                        ? `You need a semester GPA of ${plannerResult.requiredFutureGpa.toFixed(2)} to reach your target.`
                        : `You need an average semester GPA of ${plannerResult.requiredFutureGpa.toFixed(2)} across the next ${futureSemesters} semesters to reach your target.`
                      : `This target exceeds the maximum GPA possible in ${futureSemesters} ${
                          Number(futureSemesters) === 1 ? 'semester' : 'semesters'
                        }.`}
                  </p>
                  <p className="mt-1 text-xs">
                    {plannerResult.achievable
                      ? `This target is achievable within the next ${futureSemesters} ${
                          Number(futureSemesters) === 1 ? 'semester' : 'semesters'
                        }.`
                      : `Reaching ${Number(target).toFixed(2)} would require an average GPA of ${plannerResult.requiredFutureGpa.toFixed(
                          2
                        )} (maximum is 5.00). ${
                          plannerResult.maxAchievableCgpa !== null
                            ? `With a 5.00 GPA over the next ${futureSemesters} ${
                                Number(futureSemesters) === 1 ? 'semester' : 'semesters'
                              }, the highest CGPA you can reach is ${plannerResult.maxAchievableCgpa.toFixed(2)}.`
                            : ''
                        }`}
                  </p>
                  <p className="mt-2 text-[11px] opacity-80">
                    Assumptions: Arithmetic-average CGPA based on {plannerResult.completedSemesters} completed{' '}
                    {plannerResult.completedSemesters === 1 ? 'semester' : 'semesters'} at{' '}
                    {plannerResult.currentAverage !== null ? plannerResult.currentAverage.toFixed(2) : '0.00'} CGPA and{' '}
                    {futureSemesters} future {Number(futureSemesters) === 1 ? 'semester' : 'semesters'}.
                  </p>
                  {plannerResult.limit && (
                    <p className="mt-1.5 text-xs font-semibold">
                      {plannerResult.used} of {plannerResult.limit} free target plans used this month.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* 8.1 Target Semester GPA & Feasible Course Grade Combinations */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              {/* Stacked header and description for clean mobile layout */}
              <div>
                <h2 className="text-base font-black text-foreground">
                  2. Plan course grades for your target semester GPA
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-secondary">
                  Select a semester to load your department courses, or add courses and credit units manually to see the grades needed for your target GPA.
                </p>
              </div>

              {/* Clean mobile-friendly Semester Selector & Action Bar */}
              <div className="mt-3.5 flex flex-col gap-2.5 rounded-xl bg-muted/40 p-3 sm:flex-row sm:items-end sm:justify-between">
                <label className="flex-1 text-xs font-bold text-secondary">
                  Semester to plan for
                  <select
                    value={planSemesterLabel}
                    onChange={event => applyPlannedCoursesForLabel(event.target.value, true)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  >
                    {STANDARD_SEMESTER_OPTIONS.map(option => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadMySemesterPlan}
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/25 bg-background px-3 text-xs font-bold text-primary hover:bg-primary/10 sm:flex-initial"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> My courses
                  </button>
                  <button
                    type="button"
                    onClick={addPlannedCourse}
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/15 sm:flex-initial"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add course
                  </button>
                </div>
              </div>

              {/* Contextual feedback inside Planner #2 */}
              {coursePlanMessage && (
                <div
                  className={`mt-3 flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    coursePlanMessage.type === 'warning'
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                      : coursePlanMessage.type === 'success'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : 'border-primary/25 bg-primary/5 text-foreground'
                  }`}
                >
                  <span>{coursePlanMessage.text}</span>
                  <button
                    type="button"
                    onClick={() => setCoursePlanMessage(null)}
                    className="text-secondary hover:text-foreground"
                    aria-label="Dismiss message"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-secondary">
                  Target semester GPA (0.00–5.00)
                  <input
                    type="number"
                    min="0"
                    max="5"
                    step="0.01"
                    value={targetSemesterGpaInput}
                    onChange={event => setTargetSemesterGpaInput(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
                <div className="rounded-xl bg-muted/50 px-3.5 py-2.5">
                  <p className="text-[11px] font-bold text-secondary">Grade points required</p>
                  <p className="mt-0.5 text-base font-black text-foreground">
                    {semesterTargetPlan.requiredWeightedPoints !== null
                      ? `${semesterTargetPlan.requiredWeightedPoints.toFixed(2)} pts across ${semesterTargetPlan.totalUnits} units`
                      : 'Enter valid units & target GPA'}
                  </p>
                </div>
              </div>

              {plannedCourses.length > 0 && semesterTargetPlan.hasIncompleteUnits && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  Enter credit units for all courses marked below so your target grade combination is accurate.
                </div>
              )}

              {plannedCourses.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
                  <p className="text-xs font-bold text-foreground">No courses in this semester plan</p>
                  <p className="mt-1 text-xs text-secondary">
                    Tap "My courses" to load courses for {planSemesterLabel} or tap "+ Add course".
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {plannedCourses.map((course, idx) => {
                    const suggested = semesterTargetPlan.courses.find(item => item.id === course.id);
                    const isHighlighted = highlightedPlannedCourseId === course.id;
                    const missingUnits = course.units === '' || Number(course.units) <= 0;
                    return (
                      <div
                        key={course.id}
                        ref={el => {
                          plannedCourseRowRefs.current[course.id] = el;
                        }}
                        className={`rounded-xl border p-3 transition-all ${
                          isHighlighted
                            ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                            : missingUnits
                            ? 'border-amber-500/40 bg-amber-500/5'
                            : 'border-transparent bg-muted/40'
                        }`}
                      >
                        <div className="grid grid-cols-[1fr_5.5rem_auto] items-center gap-2">
                          <input
                            ref={el => {
                              plannedCourseInputRefs.current[course.id] = el;
                            }}
                            value={course.code}
                            onChange={event => updatePlannedCourse(course.id, 'code', event.target.value.toUpperCase())}
                            className="h-9 min-w-0 rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-foreground"
                            placeholder={`Course ${idx + 1} code`}
                          />
                          <input
                            type="number"
                            min="1"
                            max="10"
                            value={course.units}
                            onChange={event => updatePlannedCourse(course.id, 'units', event.target.value)}
                            className={`h-9 min-w-0 rounded-lg border bg-background px-2.5 text-xs font-semibold text-foreground ${
                              missingUnits ? 'border-amber-500' : 'border-border'
                            }`}
                            placeholder="Units"
                          />
                          <button
                            type="button"
                            onClick={() => removePlannedCourse(course.id)}
                            className="grid h-9 w-9 place-items-center rounded-lg text-secondary hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Remove ${course.code || `Course ${idx + 1}`}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background/80 px-2.5 py-1.5 text-xs">
                          <span className="truncate text-[11px] text-secondary">
                            {course.title || 'Target grade recommendation'}
                          </span>
                          {suggested && semesterTargetPlan.achievable ? (
                            <span className="font-bold text-primary">
                              Aim for <b>Grade {suggested.suggestedGrade}</b> ({suggested.minScoreRequired}+ score · {suggested.weightedPoints} pts)
                            </span>
                          ) : missingUnits ? (
                            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                              Confirm units above
                            </span>
                          ) : (
                            <span className="text-secondary">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {semesterTargetPlan.targetGpa !== null && semesterTargetPlan.totalUnits > 0 && (
                <div className="mt-3 rounded-xl bg-muted/60 px-3.5 py-3 text-xs">
                  {semesterTargetPlan.achievable && semesterTargetPlan.projectedGpa !== null ? (
                    <p className="font-semibold text-foreground">
                      Projected outcome: The suggested grades above produce{' '}
                      <b>{semesterTargetPlan.projectedPoints.toFixed(2)} grade points</b> ({semesterTargetPlan.totalUnits} units) ={' '}
                      <b>{semesterTargetPlan.projectedGpa.toFixed(2)} projected semester GPA</b>.
                    </p>
                  ) : (
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      This target exceeds the maximum GPA possible in one semester (5.00).
                    </p>
                  )}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-xs text-secondary">
                  {isPremium
                    ? 'Pro active: Unlimited target planning enabled.'
                    : 'Save planning scenarios and compare your targets with Pro.'}
                </span>
                {!isPremium && (
                  <button
                    type="button"
                    onClick={() =>
                      setProPromptFeature('Save planning scenarios and compare your targets with Pro')
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-black text-primary hover:bg-primary/15"
                  >
                    <Crown className="h-3.5 w-3.5" /> Save plan with Pro
                  </button>
                )}
              </div>
            </section>

            {/* 8.3 Target Course Scores: Calculate the Exam Score You Need */}
            <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-base font-black text-foreground">
                    3. Calculate the exam score you need
                  </h2>
                  <p className="mt-0.5 text-xs text-secondary">
                    Based on {activeCaWeight}% Continuous Assessment ({activeCaWeight} marks) and {activeExamWeight}% Examination ({activeExamWeight} marks). Choose the assessment split your course uses.
                  </p>
                </div>
                <div className="flex shrink-0 rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setCaInputMode('marks30');
                      setCaScoreForTarget(String(Math.min(Number(caScoreForTarget) || 20, activeCaWeight)));
                    }}
                    className={`rounded-md px-2.5 py-1 transition ${
                      caInputMode === 'marks30' ? 'bg-primary text-primary-foreground' : 'text-secondary'
                    }`}
                  >
                    CA out of {activeCaWeight}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCaInputMode('percent100');
                      setCaScoreForTarget('67');
                    }}
                    className={`rounded-md px-2.5 py-1 transition ${
                      caInputMode === 'percent100' ? 'bg-primary text-primary-foreground' : 'text-secondary'
                    }`}
                  >
                    CA out of 100%
                  </button>
                </div>
              </div>

              {/* Assessment Weighting Selector */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-secondary">Assessment split:</span>
                {[
                  { id: '30_70' as const, label: '30% CA / 70% Exam' },
                  { id: '40_60' as const, label: '40% CA / 60% Exam' },
                  { id: 'custom' as const, label: 'Custom split' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAssessmentScheme(opt.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      assessmentScheme === opt.id
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-secondary hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {assessmentScheme === 'custom' && (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-muted/40 p-3 text-xs">
                  <label className="font-bold text-secondary">
                    CA Weight (%):
                    <input
                      type="number"
                      min="10"
                      max="90"
                      value={customCaWeight}
                      onChange={e => setCustomCaWeight(e.target.value)}
                      className="ml-2 h-8 w-20 rounded-lg border border-border bg-background px-2.5 text-xs font-bold text-foreground"
                    />
                  </label>
                  <span className="font-bold text-foreground">
                    Exam Weight: {activeExamWeight}%
                  </span>
                </div>
              )}

              <div className="mt-3 max-w-xs">
                <label className="block text-xs font-bold text-secondary">
                  {caInputMode === 'marks30'
                    ? `Enter your CA score (0 – ${activeCaWeight})`
                    : 'Enter your CA percentage (0 – 100)'}
                  <input
                    type="number"
                    min="0"
                    max={caInputMode === 'marks30' ? String(activeCaWeight) : '100'}
                    value={caScoreForTarget}
                    onChange={event => setCaScoreForTarget(event.target.value)}
                    placeholder={caInputMode === 'marks30' ? 'e.g. 20' : 'e.g. 65'}
                    className="mt-1.5 h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
                  />
                </label>
              </div>

              {!examScoreTargets.valid ? (
                <p className="mt-3 rounded-xl bg-muted/50 px-3 py-2.5 text-xs font-semibold text-secondary">
                  {examScoreTargets.error}
                </p>
              ) : (
                <div className="mt-3 overflow-hidden rounded-xl border border-border">
                  <div className="grid grid-cols-3 bg-muted/60 px-3 py-2 text-[11px] font-black text-secondary">
                    <span>Target Grade (Final /100)</span>
                    <span>Exam Mark Needed (/{activeExamWeight})</span>
                    <span>Exam % Needed (/100%)</span>
                  </div>
                  <div className="divide-y divide-border text-xs">
                    {examScoreTargets.targets.map(row => (
                      <div key={row.grade} className="grid grid-cols-3 items-center px-3 py-2.5">
                        <span className="font-black text-foreground">
                          Grade {row.grade} ({row.minFinalScore}+ total)
                        </span>
                        {row.achievable ? (
                          <>
                            <span className="font-bold text-primary">
                              {row.requiredExamOutOfMax} / {activeExamWeight} marks
                            </span>
                            <span className="text-secondary">{row.requiredExamPercent}% in exam</span>
                          </>
                        ) : (
                          <span className="col-span-2 font-semibold text-rose-600 dark:text-rose-400">
                            Cannot be reached with remaining {activeExamWeight} exam marks (needs {row.requiredExamOutOfMax}/{activeExamWeight})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Pro Multi-Semester Comparison Preview */}
            {!isPremium && (
              <PremiumLock
                isPremium={isPremium}
                compact={true}
                featureName="Get Pro to continue creating target plans and save your scenarios"
                onAction={() => navigate('/premium')}
              >
                <section className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-primary">Saved Target Scenarios</p>
                  <h4 className="mt-0.5 text-sm font-black text-foreground">
                    Multi-Semester Target Comparison
                  </h4>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {[1, 2, 3].map(semNum => {
                      const req =
                        localTargetCgpaPreview.requiredFutureGpa !== null
                          ? Math.min(5, Math.max(0, localTargetCgpaPreview.requiredFutureGpa))
                          : 4.25;
                      return (
                        <div key={semNum} className="rounded-xl bg-muted/50 p-2.5">
                          <p className="text-[10px] font-bold text-secondary">Future Semester {semNum}</p>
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
            )}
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
                Basic CGPA and semester GPA calculations are free. Upgrade to PaperStack Pro to save your academic records and run unlimited target plans.
              </p>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl bg-muted/50 p-3.5 text-xs">
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Save your semester results with Pro</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Track your academic progress and carryover courses across semesters</span>
              </div>
              <div className="flex items-center gap-2.5 font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Save planning scenarios and create unlimited target plans</span>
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
