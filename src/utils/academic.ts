export type LetterGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface GradeBand {
  min: number;
  max: number;
  grade: LetterGrade;
  points: number;
  description: string;
}

export const INITIAL_GRADING_SCALE: readonly GradeBand[] = [
  { min: 70, max: 100, grade: 'A', points: 5, description: 'Excellent' },
  { min: 60, max: 69, grade: 'B', points: 4, description: 'Very good' },
  { min: 50, max: 59, grade: 'C', points: 3, description: 'Good' },
  { min: 45, max: 49, grade: 'D', points: 2, description: 'Fair' },
  { min: 40, max: 44, grade: 'E', points: 1, description: 'Pass' },
  { min: 0, max: 39, grade: 'F', points: 0, description: 'Fail' },
];

export interface AcademicCourse {
  id: string;
  code: string;
  title: string;
  units: number | '';
  unitsVerified?: boolean;
  option?: string | null;
  grade: LetterGrade | '';
  score: number | '';
}

export interface CourseCalculation {
  course: AcademicCourse;
  points: number;
  weightedPoints: number;
  failed: boolean;
}

export interface SemesterCalculation {
  courses: CourseCalculation[];
  totalUnits: number;
  totalWeightedPoints: number;
  gpa: number | null;
  errors: string[];
  failedCourses: CourseCalculation[];
}

export interface SemesterGpaRecord {
  id: string;
  label: string;
  gpa: number;
  source: 'calculated' | 'reported';
}

export interface TargetGpaCalculation {
  currentAverage: number | null;
  completedSemesters: number;
  requiredFutureGpa: number | null;
  achievable: boolean;
  maxAchievableCgpa: number | null;
}

export interface PlannedCourseInput {
  id: string;
  code: string;
  title?: string;
  units: number | '';
  unitsVerified?: boolean;
}

export interface PlannedCourseCombinationItem {
  id: string;
  code: string;
  units: number;
  suggestedGrade: LetterGrade;
  points: number;
  weightedPoints: number;
  minScoreRequired: number;
}

export interface TargetSemesterPlanResult {
  totalUnits: number;
  hasIncompleteUnits: boolean;
  targetGpa: number | null;
  requiredWeightedPoints: number | null;
  achievable: boolean;
  projectedGpa: number | null;
  projectedPoints: number;
  courses: PlannedCourseCombinationItem[];
}

export interface ExamScoreTargetRow {
  grade: LetterGrade;
  points: number;
  minFinalScore: number;
  requiredExamOutOf70: number;
  requiredExamOutOfMax: number;
  examMaxMarks: number;
  requiredExamPercent: number;
  achievable: boolean;
}

export function calculateCaExam(caScore: number, examScore: number, caWeight = 30, examWeight = 70) {
  const safeCaWeight = Number.isFinite(caWeight) && caWeight > 0 && caWeight < 100 ? caWeight : 30;
  const safeExamWeight = Number.isFinite(examWeight) && examWeight > 0 && examWeight < 100 ? examWeight : 100 - safeCaWeight;
  const valid =
    Number.isFinite(caScore) &&
    Number.isFinite(examScore) &&
    caScore >= 0 &&
    caScore <= 100 &&
    examScore >= 0 &&
    examScore <= 100;
  const total = valid ? caScore * (safeCaWeight / 100) + examScore * (safeExamWeight / 100) : null;
  return {
    valid,
    total,
    grade: total !== null ? gradeFromScore(total)?.grade || null : null,
  };
}

/**
 * Calculates required exam scores for each grade band under a configurable CA / Exam structure
 * (defaults to 30% CA / 70% Exam).
 * Supports entering CA either out of caWeight marks (mode = 'marks30') or as a percentage 0–100 (mode = 'percent100').
 */
