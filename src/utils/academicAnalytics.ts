import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type AcademicFeatureEvent =
  | 'cgpa_calculated'
  | 'semester_gpa_calculated'
  | 'result_imported'
  | 'target_planner_used'
  | 'academic_space_opened';

const EVENT_FIELD_MAP: Record<AcademicFeatureEvent, string> = {
  cgpa_calculated: 'cgpaCalculations',
  semester_gpa_calculated: 'semesterGpaCalculations',
  result_imported: 'resultImports',
  target_planner_used: 'targetPlannerRuns',
  academic_space_opened: 'academicSpaceViews',
};

const sessionRecordedEvents = new Set<string>();

/**
 * Records privacy-safe aggregate feature usage for the Admin Dashboard.
 * Never stores grades, GPA values, or course codes—only usage counts and timestamps.
 */
export async function trackAcademicFeatureUsage(
  userId: string | undefined,
  event: AcademicFeatureEvent,
  options?: { deduplicatePerSession?: boolean; userLevel?: string }
): Promise<void> {
  if (!userId) return;

  const dedupeKey = `${userId}:${event}`;
  if (options?.deduplicatePerSession && sessionRecordedEvents.has(dedupeKey)) {
    return;
  }
  if (options?.deduplicatePerSession) {
    sessionRecordedEvents.add(dedupeKey);
  }

  const counterField = EVENT_FIELD_MAP[event];
  try {
    const payload: Record<string, unknown> = {
      userId,
      [counterField]: increment(1),
      totalInteractions: increment(1),
      lastFeatureUsed: event,
      lastUsedAt: serverTimestamp(),
    };
    if (options?.userLevel) {
      payload.userLevel = options.userLevel;
    }

    await setDoc(doc(db, 'academic_feature_usage', userId), payload, { merge: true });
  } catch {
    // Non-blocking telemetry: ignore permission or network errors silently
  }
}
