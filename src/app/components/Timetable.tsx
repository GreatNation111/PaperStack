import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/lib/toast';
import { useAuth } from '@/app/context/AuthContext';
import {
  deletePersonalTimetableEvent,
  PersonalExamOverride,
  PersonalTimetableEvent,
  removePersonalExamOverride,
  savePersonalExamOverride,
  savePersonalTimetableEvent,
  submitTimetableCorrectionReport,
  useDepartments,
  usePersonalTimetable,
  useTimetable,
  useUserProfile,
} from '@/hooks/useData';
import {
  addDaysToDateKey,
  buildUnifiedTimetableEvents,
  formatExamTimeRange,
  getLagosDateKey,
  getSampleProTimetableEvents,
  getWeekDaysStrip,
  UnifiedTimetableItem,
} from '@/utils/timetable';
import { resolveDepartmentSpec } from '@/data/curriculum';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { ExamReminderPrompt } from '@/app/components/ExamReminderPrompt';
import { lightHaptic } from '@/lib/haptics';
import { notificationPermission } from '@/lib/notificationPrompt';

type ViewMode = 'day' | 'all';
type ScheduleScope = 'my_schedule' | 'unclassified';

const COLOR_STYLES: Record<
  UnifiedTimetableItem['accentColor'],
  {
    cardBg: string;
    border: string;
    accentBar: string;
    badgeBg: string;
    badgeText: string;
    titleText: string;
  }
> = {
  blue: {
    cardBg: 'bg-[#EEF4FF] dark:bg-blue-950/35',
    border: 'border-blue-200/80 dark:border-blue-800/60',
    accentBar: 'bg-[#1E3A8A] dark:bg-blue-400',
    badgeBg: 'bg-blue-100/90 dark:bg-blue-900/60',
    badgeText: 'text-[#1E3A8A] dark:text-blue-200',
    titleText: 'text-slate-900 dark:text-white',
  },
  amber: {
    cardBg: 'bg-[#FFF8EB] dark:bg-amber-950/35',
    border: 'border-amber-200/80 dark:border-amber-800/60',
    accentBar: 'bg-amber-500 dark:bg-amber-400',
    badgeBg: 'bg-amber-100/90 dark:bg-amber-900/60',
    badgeText: 'text-amber-900 dark:text-amber-200',
    titleText: 'text-slate-900 dark:text-white',
  },
  emerald: {
    cardBg: 'bg-[#ECFDF5] dark:bg-emerald-950/35',
    border: 'border-emerald-200/80 dark:border-emerald-800/60',
    accentBar: 'bg-emerald-600 dark:bg-emerald-400',
    badgeBg: 'bg-emerald-100/90 dark:bg-emerald-900/60',
    badgeText: 'text-emerald-900 dark:text-emerald-200',
    titleText: 'text-slate-900 dark:text-white',
  },
  purple: {
    cardBg: 'bg-[#F5F3FF] dark:bg-purple-950/35',
    border: 'border-purple-200/80 dark:border-purple-800/60',
    accentBar: 'bg-purple-600 dark:bg-purple-400',
    badgeBg: 'bg-purple-100/90 dark:bg-purple-900/60',
    badgeText: 'text-purple-900 dark:text-purple-200',
    titleText: 'text-slate-900 dark:text-white',
  },
  rose: {
    cardBg: 'bg-[#FFF1F2] dark:bg-rose-950/35',
    border: 'border-rose-200/80 dark:border-rose-800/60',
    accentBar: 'bg-rose-600 dark:bg-rose-400',
    badgeBg: 'bg-rose-100/90 dark:bg-rose-900/60',
    badgeText: 'text-rose-900 dark:text-rose-200',
    titleText: 'text-slate-900 dark:text-white',
  },
};

function formatLeftColumnTime(startTime: string): { hourMinute: string; meridiem: string } {
  const match = String(startTime || '09:00')
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hourMinute: '09:00', meridiem: 'AM' };
  const hour24 = Number(match[1]);
  const minute = match[2];
  const meridiem = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return {
    hourMinute: `${String(hour12).padStart(2, '0')}:${minute}`,
    meridiem,
  };
}

function formatFullDateTitle(dateIso: string): { weekdayAndDay: string; monthAndYear: string } {
  const match = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { weekdayAndDay: 'Schedule', monthAndYear: '' };
  }
  const dateObj = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
  const dayNum = dateObj.getDate();
  const monthAndYear = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  return {
    weekdayAndDay: `${weekday}, ${dayNum}`,
    monthAndYear,
  };
}