export function calculateRequiredExamScores(
  caValue: number,
  mode: 'marks30' | 'percent100' = 'marks30',
  caWeight = 30,
  examWeight = 70
): {
  valid: boolean;
  caContribution: number | null;
  caWeight: number;
  examWeight: number;
  error?: string;
  targets: ExamScoreTargetRow[];
} {
  const safeCaWeight = Number.isFinite(caWeight) && caWeight >= 10 && caWeight <= 90 ? Math.round(caWeight) : 30;
  const safeExamWeight =
    Number.isFinite(examWeight) && Math.round(safeCaWeight + examWeight) === 100
      ? Math.round(examWeight)
      : 100 - safeCaWeight;
  const maxCa = mode === 'marks30' ? safeCaWeight : 100;
  if (!Number.isFinite(caValue) || caValue < 0 || caValue > maxCa) {
    return {
      valid: false,
      caContribution: null,
      caWeight: safeCaWeight,
      examWeight: safeExamWeight,
      error:
        mode === 'marks30'
          ? `Enter a CA score between 0 and ${safeCaWeight}.`
          : 'Enter a CA percentage between 0 and 100.',
      targets: [],
    };
  }

  const caContribution = mode === 'marks30' ? caValue : caValue * (safeCaWeight / 100);
  const targets: ExamScoreTargetRow[] = gradingBands().filter(band => band.grade !== 'F').map(band => {
    const rawNeededFromExam = Math.max(0, band.min - caContribution);
    // Round upward to whole number so the student meets or exceeds the grade threshold
    const requiredExamOutOfMax = Math.ceil(rawNeededFromExam);
    const requiredExamPercent = Math.ceil((rawNeededFromExam / safeExamWeight) * 100);
    const achievable = rawNeededFromExam <= safeExamWeight;
    return {
      grade: band.grade,
      points: band.points,
      minFinalScore: band.min,
      requiredExamOutOf70: requiredExamOutOfMax,
      requiredExamOutOfMax,
      examMaxMarks: safeExamWeight,
      requiredExamPercent,
      achievable,
    };
  });

  return {
    valid: true,
    caContribution,
    caWeight: safeCaWeight,
    examWeight: safeExamWeight,
    targets,
  };
}

export function calculateTargetGpa(
  currentGpas: number[],
  target: number,
  futureSemesters: number
): TargetGpaCalculation {
  const validGpas = currentGpas.filter(gpa => Number.isFinite(gpa) && gpa >= 0 && gpa <= gradeMax());
  const completedSemesters = validGpas.length;
  const sumCompleted = validGpas.reduce((sum, gpa) => sum + gpa, 0);
  const currentAverage = completedSemesters ? sumCompleted / completedSemesters : null;
  const validTarget = Number.isFinite(target) && target >= 0 && target <= gradeMax();
  const validFuture = Number.isFinite(futureSemesters) && futureSemesters > 0;

  const requiredFutureGpa =
    validTarget && validFuture
      ? (target * (completedSemesters + futureSemesters) - sumCompleted) / futureSemesters
      : null;

  const maxAchievableCgpa =
    validFuture && completedSemesters + futureSemesters > 0
      ? (sumCompleted + gradeMax() * futureSemesters) / (completedSemesters + futureSemesters)
      : null;

  return {
    currentAverage,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa !== null && requiredFutureGpa >= 0 && requiredFutureGpa <= gradeMax(),
    maxAchievableCgpa,
  };
}

/**
 * Calculates required future average GPA directly from a known current CGPA and completed semester count
 * using the institution's arithmetic-average CGPA rule.
 */
