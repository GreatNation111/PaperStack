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
  const targets: ExamScoreTargetRow[] = INITIAL_GRADING_SCALE.filter(band => band.grade !== 'F').map(band => {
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
  const validGpas = currentGpas.filter(gpa => Number.isFinite(gpa) && gpa >= 0 && gpa <= 5);
  const completedSemesters = validGpas.length;
  const sumCompleted = validGpas.reduce((sum, gpa) => sum + gpa, 0);
  const currentAverage = completedSemesters ? sumCompleted / completedSemesters : null;
  const validTarget = Number.isFinite(target) && target >= 0 && target <= 5;
  const validFuture = Number.isFinite(futureSemesters) && futureSemesters > 0;

  const requiredFutureGpa =
    validTarget && validFuture
      ? (target * (completedSemesters + futureSemesters) - sumCompleted) / futureSemesters
      : null;

  const maxAchievableCgpa =
    validFuture && completedSemesters + futureSemesters > 0
      ? (sumCompleted + 5 * futureSemesters) / (completedSemesters + futureSemesters)
      : null;

  return {
    currentAverage,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa !== null && requiredFutureGpa >= 0 && requiredFutureGpa <= 5,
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
  const validCurrent = Number.isFinite(currentCgpa) && currentCgpa >= 0 && currentCgpa <= 5;
  const validCompleted = Number.isInteger(completedSemesters) && completedSemesters >= 0;
  const validTarget = Number.isFinite(targetCgpa) && targetCgpa >= 0 && targetCgpa <= 5;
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
  const maxAchievableCgpa = (completedSum + 5 * futureSemesters) / totalSemesters;

  return {
    currentAverage: completedSemesters > 0 ? currentCgpa : null,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa >= 0 && requiredFutureGpa <= 5,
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
  const validTarget = Number.isFinite(targetGpa) && targetGpa >= 0 && targetGpa <= 5 ? targetGpa : null;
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
  const achievable = validTarget <= 5 && validTarget >= 0;

  // Start all courses at the highest grade ('A' = 5 pts) if achievable, then step down courses
  // while keeping total weighted points >= requiredWeightedPoints so the combination is realistic.
  const ladder: { grade: LetterGrade; points: number; minScore: number }[] = [
    { grade: 'A', points: 5, minScore: 70 },
    { grade: 'B', points: 4, minScore: 60 },
    { grade: 'C', points: 3, minScore: 50 },
    { grade: 'D', points: 2, minScore: 45 },
    { grade: 'E', points: 1, minScore: 40 },
    { grade: 'F', points: 0, minScore: 0 },
  ];

  const assignedIndices = validCourses.map(() => 0); // start at 'A' (index 0)
  let currentPoints = validCourses.reduce((sum, c) => sum + c.units * 5, 0);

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
  return INITIAL_GRADING_SCALE.find(band => score >= band.min && score <= band.max) || null;
}

export function pointsFromGrade(grade: string): number | null {
  const band = INITIAL_GRADING_SCALE.find(item => item.grade === grade.toUpperCase());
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
      .filter(item => Number.isFinite(item.gpa) && item.gpa >= 0 && item.gpa <= 5)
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
