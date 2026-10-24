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

export function calculateCaExam(caScore: number, examScore: number) {
  const valid = Number.isFinite(caScore) && Number.isFinite(examScore) && caScore >= 0 && caScore <= 100 && examScore >= 0 && examScore <= 100;
  return { valid, total: valid ? (caScore * 0.3) + (examScore * 0.7) : null, grade: valid ? gradeFromScore((caScore * 0.3) + (examScore * 0.7))?.grade || null : null };
}

export function calculateTargetGpa(currentGpas: number[], target: number, futureSemesters: number) {
  const validGpas = currentGpas.filter(gpa => Number.isFinite(gpa) && gpa >= 0 && gpa <= 5);
  const requiredFutureGpa = futureSemesters > 0 ? (target * (validGpas.length + futureSemesters) - validGpas.reduce((sum, gpa) => sum + gpa, 0)) / futureSemesters : null;
  return { currentAverage: validGpas.length ? validGpas.reduce((sum, gpa) => sum + gpa, 0) / validGpas.length : null, requiredFutureGpa, achievable: requiredFutureGpa !== null && requiredFutureGpa >= 0 && requiredFutureGpa <= 5 };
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
  const errors: string[] = [];
  const calculations = courses.map((course, index) => {
    const label = course.code.trim() || `Course ${index + 1}`;
    const units = typeof course.units === 'number' ? course.units : Number(course.units);
    const score = course.score === '' ? null : Number(course.score);
    const derived = score === null ? null : gradeFromScore(score);
    const providedPoints = course.grade ? pointsFromGrade(course.grade) : null;
    if (!Number.isFinite(units) || units <= 0) errors.push(`Enter credit units greater than 0 for ${label}.`);
    if (score !== null && !derived) errors.push(`Enter a score between 0 and 100 for ${label}.`);
    if (derived && course.grade && derived.grade !== course.grade) errors.push(`The grade and score for ${label} do not match. Select grade ${derived.grade} or update the score.`);
    if (!derived && providedPoints === null) errors.push(`Select a grade (A–F) or enter a score (0–100) for ${label}.`);
    const points = derived?.points ?? providedPoints ?? 0;
    return { course, points, weightedPoints: Number.isFinite(units) && units > 0 ? units * points : 0, failed: points === 0 };
  });
  const valid = calculations.filter(item => Number.isFinite(Number(item.course.units)) && Number(item.course.units) > 0 && (pointsFromGrade(item.course.grade) !== null || gradeFromScore(Number(item.course.score)) !== null));
  const totalUnits = valid.reduce((sum, item) => sum + Number(item.course.units), 0);
  const totalWeightedPoints = valid.reduce((sum, item) => sum + item.weightedPoints, 0);
  return { courses: calculations, totalUnits, totalWeightedPoints, gpa: totalUnits > 0 && errors.length === 0 ? totalWeightedPoints / totalUnits : null, errors, failedCourses: calculations.filter(item => item.failed) };
}

export function calculateCgpa(semesters: SemesterGpaRecord[]) {
  const unique = new Map(semesters.filter(item => Number.isFinite(item.gpa) && item.gpa >= 0 && item.gpa <= 5).map(item => [item.id, item]));
  const values = [...unique.values()];
  return { value: values.length ? values.reduce((sum, item) => sum + item.gpa, 0) / values.length : null, semesters: values };
}

export const formatAcademicNumber = (value: number | null) => value === null ? '--' : value.toFixed(2);

export function createEmptyCourse(index: number): AcademicCourse {
  return { id: `course-${Date.now()}-${index}`, code: '', title: '', units: '', grade: '', score: '' };
}