export function calculateTargetCgpaFromSummary(
  currentCgpa: number,
  completedSemesters: number,
  targetCgpa: number,
  futureSemesters: number
): TargetGpaCalculation {
  const validCurrent = Number.isFinite(currentCgpa) && currentCgpa >= 0 && currentCgpa <= gradeMax();
  const validCompleted = Number.isInteger(completedSemesters) && completedSemesters >= 0;
  const validTarget = Number.isFinite(targetCgpa) && targetCgpa >= 0 && targetCgpa <= gradeMax();
  const validFuture = Number.isInteger(futureSemesters) && futureSemesters > 0;

  if (!validCurrent || !validCompleted || !validTarget || !validFuture) {
    return {
      currentAverage: validCurrent ? currentCgpa : null,
      completedSemesters: validCompleted ? completedSemesters : 0,
      requiredFutureGpa: null,
      achievable: false,
      maxAchievableCgpa: null,
    };
  }

  const totalSemesters = completedSemesters + futureSemesters;
  const completedSum = currentCgpa * completedSemesters;
  const requiredFutureGpa = (targetCgpa * totalSemesters - completedSum) / futureSemesters;
  const maxAchievableCgpa = (completedSum + gradeMax() * futureSemesters) / totalSemesters;

  return {
    currentAverage: completedSemesters > 0 ? currentCgpa : null,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa >= 0 && requiredFutureGpa <= gradeMax(),
    maxAchievableCgpa,
  };
}

/**
 * Builds a feasible course grade combination that meets or exceeds a target semester GPA.
 */
export function calculateTargetSemesterPlan(
  courses: PlannedCourseInput[],
  targetGpa: number
): TargetSemesterPlanResult {
  const validTarget = Number.isFinite(targetGpa) && targetGpa >= 0 && targetGpa <= gradeMax() ? targetGpa : null;
  const hasIncompleteUnits = courses.some(c => {
    const u = typeof c.units === 'number' ? c.units : Number(c.units);
    return !Number.isFinite(u) || u <= 0;
  });

  const validCourses = courses
    .map((c, idx) => ({
      id: c.id,
      code: c.code.trim() || `Course ${idx + 1}`,
      units: typeof c.units === 'number' ? c.units : Number(c.units),
    }))
    .filter(c => Number.isFinite(c.units) && c.units > 0);

  const totalUnits = validCourses.reduce((sum, c) => sum + c.units, 0);
  if (validTarget === null || totalUnits <= 0) {
    return {
      totalUnits,
      hasIncompleteUnits,
      targetGpa: validTarget,
      requiredWeightedPoints: null,
      achievable: false,
      projectedGpa: null,
      projectedPoints: 0,
      courses: [],
    };
  }

  const requiredWeightedPoints = validTarget * totalUnits;
  const achievable = validTarget <= gradeMax() && validTarget >= 0;

  // Start all courses at the highest grade ('A' = 5 pts) if achievable, then step down courses
  // while keeping total weighted points >= requiredWeightedPoints so the combination is realistic.
  const ladder=gradingBands().map(b=>({grade:b.grade,points:b.points,minScore:b.min}));
  const assignedIndices = validCourses.map(() => 0);
  let currentPoints = validCourses.reduce((sum, c) => sum + c.units * gradeMax(), 0);

  if (achievable) {
    // Greedily lower grades one step at a time in round-robin order as long as we still meet requiredWeightedPoints
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = validCourses.length - 1; i >= 0; i -= 1) {
        const currentIdx = assignedIndices[i];
        if (currentIdx < ladder.length - 2) {
          // Don't suggest 'F' unless target is 0
          const nextIdx = currentIdx + 1;
          const pointDrop = validCourses[i].units * (ladder[currentIdx].points - ladder[nextIdx].points);
          if (currentPoints - pointDrop + 1e-9 >= requiredWeightedPoints) {
            assignedIndices[i] = nextIdx;
            currentPoints -= pointDrop;
            changed = true;
          }
        }
      }
    }
  }

  const plannedCourses: PlannedCourseCombinationItem[] = validCourses.map((c, idx) => {
    const chosen = ladder[assignedIndices[idx]];
    return {
      id: c.id,
      code: c.code,
      units: c.units,
      suggestedGrade: chosen.grade,
      points: chosen.points,
      weightedPoints: c.units * chosen.points,
      minScoreRequired: chosen.minScore,
    };
  });

  return {
    totalUnits,
    hasIncompleteUnits,
    targetGpa: validTarget,
    requiredWeightedPoints,
    achievable,
    projectedGpa: achievable ? currentPoints / totalUnits : null,
    projectedPoints: currentPoints,
    courses: plannedCourses,
  };
}

