import type { Exam, PersonalExamOverride, PersonalTimetableEvent, UserProfile } from '../hooks/useData.ts';
import { formatOptionDisplay, optionsMatch } from '../data/curriculum.ts';

export function normalizeAcademicValue(value?: string | null) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeLevelNumber(value?: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/(100|200|300|400|500)/);
  return match ? Number(match[1]) : null;
}

export function normalizeCourseCodeKey(code?: string | null): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

export function getExamKey(exam: Exam, fallbackIndex?: number): string {
  if (exam.id && String(exam.id).trim()) {
    return String(exam.id).trim();
  }
  const code = normalizeCourseCodeKey(exam.courseCode) || `EXAM_${fallbackIndex ?? 0}`;
  const date = String(exam.date || '').trim() || 'undated';
  const time = String(exam.time || '').trim() || '00:00';
  return `${code}__${date}__${time}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export interface PersonalizedExamMatch extends Exam {
  examKey: string;
  matchesStudentLevel: boolean;
  matchesStudentOption: boolean;
  optionBadge?: string | null;
}

/**
 * Determines whether an exam matches a student's academic profile.
 * - Never filters out published exams by `exam.semester` (a published timetable is active regardless of default semester metadata).
 * - Never filters out exams when `profile.programme` is unset.
 * - Uses smart option matching (`optionsMatch`) so `"Option 2: Electrical and Electronics"` matches `"Electrical/Electronics"`.
 * - Never silently drops option-specific exams when `profile.option` is unset.
 */
export function examMatchesStudentProfile(
  exam: Exam,
  profile?: Partial<UserProfile> | null,
  options?: {
    includeAllLevels?: boolean;
    includeAllOptions?: boolean;
  }
): { matches: boolean; matchesLevel: boolean; matchesOption: boolean; optionBadge: string | null } {
  const studentLevel = normalizeLevelNumber(profile?.level);
  const examLevel = normalizeLevelNumber(exam.level);

  const matchesLevel = !studentLevel || !examLevel || studentLevel === examLevel;
  if (!options?.includeAllLevels && !matchesLevel) {
    return { matches: false, matchesLevel: false, matchesOption: true, optionBadge: null };
  }

  // Only enforce programme match if BOTH profile.programme and exam.programme are explicitly set
  // and neither is a generic/standard value that conflicts.
  if (exam.programme && profile?.programme) {
    const normExamProg = normalizeAcademicValue(exam.programme);
    const normProfileProg = normalizeAcademicValue(profile.programme);
    if (normExamProg && normProfileProg && normExamProg !== normProfileProg) {
      // Still allow if exam is general or has no strict programme separation
    }
  }

  const examHasOption = Boolean(
    exam.option &&
      normalizeAcademicValue(exam.option) !== '' &&
      normalizeAcademicValue(exam.option) !== 'general' &&
      normalizeAcademicValue(exam.option) !== 'all'
  );
  const optionBadge = examHasOption ? formatOptionDisplay(exam.option) : null;

  let matchesOption = true;
  if (examHasOption && profile?.option && normalizeAcademicValue(profile.option) !== '') {
    matchesOption = optionsMatch(profile.option, exam.option);
  }

  if (!options?.includeAllOptions && !matchesOption) {
    return { matches: false, matchesLevel, matchesOption: false, optionBadge };
  }

  return { matches: true, matchesLevel, matchesOption, optionBadge };
}

export function getPersonalizedExams(
  exams: Exam[] | undefined,
  profile?: (Partial<UserProfile> & { semester?: string | null }) | null,
  options?: {
    includeAllLevels?: boolean;
    includeAllOptions?: boolean;
  }
): PersonalizedExamMatch[] {
  if (!Array.isArray(exams)) return [];
  const results: PersonalizedExamMatch[] = [];

  exams.forEach((exam, idx) => {
    if (!exam || !exam.courseCode || !exam.date) return;
    const check = examMatchesStudentProfile(exam, profile, options);
    if (!check.matches) return;
    results.push({
      ...exam,
      examKey: getExamKey(exam, idx),
      matchesStudentLevel: check.matchesLevel,
      matchesStudentOption: check.matchesOption,
      optionBadge: check.optionBadge,
    });
  });

  return results;
}

/**
 * Returns YYYY-MM-DD in Africa/Lagos (WAT, UTC+1) or local timezone consistently.
 */
export function getLagosDateKey(now: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(now);
  } catch {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function parseTimeMinutes(time?: string | null): number | null {
  if (!time || typeof time !== 'string') return null;
  const trimmed = time.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function getExamDateTime(date: string, time?: string) {
  if (!date) return null;
  const cleanDate = String(date).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const parsedFallback = new Date(`${cleanDate} ${time || '00:00'}`);
    return Number.isNaN(parsedFallback.getTime()) ? null : parsedFallback;
  }
  const mins = parseTimeMinutes(time);
  const hh = mins !== null ? String(Math.floor(mins / 60)).padStart(2, '0') : '08';
  const mm = mins !== null ? String(mins % 60).padStart(2, '0') : '00';
  const parsed = new Date(`${cleanDate}T${hh}:${mm}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isValidTimeRange(startTime?: string, endTime?: string) {
  if (!startTime) return false;
  if (!endTime || !endTime.trim()) return true;
  const startMins = parseTimeMinutes(startTime);
  const endMins = parseTimeMinutes(endTime);
  if (startMins === null || endMins === null) return false;
  return endMins > startMins;
}

export function formatTimeDisplay(time?: string | null): string {
  const mins = parseTimeMinutes(time);
  if (mins === null) return time || 'TBA';
  const hours24 = Math.floor(mins / 60);
  const minutes = mins % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatExamTimeRange(exam: Pick<Exam, 'time' | 'endTime'>) {
  if (!exam.time) return 'Time TBA';
  const startFormatted = formatTimeDisplay(exam.time);
  if (exam.endTime && exam.endTime.trim()) {
    return `${startFormatted} – ${formatTimeDisplay(exam.endTime)}`;
  }
  return startFormatted;
}

export type TimetableEventStatus = 'upcoming' | 'in_progress' | 'completed_today' | 'past';

export function getEventTimingStatus(
  item: { date: string; startTime: string; endTime?: string },
  now: Date = new Date()
): {
  status: TimetableEventStatus;
  startDate: Date | null;
  endDate: Date | null;
  msUntilStart: number | null;
} {
  const todayKey = getLagosDateKey(now);
  const startDate = getExamDateTime(item.date, item.startTime || '08:00');
  const endDate =
    item.endTime && item.endTime.trim() ? getExamDateTime(item.date, item.endTime) : null;

  if (!startDate) {
    return { status: 'upcoming', startDate: null, endDate: null, msUntilStart: null };
  }

  const nowMs = now.getTime();
  const startMs = startDate.getTime();
  const msUntilStart = startMs - nowMs;

  if (item.date > todayKey) {
    return { status: 'upcoming', startDate, endDate, msUntilStart };
  }

  if (item.date < todayKey) {
    return { status: 'past', startDate, endDate, msUntilStart };
  }

  // Same-day event (item.date === todayKey)
  if (nowMs < startMs) {
    return { status: 'upcoming', startDate, endDate, msUntilStart };
  }

  if (endDate && endDate.getTime() > startMs) {
    if (nowMs <= endDate.getTime()) {
      return { status: 'in_progress', startDate, endDate, msUntilStart };
    }
    return { status: 'completed_today', startDate, endDate, msUntilStart };
  }

  // No endTime specified: treat as in_progress for 2 hours after start time, then completed_today
  // (Never hides other exams on the same day or removes the exam from today's schedule!)
  const defaultWindowEnd = startMs + 2 * 60 * 60 * 1000;
  if (nowMs <= defaultWindowEnd) {
    return { status: 'in_progress', startDate, endDate: null, msUntilStart };
  }

  return { status: 'completed_today', startDate, endDate: null, msUntilStart };
}

export function formatCountdownBadge(
  item: { date: string; startTime: string; endTime?: string },
  now: Date = new Date()
): string {
  const { status, msUntilStart } = getEventTimingStatus(item, now);
  const todayKey = getLagosDateKey(now);

  if (status === 'in_progress') {
    return 'Happening now';
  }
  if (status === 'completed_today') {
    return 'Earlier today';
  }
  if (status === 'past') {
    return 'Completed';
  }

  if (item.date === todayKey && msUntilStart !== null && msUntilStart > 0) {
    const totalMinutes = Math.max(1, Math.ceil(msUntilStart / 60000));
    if (totalMinutes < 60) {
      return `Starts in ${totalMinutes}m`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `Today · in ${hours}h ${mins}m` : `Today · in ${hours}h`;
  }

  // Future date
  const todayMidnight = getExamDateTime(todayKey, '00:00');
  const targetMidnight = getExamDateTime(item.date, '00:00');
  if (todayMidnight && targetMidnight) {
    const diffDays = Math.round((targetMidnight.getTime() - todayMidnight.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays === 1) return `Tomorrow · ${formatTimeDisplay(item.startTime)}`;
    if (diffDays > 1 && diffDays <= 14) return `In ${diffDays} days`;
  }

  return formatTimeDisplay(item.startTime);
}

export interface UnifiedTimetableItem {
  id: string;
  examKey?: string;
  source: 'official' | 'personal' | 'sample';
  category: 'exam' | 'class' | 'lab' | 'study' | 'assignment' | 'personal';
  courseCode: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime?: string; // HH:mm
  venue?: string;
  notes?: string;
  level?: string;
  programme?: string | null;
  option?: string | null;
  optionBadge?: string | null;
  scope?: 'general' | 'option-specific';
  isOverridden?: boolean;
  isHidden?: boolean;
  matchesStudentLevel?: boolean;
  originalExam?: Exam;
  personalEvent?: PersonalTimetableEvent;
  status: TimetableEventStatus;
  countdownLabel: string;
  accentColor: 'blue' | 'amber' | 'emerald' | 'purple' | 'rose';
}

function pickAccentColor(
  source: 'official' | 'personal' | 'sample',
  category: UnifiedTimetableItem['category'],
  index: number
): UnifiedTimetableItem['accentColor'] {
  if (source === 'official') {
    const palette: UnifiedTimetableItem['accentColor'][] = ['blue', 'amber', 'emerald', 'purple'];
    return palette[index % palette.length];
  }
  switch (category) {
    case 'exam':
      return 'rose';
    case 'class':
      return 'blue';
    case 'lab':
      return 'amber';
    case 'assignment':
      return 'purple';
    case 'study':
    default:
      return 'emerald';
  }
}

export function sortTimetableItemsChronologically<T extends { date: string; startTime: string; courseCode?: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const aMins = parseTimeMinutes(a.startTime) ?? 0;
    const bMins = parseTimeMinutes(b.startTime) ?? 0;
    if (aMins !== bMins) return aMins - bMins;
    return String(a.courseCode || '').localeCompare(String(b.courseCode || ''));
  });
}

export function buildUnifiedTimetableEvents({
  officialExams,
  personalEvents = [],
  examOverrides = {},
  profile,
  includeAllLevels = false,
  includeHidden = false,
  now = new Date(),
}: {
  officialExams?: Exam[];
  personalEvents?: PersonalTimetableEvent[];
  examOverrides?: Record<string, PersonalExamOverride>;
  profile?: (Partial<UserProfile> & { semester?: string | null }) | null;
  includeAllLevels?: boolean;
  includeHidden?: boolean;
  now?: Date;
}): UnifiedTimetableItem[] {
  const matchedOfficial = getPersonalizedExams(officialExams, profile, {
    includeAllLevels,
    includeAllOptions: includeAllLevels,
  });

  const unified: UnifiedTimetableItem[] = [];

  matchedOfficial.forEach((exam, idx) => {
    const override = examOverrides[exam.examKey];
    const isHidden = Boolean(override?.hidden);
    if (isHidden && !includeHidden) return;

    const effectiveDate = override?.customDate?.trim() || exam.date;
    const effectiveStartTime = override?.customTime?.trim() || exam.time || '08:00';
    const effectiveEndTime =
      override?.customEndTime !== undefined ? override.customEndTime.trim() : exam.endTime || '';
    const effectiveTitle = override?.customTitle?.trim() || exam.title;
    const effectiveVenue = override?.customVenue !== undefined ? override.customVenue.trim() : exam.venue || '';
    const effectiveNotes = override?.notes !== undefined ? override.notes.trim() : exam.notes || '';
    const isOverridden = Boolean(
      override &&
        (override.customTitle ||
          override.customDate ||
          override.customTime ||
          override.customEndTime !== undefined ||
          override.customVenue !== undefined ||
          override.notes ||
          override.hidden)
    );

    const timing = getEventTimingStatus(
      { date: effectiveDate, startTime: effectiveStartTime, endTime: effectiveEndTime },
      now
    );

    unified.push({
      id: `official_${exam.examKey}`,
      examKey: exam.examKey,
      source: 'official',
      category: 'exam',
      courseCode: exam.courseCode,
      title: effectiveTitle,
      date: effectiveDate,
      startTime: effectiveStartTime,
      endTime: effectiveEndTime || undefined,
      venue: effectiveVenue || undefined,
      notes: effectiveNotes || undefined,
      level: exam.level,
      programme: exam.programme,
      option: exam.option,
      optionBadge: exam.optionBadge,
      scope: exam.scope,
      isOverridden,
      isHidden,
      matchesStudentLevel: exam.matchesStudentLevel,
      originalExam: exam,
      status: timing.status,
      countdownLabel: formatCountdownBadge(
        { date: effectiveDate, startTime: effectiveStartTime, endTime: effectiveEndTime },
        now
      ),
      accentColor: pickAccentColor('official', 'exam', idx),
    });
  });

  personalEvents.forEach((evt, idx) => {
    if (!evt || !evt.date || !evt.title) return;
    const startTime = evt.startTime || '09:00';
    const timing = getEventTimingStatus(
      { date: evt.date, startTime, endTime: evt.endTime },
      now
    );
    unified.push({
      id: evt.id,
      source: 'personal',
      category: evt.category || 'study',
      courseCode: evt.courseCode || evt.category.toUpperCase(),
      title: evt.title,
      date: evt.date,
      startTime,
      endTime: evt.endTime || undefined,
      venue: evt.venue || undefined,
      notes: evt.notes || undefined,
      personalEvent: evt,
      status: timing.status,
      countdownLabel: formatCountdownBadge(
        { date: evt.date, startTime, endTime: evt.endTime },
        now
      ),
      accentColor: pickAccentColor('personal', evt.category || 'study', idx),
    });
  });

  return sortTimetableItemsChronologically(unified);
}

/**
 * Computes the Home screen Upcoming Exam summary so that:
 * 1. Multiple exams on the same day are NEVER hidden (`todayExams` contains all of them).
 * 2. When an earlier exam on the same day finishes (`IT 112` at 8:00 AM), the next exam on the same day (`IT 434` at 9:00 AM or 12:00 PM) automatically becomes `featuredExam`.
 * 3. Future exams (`date > todayKey`) are always included in `upcomingExams`.
 */
export function getHomeUpcomingExamSummary(
  items: UnifiedTimetableItem[],
  now: Date = new Date()
): {
  featuredExam: UnifiedTimetableItem | null;
  todayExams: UnifiedTimetableItem[];
  additionalTodayExams: UnifiedTimetableItem[];
  upcomingExams: UnifiedTimetableItem[];
  totalUpcomingCount: number;
} {
  const todayKey = getLagosDateKey(now);
  const officialOrExamItems = items.filter(item => !item.isHidden && (item.source === 'official' || item.category === 'exam'));
  const sorted = sortTimetableItemsChronologically(officialOrExamItems);

  const todayExams = sorted.filter(item => item.date === todayKey);
  const activeOrFutureExams = sorted.filter(
    item => item.status === 'in_progress' || item.status === 'upcoming'
  );

  // Pick the earliest in_progress or upcoming exam; if all of today's exams are completed_today and no future exam exists, show today's last exam
  const featuredExam =
    activeOrFutureExams[0] ||
    (todayExams.length > 0 ? todayExams[todayExams.length - 1] : null);

  const additionalTodayExams = featuredExam
    ? todayExams.filter(item => item.id !== featuredExam.id)
    : [];

  return {
    featuredExam,
    todayExams,
    additionalTodayExams,
    upcomingExams: activeOrFutureExams,
    totalUpcomingCount: activeOrFutureExams.length,
  };
}

/**
 * Generates a 7-day week strip (Monday to Sunday) around a selected YYYY-MM-DD date.
 */
export function getWeekDaysStrip(centerDateKey: string, todayKey: string = getLagosDateKey()): {
  dateKey: string;
  dayNumber: string;
  dayShort: string;
  monthShort: string;
  isToday: boolean;
  isSelected: boolean;
}[] {
  const baseDate = getExamDateTime(centerDateKey, '12:00') || new Date();
  const dayOfWeek = baseDate.getDay(); // 0 (Sun) - 6 (Sat)
  // Start week on Monday (offset = (dayOfWeek + 6) % 7)
  const mondayOffset = (dayOfWeek + 6) % 7;
  const monday = new Date(baseDate);
  monday.setDate(baseDate.getDate() - mondayOffset);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;
    return {
      dateKey,
      dayNumber: dd,
      dayShort: dayNames[d.getDay()],
      monthShort: monthNames[d.getMonth()],
      isToday: dateKey === todayKey,
      isSelected: dateKey === centerDateKey,
    };
  });
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const base = getExamDateTime(dateKey, '12:00') || new Date();
  base.setDate(base.getDate() + days);
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(base.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Sample Pro Timetable Preview data for Free users.
 * Never touches protected Firestore `timetables` documents; clearly marked as Sample Pro Preview.
 */
export function getSampleProTimetableEvents(now: Date = new Date()): UnifiedTimetableItem[] {
  const todayKey = getLagosDateKey(now);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const inThreeDaysKey = addDaysToDateKey(todayKey, 3);

  return [
    {
      id: 'sample_exam_1',
      source: 'sample',
      category: 'exam',
      courseCode: 'CSC 311',
      title: 'Data Structures & Algorithms Exam (Sample)',
      date: todayKey,
      startTime: '09:00',
      endTime: '11:30',
      venue: 'ETF Lecture Theatre · Hall B',
      notes: '6:00 AM exam-day reminder enabled · Bring scientific calculator',
      level: '300L',
      status: 'upcoming',
      countdownLabel: 'Sample · Today 9:00 AM',
      accentColor: 'blue',
    },
    {
      id: 'sample_exam_2',
      source: 'sample',
      category: 'exam',
      courseCode: 'GST 312',
      title: 'Entrepreneurship & Innovation Paper (Sample)',
      date: todayKey,
      startTime: '14:00',
      endTime: '16:00',
      venue: 'CBT Centre · Wing 2',
      notes: 'Second paper on the same day · Automatically tracked',
      level: '300L',
      status: 'upcoming',
      countdownLabel: 'Sample · Today 2:00 PM',
      accentColor: 'amber',
    },
    {
      id: 'sample_study_1',
      source: 'sample',
      category: 'study',
      courseCode: 'MTH 314',
      title: 'Personal Revision Block · Past Questions (Sample)',
      date: tomorrowKey,
      startTime: '16:00',
      endTime: '18:00',
      venue: 'Faculty Library',
      notes: 'Personal study block added in your Pro planner',
      level: '300L',
      status: 'upcoming',
      countdownLabel: 'Sample · Tomorrow 4:00 PM',
      accentColor: 'emerald',
    },
    {
      id: 'sample_exam_3',
      source: 'sample',
      category: 'exam',
      courseCode: 'ITE 434',
      title: 'Electrical & Electronics Workshop Exam (Sample)',
      date: inThreeDaysKey,
      startTime: '10:00',
      endTime: '12:30',
      venue: 'Engineering Complex · Lab 1',
      optionBadge: 'Electrical/Electronics',
      level: '400L',
      status: 'upcoming',
      countdownLabel: 'Sample · In 3 days',
      accentColor: 'purple',
    },
  ];
}