export function Timetable() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const { departments } = useDepartments();

  const isPremium = Boolean(profile?.isPremium);
  const rawDept = profile?.departmentId || (profile as any)?.department;

  const resolvedDeptId = useMemo(() => {
    if (!rawDept) return undefined;
    const exactMatch = departments.find(
      (d) => d.id === rawDept || d.name.toLowerCase() === String(rawDept).toLowerCase()
    );
    if (exactMatch) return exactMatch.id;
    const spec = resolveDepartmentSpec(rawDept);
    if (spec) {
      const specMatch = departments.find(
        (d) => d.name.toLowerCase() === spec.name.toLowerCase()
      );
      if (specMatch) return specMatch.id;
    }
    return String(rawDept);
  }, [rawDept, departments]);

  const resolvedDepartmentName = useMemo(() => {
    if (!rawDept) return 'Your Department';
    const found = departments.find(
      (d) => d.id === rawDept || d.name.toLowerCase() === String(rawDept).toLowerCase()
    );
    if (found) return found.name;
    const spec = resolveDepartmentSpec(rawDept);
    return spec?.name || String(rawDept);
  }, [rawDept, departments]);

  // Only query protected timetable document when user is Pro
  const { timetable, loading: timetableLoading } = useTimetable(
    resolvedDeptId,
    isPremium
  );
  const {
    personalEvents,
    examOverrides,
    loading: personalLoading,
  } = usePersonalTimetable(user?.uid, isPremium);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const todayIso = useMemo(() => getLagosDateKey(now), [now]);
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLagosDateKey(new Date())
  );
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [scheduleScope, setScheduleScope] = useState<ScheduleScope>('my_schedule');
  const [searchQuery, setSearchQuery] = useState('');
  const [showHiddenOverrides, setShowHiddenOverrides] = useState(false);

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    return Notification.permission === 'granted';
  });
  const [reminderOpen, setReminderOpen] = useState(false);

  // Modals for personal events, official overrides, and admin correction reports
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingPersonalEvent, setEditingPersonalEvent] =
    useState<PersonalTimetableEvent | null>(null);
  const [personalForm, setPersonalForm] = useState<{
    courseCode: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    venue: string;
    notes: string;
    category: 'exam' | 'class' | 'lab' | 'study' | 'assignment' | 'personal';
    color: 'blue' | 'amber' | 'emerald' | 'purple' | 'rose';
  }>({
    courseCode: '',
    title: '',
    date: todayIso,
    startTime: '09:00',
    endTime: '11:00',
    venue: '',
    notes: '',
    category: 'study',
    color: 'emerald',
  });
  const [savingPersonal, setSavingPersonal] = useState(false);

  const [overrideModalTarget, setOverrideModalTarget] =
    useState<UnifiedTimetableItem | null>(null);
  const [overrideForm, setOverrideForm] = useState<{
    customTitle: string;
    customDate: string;
    customTime: string;
    customEndTime: string;
    customVenue: string;
    notes: string;
    hidden: boolean;
  }>({
    customTitle: '',
    customDate: '',
    customTime: '09:00',
    customEndTime: '',
    customVenue: '',
    notes: '',
    hidden: false,
  });
  const [savingOverride, setSavingOverride] = useState(false);

  const [reportModalTarget, setReportModalTarget] =
    useState<UnifiedTimetableItem | null>(null);
  const [reportForm, setReportForm] = useState<{
    proposedDate: string;
    proposedTime: string;
    proposedEndTime: string;
    proposedVenue: string;
    reason: string;
  }>({
    proposedDate: '',
    proposedTime: '',
    proposedEndTime: '',
    proposedVenue: '',
    reason: '',
  });
  const [submittingReport, setSubmittingReport] = useState(false);

  // All relevant & unclassified events for the student's profile
  const allRelevantAndUnclassifiedEvents = useMemo(() => {
    if (!isPremium) {
      return getSampleProTimetableEvents(now);
    }

    return buildUnifiedTimetableEvents({
      officialExams: timetable?.exams || [],
      personalEvents,
      examOverrides,
      profile,
      includeAllLevels: false,
      includeAllOptions: false,
      includeUnclassified: true,
      includeHidden: showHiddenOverrides,
      now,
    });
  }, [
    isPremium,
    now,
    profile,
    timetable?.exams,
    personalEvents,
    examOverrides,
    showHiddenOverrides,
  ]);

  const unclassifiedEvents = useMemo(
    () => allRelevantAndUnclassifiedEvents.filter((ev) => Boolean(ev.isUnclassified)),
    [allRelevantAndUnclassifiedEvents]
  );

  const personalizedEvents = useMemo(
    () => allRelevantAndUnclassifiedEvents.filter((ev) => !ev.isUnclassified),
    [allRelevantAndUnclassifiedEvents]
  );

  // Unified events (strictly personalized to student's level & option by default, or reviewable unclassified bucket)
  const unifiedEvents = useMemo(() => {
    if (!isPremium) {
      return allRelevantAndUnclassifiedEvents;
    }
    if (scheduleScope === 'unclassified') {
      return unclassifiedEvents;
    }
    return personalizedEvents;
  }, [
    isPremium,
    scheduleScope,
    allRelevantAndUnclassifiedEvents,
    unclassifiedEvents,
    personalizedEvents,
  ]);

  // Apply search query filter
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unifiedEvents;
    return unifiedEvents.filter(
      (ev) =>
        ev.courseCode.toLowerCase().includes(q) ||
        ev.title.toLowerCase().includes(q) ||
        (ev.venue || '').toLowerCase().includes(q) ||
        (ev.notes || '').toLowerCase().includes(q) ||
        (ev.level || '').toLowerCase().includes(q)
    );
  }, [unifiedEvents, searchQuery]);

  // Group events by date chronologically
  const groupedAllDates = useMemo(() => {
    const byDate = new Map<string, UnifiedTimetableItem[]>();
    for (const ev of filteredEvents) {
      const list = byDate.get(ev.date) || [];
      list.push(ev);
      byDate.set(ev.date, list);
    }
    return [...byDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, events]) => ({ date, events }));
  }, [filteredEvents]);

  // Auto-select nearest active or upcoming exam date on initial load
  const [hasInitializedDate, setHasInitializedDate] = useState(false);
  useEffect(() => {
    if (hasInitializedDate || filteredEvents.length === 0) return;
    const hasEventsToday = filteredEvents.some(
      (ev) => ev.date === todayIso && !ev.isHidden
    );
    if (hasEventsToday) {
      setSelectedDate(todayIso);
      setHasInitializedDate(true);
      return;
    }
    const nextUpcoming = filteredEvents.find(
      (ev) => !ev.isHidden && ev.date >= todayIso
    );
    if (nextUpcoming) {
      setSelectedDate(nextUpcoming.date);
    }
    setHasInitializedDate(true);
  }, [filteredEvents, todayIso, hasInitializedDate]);

  const weekStrip = useMemo(() => {
    const baseStrip = getWeekDaysStrip(selectedDate, todayIso);
    return baseStrip.map((day) => {
      const eventCount = filteredEvents.filter(
        (ev) => !ev.isHidden && ev.date === day.dateKey
      ).length;
      return { ...day, eventCount };
    });
  }, [selectedDate, todayIso, filteredEvents]);

  const selectedDayEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.date === selectedDate),
    [filteredEvents, selectedDate]
  );

  const hiddenCount = useMemo(
    () =>
      Object.values(examOverrides || {}).filter((ov) => Boolean(ov?.hidden)).length,
    [examOverrides]
  );

  const shiftSelectedWeek = (deltaDays: number) => {
    setSelectedDate((prev) => addDaysToDateKey(prev, deltaDays));
  };

  const askForExamReminder = () => {
    if (notificationPermission() === 'default') setReminderOpen(true);
  };

  const handleToggleNotifications = async () => {
    if (!isPremium) {
      navigate('/premium');
      return;
    }
    if (!user?.uid) return;
    lightHaptic();
    if (notificationPermission() === 'default') {
      setReminderOpen(true);
      return;
    }
    if (notificationPermission() === 'denied') {
      toast.info('Reminders stay off until you allow them in your phone settings.');
      return;
    }
    try {
      const token = await requestNotificationPermissionAndSaveToken(user.uid);
      if (token) {
        setNotificationsEnabled(true);
        toast.success('Exam reminders are on for 8:00 AM.');
      } else {
        toast.info('Reminders stay off until you allow them in your phone settings.');
      }
    } catch {
      toast.error('Could not turn on reminders right now.');
    }
  };

  const openAddPersonalEventModal = (defaultDate?: string) => {
    if (!isPremium) {
      navigate('/premium');
      return;
    }
    setEditingPersonalEvent(null);
    setPersonalForm({
      courseCode: '',
      title: '',
      date: defaultDate || selectedDate || todayIso,
      startTime: '09:00',
      endTime: '11:00',
      venue: '',
      notes: '',
      category: 'study',
      color: 'emerald',
    });
    setEventModalOpen(true);
  };

  const openEditPersonalEventModal = (event: UnifiedTimetableItem) => {
    if (!isPremium) {
      navigate('/premium');
      return;
    }
    const existing = event.personalEvent ||
      personalEvents.find((item) => item.id === event.id) || {
        id: event.id,
        courseCode: event.courseCode,
        title: event.title,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        venue: event.venue,
        notes: event.notes,
        category: event.category,
      };
    setEditingPersonalEvent(existing);
    setPersonalForm({
      courseCode: existing.courseCode || '',
      title: existing.title || '',
      date: existing.date || selectedDate || todayIso,
      startTime: existing.startTime || '09:00',
      endTime: existing.endTime || '',
      venue: existing.venue || '',
      notes: existing.notes || '',
      category: existing.category || 'study',
      color: (existing.color as any) || event.accentColor || 'emerald',
    });
    setEventModalOpen(true);
  };

  const handleSavePersonalEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!personalForm.title.trim() && !personalForm.courseCode.trim()) {
      toast.error('Please enter a title or course code for your event.');
      return;
    }
    if (!personalForm.date || !personalForm.startTime) {
      toast.error('Please pick both a date and a start time.');
      return;
    }

    setSavingPersonal(true);
    try {
      await savePersonalTimetableEvent(user.uid, {
        id: editingPersonalEvent?.id,
        courseCode:
          personalForm.courseCode.trim().toUpperCase() ||
          personalForm.category.toUpperCase(),
        title:
          personalForm.title.trim() ||
          personalForm.courseCode.trim().toUpperCase(),
        date: personalForm.date,
        startTime: personalForm.startTime,
        endTime: personalForm.endTime.trim(),
        venue: personalForm.venue.trim(),
        notes: personalForm.notes.trim(),
        category: personalForm.category,
        color: personalForm.color,
      });
      setSelectedDate(personalForm.date);
      setEventModalOpen(false);
      if (personalForm.category === 'exam') {
        lightHaptic();
        askForExamReminder();
      }
      toast.success(
        editingPersonalEvent
          ? 'Personal event updated in your planner.'
          : 'Personal event added to your planner.'
      );
    } catch {
      toast.error('Could not save your personal event. Please try again.');
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleDeletePersonalEvent = async (eventId: string) => {
    if (!user?.uid) return;
    try {
      await deletePersonalTimetableEvent(user.uid, eventId);
      toast.success('Personal event removed.');
    } catch {
      toast.error('Could not remove personal event.');
    }
  };

  const openOfficialOverrideModal = (event: UnifiedTimetableItem) => {
    if (!isPremium) {
      navigate('/premium');
      return;
    }
    const examKey = event.examKey || event.id;
    const currentOverride: PersonalExamOverride | undefined = examOverrides[examKey];
    setOverrideModalTarget(event);
    setOverrideForm({
      customTitle: currentOverride?.customTitle || event.title,
      customDate: currentOverride?.customDate || event.date,
      customTime: currentOverride?.customTime || event.startTime,
      customEndTime: currentOverride?.customEndTime ?? (event.endTime || ''),
      customVenue: currentOverride?.customVenue ?? (event.venue || ''),
      notes: currentOverride?.notes ?? (event.notes || ''),
      hidden: Boolean(currentOverride?.hidden),
    });
  };

  const handleSaveOfficialOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !overrideModalTarget) return;
    const examKey = overrideModalTarget.examKey || overrideModalTarget.id;

    setSavingOverride(true);
    try {
      await savePersonalExamOverride(user.uid, {
        examKey,
        courseCode: overrideModalTarget.courseCode || '',
        hidden: overrideForm.hidden,
        customTitle: overrideForm.customTitle.trim(),
        customDate: overrideForm.customDate,
        customTime: overrideForm.customTime,
        customEndTime: overrideForm.customEndTime.trim(),
        customVenue: overrideForm.customVenue.trim(),
        notes: overrideForm.notes.trim(),
        baseOfficialDate:
          overrideModalTarget.originalExam?.date || overrideModalTarget.date || '',
        baseOfficialTime:
          overrideModalTarget.originalExam?.time || overrideModalTarget.startTime || '',
        baseOfficialEndTime: overrideModalTarget.originalExam?.endTime || '',
        baseOfficialVenue: overrideModalTarget.originalExam?.venue || '',
        baseOfficialTitle:
          overrideModalTarget.originalExam?.title || overrideModalTarget.title || '',
      });
      if (overrideForm.customDate && !overrideForm.hidden) {
        setSelectedDate(overrideForm.customDate);
      }
      setOverrideModalTarget(null);
      if (!overrideForm.hidden && overrideForm.customDate) {
        lightHaptic();
        askForExamReminder();
      }
      toast.success(
        overrideForm.hidden
          ? 'Exam hidden from your personal view.'
          : 'Personal exam adjustment saved to your planner.'
      );
    } catch {
      toast.error('Could not save your exam customization.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleKeepCustomOnOfficialConflict = async (event: UnifiedTimetableItem) => {
    if (!user?.uid || !event.examKey) return;
    const currentOverride = examOverrides[event.examKey];
    if (!currentOverride) return;
    try {
      await savePersonalExamOverride(user.uid, {
        ...currentOverride,
        examKey: event.examKey,
        baseOfficialDate: event.originalExam?.date || event.date || '',
        baseOfficialTime: event.originalExam?.time || event.startTime || '',
        baseOfficialEndTime: event.originalExam?.endTime || '',
        baseOfficialVenue: event.originalExam?.venue || '',
        baseOfficialTitle: event.originalExam?.title || event.title || '',
      });
      toast.success('Kept your custom exam time and dismissed the conflict notice.');
    } catch {
      toast.error('Could not update customization.');
    }
  };

  const handleResetOfficialOverride = async (examKey: string) => {
    if (!user?.uid) return;
    try {
      await removePersonalExamOverride(user.uid, examKey);
      setOverrideModalTarget(null);
      toast.success('Restored official department schedule for this exam.');
    } catch {
      toast.error('Could not reset customization.');
    }
  };

  const openReportCorrectionModal = (event: UnifiedTimetableItem) => {
    if (!isPremium) {
      navigate('/premium');
      return;
    }
    setReportModalTarget(event);
    setReportForm({
      proposedDate: event.date,
      proposedTime: event.startTime,
      proposedEndTime: event.endTime || '',
      proposedVenue: event.venue || '',
      reason: '',
    });
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !reportModalTarget) return;
    if (!reportForm.reason.trim()) {
      toast.error('Please briefly describe what needs to be updated.');
      return;
    }

    setSubmittingReport(true);
    try {
      await submitTimetableCorrectionReport({
        userId: user.uid,
        userName: profile?.name || '',
        userEmail: user.email || profile?.email || '',
        departmentId: resolvedDeptId || '',
        level: reportModalTarget.level || profile?.level || '',
        examKey: reportModalTarget.examKey || reportModalTarget.id,
        courseCode: reportModalTarget.courseCode,
        originalTitle: reportModalTarget.title || '',
        originalDate: reportModalTarget.date || '',
        originalTime: reportModalTarget.startTime || '',
        proposedTitle: reportModalTarget.title || '',
        proposedDate: reportForm.proposedDate,
        proposedTime: reportForm.proposedTime,
        proposedEndTime: reportForm.proposedEndTime || '',
        proposedVenue: reportForm.proposedVenue || '',
        reason: reportForm.reason.trim(),
      });
      setReportModalTarget(null);
      toast.success('Schedule correction sent to admin for review.');
    } catch {
      toast.error('Could not submit schedule correction report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const { weekdayAndDay, monthAndYear } = useMemo(
    () => formatFullDateTitle(selectedDate),
    [selectedDate]
  );

  const renderTimelineEventCard = (
    event: UnifiedTimetableItem,
    showDateBadge = false
  ) => {
    const colorKey = (event.personalEvent?.color as UnifiedTimetableItem['accentColor']) || event.accentColor || 'blue';
    const style = COLOR_STYLES[colorKey] || COLOR_STYLES.blue;
    const { hourMinute, meridiem } = formatLeftColumnTime(event.startTime);
    const timeRangeLabel = formatExamTimeRange({
      time: event.startTime,
      endTime: event.endTime,
    });

    return (
      <div
        key={event.id}
        className={`flex items-stretch gap-3 sm:gap-4 ${
          event.isHidden ? 'opacity-60' : ''
        }`}
      >
        {/* Left Time Column */}
        <div className="w-14 sm:w-16 shrink-0 pt-2 text-right select-none">
          <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
            {hourMinute}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {meridiem}
          </p>
          {event.endTime && (
            <p className="mt-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              to {event.endTime}
            </p>
          )}
        </div>

        {/* Event Card */}
        <div
          className={`relative flex-1 rounded-2xl border ${style.border} ${style.cardBg} p-4 shadow-xs transition-all overflow-hidden`}
        >
          <div
            className={`absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full ${style.accentBar}`}
          />

          <div className="pl-2.5 flex flex-col gap-2">
            {/* Top Meta Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-extrabold tracking-tight ${style.badgeBg} ${style.badgeText}`}
                >
                  {event.courseCode}
                </span>

                {event.level && (
                  <span className="inline-flex items-center rounded-md bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
                    {event.level}
                  </span>
                )}

                {event.source === 'personal' ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Personal
                  </span>
                ) : event.source === 'sample' ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Sample Preview
                  </span>
                ) : event.isOverridden ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-800 dark:text-purple-300">
                    Customized
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-blue-300">
                    Official Exam
                  </span>
                )}

                {event.optionBadge && (
                  <span className="inline-flex items-center rounded-md bg-white/70 dark:bg-slate-900/60 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    {event.optionBadge}
                  </span>
                )}

                {showDateBadge && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/10 dark:bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                    <Calendar className="w-3 h-3" />
                    {event.date}
                  </span>
                )}
              </div>

              {/* Live Status Pill */}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  event.status === 'in_progress'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : event.status === 'upcoming' && event.date === todayIso
                    ? 'bg-amber-500 text-slate-950'
                    : event.status === 'completed_today' || event.status === 'past'
                    ? 'bg-slate-200/90 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    : 'bg-white/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700'
                }`}
              >
                <Clock className="w-3 h-3" />
                {event.countdownLabel}
              </span>
            </div>

            {/* Course Title */}
            <div>
              <h3
                className={`text-sm sm:text-base font-bold leading-snug ${style.titleText}`}
              >
                {event.title}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {timeRangeLabel}
                </span>
                {event.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {event.venue}
                  </span>
                )}
              </div>
            </div>

            {event.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-white/60 dark:bg-slate-900/50 rounded-xl px-3 py-2 border border-slate-200/60 dark:border-slate-800">
                {event.notes}
              </p>
            )}

            {event.hasOfficialConflict && event.officialChangeSummary && (
              <div className="rounded-xl bg-amber-500/15 dark:bg-amber-950/60 border border-amber-400/50 dark:border-amber-700/60 p-3 space-y-2">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200 leading-snug">
                  {event.officialChangeSummary}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {event.examKey && (
                    <button
                      type="button"
                      onClick={() => handleResetOfficialOverride(event.examKey!)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold transition-colors"
                    >
                      Accept Official Schedule
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleKeepCustomOnOfficialConflict(event)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 hover:bg-white text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 px-2.5 py-1 text-[11px] font-bold transition-colors"
                  >
                    Keep My Custom Time
                  </button>
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/5 dark:border-white/5">
              {event.source === 'personal' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditPersonalEventModal(event)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 hover:bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 transition-colors"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePersonalEvent(event.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openOfficialOverrideModal(event)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 hover:bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 transition-colors"
                  >
                    <Edit3 className="w-3 h-3" />
                    {event.isOverridden ? 'Edit customization' : 'Customize for me'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openReportCorrectionModal(event)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/60 dark:bg-slate-900/50 hover:bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/70 transition-colors"
                  >
                    <Flag className="w-3 h-3" />
                    Report correction
                  </button>
                </div>
              )}

              {event.isOverridden && event.examKey && (
                <button
                  type="button"
                  onClick={() => handleResetOfficialOverride(event.examKey!)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore official
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-28">
      {/* Top Planner Header — Prominent Green Visual Direction */}
      <header
        className="sticky top-0 z-20 bg-gradient-to-br from-[#14532D] via-[#166534] to-[#15803D] text-white shadow-md px-4 pb-4 rounded-b-3xl"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="max-w-4xl mx-auto">
          {/* Top Navigation Bar */}
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
                aria-label="Go back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-200">
                    Academic Planner
                  </span>
                  {!isPremium && !profileLoading && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 border border-amber-300/40">
                      <Sparkles className="w-2.5 h-2.5" />
                      Sample Pro Preview
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-emerald-100/90 truncate">
                  {resolvedDepartmentName}
                  {profile?.level ? ` · ${profile.level}` : ''}
                  {profile?.option ? ` · ${profile.option}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleNotifications}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                  notificationsEnabled
                    ? 'bg-emerald-400/20 border-emerald-300/40 text-white'
                    : 'bg-white/10 border-white/15 text-emerald-100 hover:bg-white/20'
                }`}
                title={
                  notificationsEnabled
                    ? '6:00 AM exam reminders active'
                    : 'Enable 6:00 AM exam reminders'
                }
              >
                {notificationsEnabled ? (
                  <Bell className="w-4 h-4" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => openAddPersonalEventModal(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#14532D] hover:bg-emerald-50 px-3.5 py-2 text-xs font-extrabold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Event</span>
              </button>
            </div>
          </div>

          {/* Prominent Date Title Row + View Switcher */}
          <div className="flex flex-wrap items-end justify-between gap-3 mt-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-none">
                {viewMode === 'day' ? weekdayAndDay : 'Full Exam Schedule'}
              </h1>
              <p className="mt-1 text-xs font-semibold text-emerald-100/90">
                {viewMode === 'day'
                  ? `${monthAndYear} · ${selectedDayEvents.length} ${
                      selectedDayEvents.length === 1 ? 'event' : 'events'
                    } scheduled`
                  : `${filteredEvents.length} total ${
                      filteredEvents.length === 1 ? 'event' : 'events'
                    } across ${groupedAllDates.length} ${
                      groupedAllDates.length === 1 ? 'day' : 'days'
                    }`}
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-black/20 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'day'
                    ? 'bg-white text-[#14532D] shadow-xs'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                Day Agenda
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'all'
                    ? 'bg-white text-[#14532D] shadow-xs'
                    : 'text-emerald-100 hover:text-white'
                }`}
              >
                All Dates ({filteredEvents.length})
              </button>
            </div>
          </div>

          {/* 7-Day Horizontal Week Strip */}
          {viewMode === 'day' && (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftSelectedWeek(-7)}
                    className="p-1.5 rounded-lg text-emerald-100 hover:bg-white/15 transition-colors"
                    aria-label="Previous week"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayIso)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/15 text-white hover:bg-white/25 transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftSelectedWeek(7)}
                    className="p-1.5 rounded-lg text-emerald-100 hover:bg-white/15 transition-colors"
                    aria-label="Next week"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Quick jump to scheduled exam dates */}
                {groupedAllDates.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {groupedAllDates.slice(0, 4).map((group) => (
                      <button
                        key={group.date}
                        type="button"
                        onClick={() => setSelectedDate(group.date)}
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          selectedDate === group.date
                            ? 'bg-white text-[#14532D] border-white'
                            : 'bg-white/10 border-white/15 text-emerald-100 hover:bg-white/20'
                        }`}
                      >
                        {group.date === todayIso ? 'Today' : group.date.slice(5)} (
                        {group.events.length})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {weekStrip.map((day) => (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(day.dateKey)}
                    className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl border transition-all ${
                      day.isSelected
                        ? 'bg-white text-[#14532D] border-white shadow-sm scale-[1.03]'
                        : day.isToday
                        ? 'bg-emerald-900/60 text-white border-emerald-300/60'
                        : 'bg-white/10 text-emerald-50 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        day.isSelected
                          ? 'text-emerald-800'
                          : 'text-emerald-200/80'
                      }`}
                    >
                      {day.dayShort}
                    </span>
                    <span className="mt-0.5 text-sm sm:text-base font-extrabold leading-tight">
                      {day.dayNumber}
                    </span>
                    <div className="mt-1 h-1.5 flex items-center gap-0.5">
                      {day.eventCount > 0 ? (
                        Array.from({ length: Math.min(day.eventCount, 3) }).map(
                          (_, idx) => (
                            <span
                              key={idx}
                              className={`w-1.5 h-1.5 rounded-full ${
                                day.isSelected
                                  ? 'bg-[#14532D]'
                                  : 'bg-amber-300'
                              }`}
                            />
                          )
                        )
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-transparent" />
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {/* Free User Sample Pro Preview Banner */}
        {!isPremium && !profileLoading && (
          <div className="rounded-2xl bg-gradient-to-r from-[#1E3A8A] via-blue-800 to-indigo-900 text-white p-4 sm:p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Sample Pro Timetable Preview
                </div>
                <h2 className="text-base sm:text-lg font-extrabold">
                  Unlock Your Live Department Exam Timetable & Personal Planner
                </h2>
                <p className="text-xs text-blue-100 leading-relaxed max-w-xl">
                  You are viewing sample events demonstrating how Pro students track
                  multiple same-day exams, live countdowns, custom study blocks, and
                  6:00 AM exam-day alerts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/premium')}
                className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-4 py-2.5 shadow-sm transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Upgrade to Pro
              </button>
            </div>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Personalized Schedule Scope Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setScheduleScope('my_schedule')}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                scheduleScope === 'my_schedule'
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              My Schedule
              {profile?.level ? ` (${profile.level}` : ''}
              {profile?.level && profile?.option ? ` · ${profile.option})` : profile?.level ? ')' : ''}
            </button>
            {isPremium && unclassifiedEvents.length > 0 && (
              <button
                type="button"
                onClick={() => setScheduleScope('unclassified')}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  scheduleScope === 'unclassified'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:border-amber-300'
                }`}
              >
                Unclassified / Review ({unclassifiedEvents.length})
              </button>
            )}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course code, title, venue..."
              className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Hidden Overrides Toggle */}
        {isPremium && hiddenCount > 0 && (
          <div className="flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
            <span>
              You hid {hiddenCount} official {hiddenCount === 1 ? 'exam' : 'exams'} from
              your personal view.
            </span>
            <button
              type="button"
              onClick={() => setShowHiddenOverrides((prev) => !prev)}
              className="inline-flex items-center gap-1 font-bold text-[#1E3A8A] dark:text-blue-400 hover:underline"
            >
              {showHiddenOverrides ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Hide again
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Show hidden
                </>
              )}
            </button>
          </div>
        )}

        {/* Agenda Content */}
        {isPremium &&
        (timetableLoading || personalLoading) &&
        unifiedEvents.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-2">
            <div className="w-8 h-8 rounded-full border-2 border-[#1E3A8A] border-t-transparent animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Syncing your exam schedule and personal events...
            </p>
          </div>
        ) : viewMode === 'day' ? (
          <div className="space-y-4">
            {selectedDayEvents.length > 0 ? (
              <div className="space-y-3">
                {selectedDayEvents.map((event) =>
                  renderTimelineEventCard(event, false)
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-blue-300 flex items-center justify-center mx-auto">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    No events scheduled on {weekdayAndDay}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {filteredEvents.length > 0
                      ? 'You have exams or study blocks on other dates. Tap "All Dates" or pick one of the highlighted dates above.'
                      : 'No official exams have been published for this filter yet. You can add your own personal exam or study session anytime.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openAddPersonalEventModal(selectedDate)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white px-4 py-2 text-xs font-bold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Event on This Day
                  </button>
                  {filteredEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewMode('all')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 px-4 py-2 text-xs font-bold transition-colors"
                    >
                      <Layers className="w-4 h-4" />
                      View All Scheduled Dates ({filteredEvents.length})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* All Dates Chronological View */
          <div className="space-y-6">
            {groupedAllDates.length > 0 ? (
              groupedAllDates.map((group) => {
                const { weekdayAndDay: groupTitle, monthAndYear: groupSub } =
                  formatFullDateTitle(group.date);
                const isGroupToday = group.date === todayIso;
                return (
                  <section key={group.date} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {groupTitle}{' '}
                          <span className="font-semibold text-slate-500">
                            · {groupSub}
                          </span>
                        </h2>
                        {isGroupToday && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            Today
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-500">
                        {group.events.length}{' '}
                        {group.events.length === 1 ? 'event' : 'events'}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {group.events.map((ev) => renderTimelineEventCard(ev, false))}
                    </div>
                  </section>
                );
              })
            ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-3">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  No events match your current filter
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Try switching to "All Dept Exams" or add your own personal exam or
                  study block.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modal 1: Add / Edit Personal Event */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
          onClick={() => setEventModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88dvh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {editingPersonalEvent ? 'Edit Personal Event' : 'Add Personal Event'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved directly to your personal planner across devices.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePersonalEvent} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 overscroll-contain touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Event Type
                    </label>
                    <select
                      value={personalForm.category}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          category: e.target.value as typeof prev.category,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="study">Study Block</option>
                      <option value="exam">Personal / Carryover Exam</option>
                      <option value="class">Lecture / Class</option>
                      <option value="lab">Practical / Lab</option>
                      <option value="assignment">Assignment / Deadline</option>
                      <option value="personal">Personal Task</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Card Color
                    </label>
                    <select
                      value={personalForm.color}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          color: e.target.value as typeof prev.color,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="emerald">Emerald Green</option>
                      <option value="blue">Royal Blue</option>
                      <option value="amber">Warm Amber</option>
                      <option value="purple">Deep Purple</option>
                      <option value="rose">Coral Rose</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Course Code / Tag
                    </label>
                    <input
                      type="text"
                      value={personalForm.courseCode}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          courseCode: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="e.g. ITE 434"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Title / Topic
                    </label>
                    <input
                      type="text"
                      value={personalForm.title}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      placeholder="e.g. Revise Past Questions (2021–2024)"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={personalForm.date}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({ ...prev, date: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={personalForm.startTime}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          startTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      End Time (Optional)
                    </label>
                    <input
                      type="time"
                      value={personalForm.endTime}
                      onChange={(e) =>
                        setPersonalForm((prev) => ({
                          ...prev,
                          endTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Venue / Location (Optional)
                  </label>
                  <input
                    type="text"
                    value={personalForm.venue}
                    onChange={(e) =>
                      setPersonalForm((prev) => ({ ...prev, venue: e.target.value }))
                    }
                    placeholder="e.g. ETF Lecture Theatre / Main Library"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={personalForm.notes}
                    onChange={(e) =>
                      setPersonalForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="Topics to cover, materials to bring..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div
                className="flex items-center justify-end gap-2 px-5 py-3 sm:px-6 sm:py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xs shrink-0"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
              >
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPersonal}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#1E3A8A] hover:bg-blue-800 text-white disabled:opacity-50 transition-colors shadow-xs"
                >
                  {savingPersonal
                    ? 'Saving...'
                    : editingPersonalEvent
                    ? 'Save Changes'
                    : 'Add to Planner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Personal Override for an Official Exam */}
      {overrideModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
          onClick={() => setOverrideModalTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88dvh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Customize Official Exam ({overrideModalTarget.courseCode})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Adjust the time, date, venue, or notes in your personal view without
                  affecting other students.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverrideModalTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveOfficialOverride} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 overscroll-contain touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Course Title
                  </label>
                  <input
                    type="text"
                    value={overrideForm.customTitle}
                    onChange={(e) =>
                      setOverrideForm((prev) => ({
                        ...prev,
                        customTitle: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={overrideForm.customDate}
                      onChange={(e) =>
                        setOverrideForm((prev) => ({
                          ...prev,
                          customDate: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={overrideForm.customTime}
                      onChange={(e) =>
                        setOverrideForm((prev) => ({
                          ...prev,
                          customTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={overrideForm.customEndTime}
                      onChange={(e) =>
                        setOverrideForm((prev) => ({
                          ...prev,
                          customEndTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Exam Venue / Hall
                  </label>
                  <input
                    type="text"
                    value={overrideForm.customVenue}
                    onChange={(e) =>
                      setOverrideForm((prev) => ({
                        ...prev,
                        customVenue: e.target.value,
                      }))
                    }
                    placeholder="Add your assigned hall or seat number"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Exam Notes
                  </label>
                  <textarea
                    rows={2}
                    value={overrideForm.notes}
                    onChange={(e) =>
                      setOverrideForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="Bring non-programmable calculator, ID card..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideForm.hidden}
                    onChange={(e) =>
                      setOverrideForm((prev) => ({ ...prev, hidden: e.target.checked }))
                    }
                    className="rounded text-[#1E3A8A]"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Hide this exam from my personal schedule (e.g., if I do not take this
                    elective)
                  </span>
                </label>
              </div>

              {/* Footer */}
              <div
                className="flex items-center justify-between gap-2 px-5 py-3 sm:px-6 sm:py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xs shrink-0"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
              >
                {overrideModalTarget.isOverridden && overrideModalTarget.examKey ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleResetOfficialOverride(overrideModalTarget.examKey!)
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to Official
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOverrideModalTarget(null)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingOverride}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#1E3A8A] hover:bg-blue-800 text-white disabled:opacity-50 transition-colors shadow-xs"
                  >
                    {savingOverride ? 'Saving...' : 'Save My Adjustment'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Report Schedule Correction to Admin */}
      {reportModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
          onClick={() => setReportModalTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[88dvh] sm:max-h-[85vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Report Schedule Update to Admin
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Help keep {resolvedDepartmentName}&apos;s official timetable accurate
                  for everyone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitReport} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 overscroll-contain touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-200 dark:border-slate-700 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {reportModalTarget.courseCode} — {reportModalTarget.title}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Currently listed: {reportModalTarget.date} at{' '}
                    {reportModalTarget.startTime}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Updated Date
                    </label>
                    <input
                      type="date"
                      value={reportForm.proposedDate}
                      onChange={(e) =>
                        setReportForm((prev) => ({
                          ...prev,
                          proposedDate: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Updated Start
                    </label>
                    <input
                      type="time"
                      value={reportForm.proposedTime}
                      onChange={(e) =>
                        setReportForm((prev) => ({
                          ...prev,
                          proposedTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Updated End
                    </label>
                    <input
                      type="time"
                      value={reportForm.proposedEndTime}
                      onChange={(e) =>
                        setReportForm((prev) => ({
                          ...prev,
                          proposedEndTime: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Updated Venue (Optional)
                  </label>
                  <input
                    type="text"
                    value={reportForm.proposedVenue}
                    onChange={(e) =>
                      setReportForm((prev) => ({
                        ...prev,
                        proposedVenue: e.target.value,
                      }))
                    }
                    placeholder="e.g. Moved to Hall B"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    What changed on the departmental noticeboard?
                  </label>
                  <textarea
                    rows={2}
                    value={reportForm.reason}
                    onChange={(e) =>
                      setReportForm((prev) => ({ ...prev, reason: e.target.value }))
                    }
                    placeholder="e.g. Exam was shifted from 9:00 AM to 12:00 PM on the revised timetable."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              {/* Footer */}
              <div
                className="flex items-center justify-end gap-2 px-5 py-3 sm:px-6 sm:py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xs shrink-0"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
              >
                <button
                  type="button"
                  onClick={() => setReportModalTarget(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#1E3A8A] hover:bg-blue-800 text-white disabled:opacity-50 transition-colors shadow-xs"
                >
                  {submittingReport ? 'Sending...' : 'Send to Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ExamReminderPrompt
        open={reminderOpen}
        userId={user?.uid || null}
        onClose={() => setReminderOpen(false)}
        onGranted={() => setNotificationsEnabled(true)}
      />
    </div>
  );
}