export function gradeFromScore(score: number): GradeBand | null {
  if (!Number.isFinite(score) || score < 0 || score > 100) return null;
  return gradingBands().find(band => score >= band.min && score <= band.max) || null;
}

export function pointsFromGrade(grade: string): number | null {
  const band = gradingBands().find(item => item.grade === grade.toUpperCase());
  return band ? band.points : null;
}

export function calculateSemester(courses: AcademicCourse[]): SemesterCalculation {
  if (!courses.length) {
    return {
      courses: [],
      totalUnits: 0,
      totalWeightedPoints: 0,
      gpa: null,
      errors: ['Add at least one course to calculate your semester GPA.'],
      failedCourses: [],
    };
  }
  const errors: string[] = [];
  const calculations = courses.map((course, index) => {
    const label = course.code.trim() || `Course ${index + 1}`;
    const units = typeof course.units === 'number' ? course.units : Number(course.units);
    const score = course.score === '' ? null : Number(course.score);
    const derived = score === null ? null : gradeFromScore(score);
    const providedPoints = course.grade ? pointsFromGrade(course.grade) : null;
    if (!Number.isFinite(units) || units <= 0) {
      if (course.unitsVerified === false) {
        errors.push(`Confirm credit units for ${label} before calculating your GPA.`);
      } else {
        errors.push(`Enter credit units greater than 0 for ${label}.`);
      }
    }
    if (score !== null && !derived) errors.push(`Enter a score between 0 and 100 for ${label}.`);
    if (derived && course.grade && derived.grade !== course.grade) {
      errors.push(`The grade and score for ${label} do not match. Select grade ${derived.grade} or update the score.`);
    }
    if (!derived && providedPoints === null) errors.push(`Select a grade (A–F) or enter a score (0–100) for ${label}.`);
    const points = derived?.points ?? providedPoints ?? 0;
    return {
      course,
      points,
      weightedPoints: Number.isFinite(units) && units > 0 ? units * points : 0,
      failed: points === 0,
    };
  });
  const valid = calculations.filter(
    item =>
      Number.isFinite(Number(item.course.units)) &&
      Number(item.course.units) > 0 &&
      (pointsFromGrade(item.course.grade) !== null || gradeFromScore(Number(item.course.score)) !== null)
  );
  const totalUnits = valid.reduce((sum, item) => sum + Number(item.course.units), 0);
  const totalWeightedPoints = valid.reduce((sum, item) => sum + item.weightedPoints, 0);
  return {
    courses: calculations,
    totalUnits,
    totalWeightedPoints,
    gpa: totalUnits > 0 && errors.length === 0 ? totalWeightedPoints / totalUnits : null,
    errors,
    failedCourses: calculations.filter(item => item.failed),
  };
}

export function calculateCgpa(semesters: SemesterGpaRecord[], expectedSemesters?: number) {
  const unique = new Map(
    semesters
      .filter(item => Number.isFinite(item.gpa) && item.gpa >= 0 && item.gpa <= gradeMax())
      .map(item => [item.id, item])
  );
  const values = [...unique.values()];
  const sum = values.reduce((acc, item) => acc + item.gpa, 0);
  const expected =
    typeof expectedSemesters === 'number' && Number.isInteger(expectedSemesters) && expectedSemesters > 0
      ? expectedSemesters
      : null;
  const missingSemesters = expected !== null ? Math.max(0, expected - values.length) : 0;
  return {
    value: values.length ? sum / values.length : null,
    sum,
    semesters: values,
    expectedSemesters: expected,
    missingSemesters,
    isPartialHistory: expected !== null ? values.length > 0 && values.length < expected : false,
  };
}

export const formatAcademicNumber = (value: number | null) => (value === null ? '--' : value.toFixed(2));

