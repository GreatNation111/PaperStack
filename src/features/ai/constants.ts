/** Working name for PaperStack's study companion. Rename the AI here. */
export const AI_NAME = 'Stacky';

export const SAMPLE_STUDENT_NAME = 'Samuel';

export const FREE_EXPLANATION_LIMIT = 3;

/** Sample "already used today" count, so the desk opens with 2 of 3 left. */
export const SAMPLE_EXPLANATIONS_ALREADY_USED = 1;

export const SAMPLE_PROFILE = {
  name: SAMPLE_STUDENT_NAME,
  school: 'YABATECH',
  department: 'Education',
  level: '100 Level',
  courseCode: 'GSP 101',
  courseTitle: 'The Use of English',
  daysToExam: 6,
  streakDays: 12,
  readiness: 72,
} as const;