export function createEmptyCourse(index: number): AcademicCourse {
  return {
    id: `course-${Date.now()}-${index}`,
    code: '',
    title: '',
    units: '',
    unitsVerified: true,
    grade: '',
    score: '',
  };
}

// ============================================================================
// GPA CALCULATOR DRAFT PERSISTENCE (FREE & PRO)
// ============================================================================

export interface DraftSemesterRow {
  id: string;
  label: string;
  gpaInput: string;
  source: 'calculated' | 'reported';
  courses?: AcademicCourse[];
}

export interface CalculatorDraftState {
  version: 2;
  ownerId: string;
  updatedAt: number;
  view?: 'overview' | 'semester' | 'planner';
  semesterRows: DraftSemesterRow[];
  expectedSemestersInput: string;
  showCourseGpaTool: boolean;
  label: string;
  courses: AcademicCourse[];
  coursesBySelection: Record<string, AcademicCourse[]>;
  plannerCurrentCgpa: string;
  plannerCompletedSemesters: string;
  plannerHasCustomSummary: boolean;
  target: string;
  futureSemesters: string;
  targetSemesterGpaInput: string;
  planSemesterLabel: string;
  plannedCourses: PlannedCourseInput[];
  plannedCoursesBySelection: Record<string, PlannedCourseInput[]>;
  caScoreForTarget: string;
  caInputMode: 'marks30' | 'percent100';
  assessmentScheme: '30_70' | '40_60' | 'custom';
  customCaWeight: string;
}

const VALID_GRADES = new Set<string>(['A', 'B', 'C', 'D', 'E', 'F', '']);

export function normalizeDraftOwnerId(userId?: string | null): string {
  const clean = String(userId || '').trim();
  return clean || 'guest';
}

export function getCalculatorDraftStorageKey(userId?: string | null): string {
  return `paperstack_gpa_draft_v2_${gradeMax()===4?"four_":""}${normalizeDraftOwnerId(userId)}`;
}

export function buildSemesterSelectionKey(
  departmentId?: string | null,
  option?: string | null,
  semesterLabel?: string | null
): string {
  const deptPart = String(departmentId || 'general').trim().toLowerCase() || 'general';
  const optPart = String(option || 'general').trim().toLowerCase() || 'general';
  const labelPart = String(semesterLabel || '100L · First semester').trim().toLowerCase();
  return `${deptPart}::${optPart}::${labelPart}`;
}

export function sanitizeDraftCourse(raw: unknown, index = 0): AcademicCourse | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `draft-course-${index}`;
  const code = typeof item.code === 'string' ? item.code : '';
  const title = typeof item.title === 'string' ? item.title : '';
  const rawUnits = item.units;
  const units: number | '' =
    rawUnits === '' || rawUnits === null || rawUnits === undefined
      ? ''
      : Number.isFinite(Number(rawUnits)) && Number(rawUnits) >= 0
      ? Number(rawUnits)
      : '';
  const rawGrade = typeof item.grade === 'string' ? item.grade.toUpperCase().trim() : '';
  const grade = (VALID_GRADES.has(rawGrade) ? rawGrade : '') as LetterGrade | '';
  const rawScore = item.score;
  const score: number | '' =
    rawScore === '' || rawScore === null || rawScore === undefined
      ? ''
      : Number.isFinite(Number(rawScore)) && Number(rawScore) >= 0 && Number(rawScore) <= 100
      ? Number(rawScore)
      : '';

  return {
    id,
    code,
    title,
    units,
    unitsVerified: typeof item.unitsVerified === 'boolean' ? item.unitsVerified : true,
    option: typeof item.option === 'string' ? item.option : null,
    grade,
    score,
  };
}

export function sanitizePlannedCourse(raw: unknown, index = 0): PlannedCourseInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `draft-plan-${index}`;
  const code = typeof item.code === 'string' ? item.code : '';
  const title = typeof item.title === 'string' ? item.title : undefined;
  const rawUnits = item.units;
  const units: number | '' =
    rawUnits === '' || rawUnits === null || rawUnits === undefined
      ? ''
      : Number.isFinite(Number(rawUnits)) && Number(rawUnits) >= 0
      ? Number(rawUnits)
      : '';
  return {
    id,
    code,
    title,
    units,
    unitsVerified: typeof item.unitsVerified === 'boolean' ? item.unitsVerified : true,
  };
}

export function parseCalculatorDraft(
  rawJson: string | null | undefined,
  expectedUserId?: string | null
): CalculatorDraftState | null {
  if (!rawJson || typeof rawJson !== 'string') return null;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== 2) return null;

    const expectedOwner = normalizeDraftOwnerId(expectedUserId);
    const draftOwner = normalizeDraftOwnerId(typeof parsed.ownerId === 'string' ? parsed.ownerId : '');
    if (draftOwner !== expectedOwner) return null;

    const rawRows = Array.isArray(parsed.semesterRows) ? parsed.semesterRows : [];
    const semesterRows: DraftSemesterRow[] = rawRows
      .map((row, idx) => {
        if (!row || typeof row !== 'object') return null;
        const r = row as Record<string, unknown>;
        const label = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : `Semester ${idx + 1}`;
        const gpaInput = typeof r.gpaInput === 'string' ? r.gpaInput : r.gpaInput !== undefined && r.gpaInput !== null ? String(r.gpaInput) : '';
        const source: 'calculated' | 'reported' = r.source === 'calculated' ? 'calculated' : 'reported';
        const rowCourses = Array.isArray(r.courses)
          ? r.courses.map((c, cIdx) => sanitizeDraftCourse(c, cIdx)).filter((c): c is AcademicCourse => c !== null)
          : undefined;
        return {
          id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `sem-${idx + 1}`,
          label,
          gpaInput,
          source,
          ...(rowCourses ? { courses: rowCourses } : {}),
        };
      })
      .filter((r): r is DraftSemesterRow => r !== null);

    const courses = Array.isArray(parsed.courses)
      ? parsed.courses.map((c, idx) => sanitizeDraftCourse(c, idx)).filter((c): c is AcademicCourse => c !== null)
      : [];

    const coursesBySelection: Record<string, AcademicCourse[]> = {};
    if (parsed.coursesBySelection && typeof parsed.coursesBySelection === 'object') {
      for (const [selKey, list] of Object.entries(parsed.coursesBySelection as Record<string, unknown>)) {
        if (Array.isArray(list)) {
          coursesBySelection[selKey] = list
            .map((c, idx) => sanitizeDraftCourse(c, idx))
            .filter((c): c is AcademicCourse => c !== null);
        }
      }
    }

    const plannedCourses = Array.isArray(parsed.plannedCourses)
      ? parsed.plannedCourses.map((c, idx) => sanitizePlannedCourse(c, idx)).filter((c): c is PlannedCourseInput => c !== null)
      : [];

    const plannedCoursesBySelection: Record<string, PlannedCourseInput[]> = {};
    if (parsed.plannedCoursesBySelection && typeof parsed.plannedCoursesBySelection === 'object') {
      for (const [selKey, list] of Object.entries(parsed.plannedCoursesBySelection as Record<string, unknown>)) {
        if (Array.isArray(list)) {
          plannedCoursesBySelection[selKey] = list
            .map((c, idx) => sanitizePlannedCourse(c, idx))
            .filter((c): c is PlannedCourseInput => c !== null);
        }
      }
    }

    const view =
      parsed.view === 'overview' || parsed.view === 'semester' || parsed.view === 'planner'
        ? parsed.view
        : undefined;

    return {
      version: 2,
      ownerId: expectedOwner,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      view,
      semesterRows:
        semesterRows.length > 0
          ? semesterRows
          : [
              { id: 'sem-1', label: '100L · First semester', gpaInput: '', source: 'reported' },
              { id: 'sem-2', label: '100L · Second semester', gpaInput: '', source: 'reported' },
            ],
      expectedSemestersInput: typeof parsed.expectedSemestersInput === 'string' ? parsed.expectedSemestersInput : '',
      showCourseGpaTool: Boolean(parsed.showCourseGpaTool),
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim() : '100L · First semester',
      courses,
      coursesBySelection,
      plannerCurrentCgpa: typeof parsed.plannerCurrentCgpa === 'string' ? parsed.plannerCurrentCgpa : '',
      plannerCompletedSemesters:
        typeof parsed.plannerCompletedSemesters === 'string' ? parsed.plannerCompletedSemesters : '',
      plannerHasCustomSummary: Boolean(parsed.plannerHasCustomSummary),
      target: typeof parsed.target === 'string' && parsed.target.trim() ? parsed.target : '4.50',
      futureSemesters:
        typeof parsed.futureSemesters === 'string' && parsed.futureSemesters.trim() ? parsed.futureSemesters : '2',
      targetSemesterGpaInput:
        typeof parsed.targetSemesterGpaInput === 'string' && parsed.targetSemesterGpaInput.trim()
          ? parsed.targetSemesterGpaInput
          : '4.20',
      planSemesterLabel:
        typeof parsed.planSemesterLabel === 'string' && parsed.planSemesterLabel.trim()
          ? parsed.planSemesterLabel.trim()
          : '100L · First semester',
      plannedCourses,
      plannedCoursesBySelection,
      caScoreForTarget: typeof parsed.caScoreForTarget === 'string' ? parsed.caScoreForTarget : '20',
      caInputMode: parsed.caInputMode === 'percent100' ? 'percent100' : 'marks30',
      assessmentScheme:
        parsed.assessmentScheme === '40_60' || parsed.assessmentScheme === 'custom'
          ? parsed.assessmentScheme
          : '30_70',
      customCaWeight: typeof parsed.customCaWeight === 'string' ? parsed.customCaWeight : '30',
    };
  } catch {
    return null;
  }
}

export function serializeCalculatorDraft(
  state: Omit<CalculatorDraftState, 'version' | 'ownerId' | 'updatedAt'>,
  userId?: string | null
): string {
  const payload: CalculatorDraftState = {
    ...state,
    version: 2,
    ownerId: normalizeDraftOwnerId(userId),
    updatedAt: Date.now(),
  };
  return JSON.stringify(payload);
}

export function hasMeaningfulCalculatorDraft(draft: CalculatorDraftState | null | undefined): boolean {
  if (!draft) return false;
  if (draft.semesterRows.some(r => r.gpaInput.trim() !== '')) return true;
  if (draft.semesterRows.length > 2) return true;
  if (draft.courses.some(c => c.grade !== '' || c.score !== '' || (!c.id.startsWith('catalog-') && (c.code.trim() !== '' || c.title.trim() !== '')))) {
    return true;
  }
  for (const list of Object.values(draft.coursesBySelection || {})) {
    if (list.some(c => c.grade !== '' || c.score !== '' || (!c.id.startsWith('catalog-') && (c.code.trim() !== '' || c.title.trim() !== '')))) {
      return true;
    }
  }
  if (draft.plannerHasCustomSummary && (draft.plannerCurrentCgpa.trim() !== '' || draft.plannerCompletedSemesters.trim() !== '')) {
    return true;
  }
  return false;
}

const fourPointBands = INITIAL_GRADING_SCALE.filter(b => b.grade !== 'E').map(b => ({
  ...b, points: Math.max(0, b.points - 1), max: b.grade === 'F' ? 44 : b.max,
}));
let scale: 4 | 5 = 5;
export function selectGradeScale(value: 4 | 5) { scale = value; }
export function gradeMax() { return scale; }
export function gradingBands() { return scale === 4 ? fourPointBands : INITIAL_GRADING_SCALE; }
