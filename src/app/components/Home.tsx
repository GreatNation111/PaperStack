import { useState, useEffect, useMemo, useDeferredValue, useRef, useCallback } from 'react';
import {
  Bell,
  Search,
  Calendar,
  ChevronRight,
  Atom,
  Cpu,
  Wrench,
  Briefcase,
  FlaskConical,
  Database,
  UserCircle,
  Building2,
  BookOpen,
  Calculator,
  Beaker,
  Globe,
  Activity,
  Music,
  Palette,
  GraduationCap,
  BrainCircuit,
  CircuitBoard,
  Microscope,
  Stethoscope,
  Landmark,
  Scale,
  LineChart,
  Factory,
  RadioTower,
  Leaf,
  PenTool,
  Clock,
  MapPin,
  Crown,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  useDepartments,
  useRecentCourses,
  useAllCourses,
  useNotifications,
  useUserProfile,
  useTimetable,
  usePersonalTimetable,
  useCourseThumbnails,
  Course,
} from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { getDepartmentArtwork } from '@/utils/departmentArtwork';
import { courseMatchesSearch } from '@/utils/search';
import {
  buildUnifiedTimetableEvents,
  formatExamTimeRange,
  getHomeUpcomingExamSummary,
  getSampleProTimetableEvents,
} from '@/utils/timetable';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { CommunityInviteBanner } from './CommunityInviteBanner';
import { isCommunityBannerEligible, trackCommunityInviteDisplayed } from '@/utils/communityInvite';

interface HomeProps {
  userName: string;
  onNotifications: () => void;
  onExplore: (department?: string) => void;
}

export function Home({ userName, onNotifications, onExplore }: HomeProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const isPremium = Boolean(profile?.isPremium);
  const { departments, loading: loadingDepts } = useDepartments();
  const { courses: recentCourses, loading: loadingCourses } = useRecentCourses(user?.uid);
  const { courses: allCourses, loading: loadingAllCourses } = useAllCourses();
  const { unreadCount } = useNotifications(user?.uid);
  const { timetable, loading: timetableLoading } = useTimetable(profile?.departmentId, isPremium);
  const { personalEvents, examOverrides } = usePersonalTimetable(user?.uid, isPremium);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Intentional admin navigation shortcut: single-click opens profile; double-click opens admin login
  const avatarClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleAvatarClick = useCallback(() => {
    if (avatarClickTimerRef.current) {
      clearTimeout(avatarClickTimerRef.current);
      avatarClickTimerRef.current = null;
      navigate('/admin');
    } else {
      avatarClickTimerRef.current = setTimeout(() => {
        avatarClickTimerRef.current = null;
        navigate('/profile');
      }, 250);
    }
  }, [navigate]);

  const handleAvatarDoubleClick = useCallback(() => {
    if (avatarClickTimerRef.current) {
      clearTimeout(avatarClickTimerRef.current);
      avatarClickTimerRef.current = null;
    }
    navigate('/admin');
  }, [navigate]);

  useEffect(() => {
    return () => {
      if (avatarClickTimerRef.current) {
        clearTimeout(avatarClickTimerRef.current);
      }
    };
  }, []);
  const [showNotificationBanner, setShowNotificationBanner] = useState(false);
  const [examPaperCounts, setExamPaperCounts] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => new Date());
  const [communityBannerDismissedLocally, setCommunityBannerDismissedLocally] = useState(false);
  const [isContentLoaded, setIsContentLoaded] = useState(false);

  // Allow main home page content to finish its initial render before showing promotional banner
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsContentLoaded(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, []);

  const showCommunityBanner = useMemo(() => {
    if (communityBannerDismissedLocally || !isContentLoaded) return false;
    return isCommunityBannerEligible(user?.uid, profile, profileLoading);
  }, [communityBannerDismissedLocally, isContentLoaded, user?.uid, profile, profileLoading]);

  // Track invitation banner impression once exposed to the user
  useEffect(() => {
    if (showCommunityBanner && user?.uid) {
      void trackCommunityInviteDisplayed(user.uid);
    }
  }, [showCommunityBanner, user?.uid]);

  // Keep live countdown & same-day exam progression fresh every 30 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const hasSearchQuery = deferredSearchQuery.trim().length > 0;
  const searchResults = useMemo(() => {
    if (!hasSearchQuery) return [];
    return allCourses.filter(course => courseMatchesSearch(course, deferredSearchQuery));
  }, [allCourses, hasSearchQuery, deferredSearchQuery]);

  const filteredCourses = hasSearchQuery ? searchResults : recentCourses;

  // Fetch real thumbnails for courses currently in view (search results or recent courses)
  const activeCourseIds = useMemo(
    () => (hasSearchQuery ? searchResults.map(c => c.id) : recentCourses.map(c => c.id)),
    [hasSearchQuery, searchResults, recentCourses]
  );
  const { thumbnails } = useCourseThumbnails(activeCourseIds);
  const formatPaperCount = (count?: number) => {
    const safeCount = count || 0;
    return `${safeCount} PDF ${safeCount === 1 ? 'page' : 'pages'}`;
  };
  const formatViewPaperLabel = (count?: number) => `View ${count === 1 ? 'Paper' : 'Papers'}`;

  // Check notification permission status and profile preference.
  useEffect(() => {
    const pushEnabled = profile?.notificationSettings?.pushEnabled !== false;
    const dismissed = localStorage.getItem('hideNotificationBanner');

    if (!pushEnabled || dismissed || !('Notification' in window) || Notification.permission !== 'default') {
      setShowNotificationBanner(false);
      return;
    }

    setShowNotificationBanner(true);
  }, [profile?.notificationSettings?.pushEnabled]);

  const handleEnableNotifications = async () => {
    if (!user) return;
    const success = await requestNotificationPermissionAndSaveToken(user.uid);
    if (success) {
      localStorage.removeItem('hideNotificationBanner');
      setShowNotificationBanner(false);
    }
  };

  const handleDismissBanner = () => {
    setShowNotificationBanner(false);
    localStorage.setItem('hideNotificationBanner', 'true');
  };

  // Fetch course paper counts for exam widget enrichment.
  useEffect(() => {
    if (!profile?.departmentId) return;
    const fetchCounts = async () => {
      try {
        const q = query(
          collection(db, 'courses'),
          where('departmentId', '==', profile.departmentId)
        );
        const snap = await getDocs(q);
        const counts: Record<string, number> = {};
        snap.forEach(d => {
          const data = d.data();
          if (data.code) {
            counts[data.code.trim().toUpperCase()] = data.papers || 0;
          }
        });
        setExamPaperCounts(counts);
      } catch {
        // non-critical enrichment
      }
    };
    void fetchCounts();
  }, [profile?.departmentId]);

  const ICON_MAP: Record<string, any> = {
    Building2,
    BookOpen,
    Cpu,
    Beaker,
    Calculator,
    Globe,
    Activity,
    Briefcase,
    Music,
    Palette,
    Atom,
    Wrench,
    FlaskConical,
    GraduationCap,
    BrainCircuit,
    CircuitBoard,
    Microscope,
    Stethoscope,
    Landmark,
    Scale,
    LineChart,
    Factory,
    RadioTower,
    Leaf,
    PenTool,
  };

  const DEPT_GRADIENTS = [
    { bg: 'from-violet-600 to-indigo-700', glow: 'bg-violet-400/20' },
    { bg: 'from-emerald-500 to-teal-700', glow: 'bg-emerald-400/20' },
    { bg: 'from-amber-500 to-orange-700', glow: 'bg-amber-400/20' },
    { bg: 'from-rose-500 to-pink-700', glow: 'bg-rose-400/20' },
    { bg: 'from-cyan-500 to-blue-700', glow: 'bg-cyan-400/20' },
    { bg: 'from-fuchsia-500 to-purple-700', glow: 'bg-fuchsia-400/20' },
  ];

  const getDeptConfig = (dept: { name: string; icon?: string }, index: number) => {
    const Icon = (dept.icon && ICON_MAP[dept.icon]) || Building2;
    const gradient = DEPT_GRADIENTS[index % DEPT_GRADIENTS.length];
    return { Icon, gradient };
  };

  const getCourseDeptLabel = (course: Course) => {
    if (course.departmentId) {
      const dept = departments.find(d => d.id === course.departmentId);
      if (dept) return dept.name;
    }
    if (course.departmentIds && course.departmentIds.length > 0) {
      const firstDept = departments.find(d => course.departmentIds!.includes(d.id));
      if (firstDept) return firstDept.name;
    }
    return null;
  };

  const userDepartment = departments.find(dept => dept.id === profile?.departmentId);

  // Build unified schedule strictly personalized to the authenticated student's profile (department, level, and option)
  const unifiedEvents = useMemo(
    () =>
      isPremium
        ? buildUnifiedTimetableEvents({
            officialExams: timetable?.exams,
            personalEvents,
            examOverrides,
            profile,
            includeAllLevels: false,
            includeAllOptions: false,
            includeUnclassified: false,
            includeHidden: false,
            now,
          })
        : [],
    [isPremium, timetable?.exams, personalEvents, examOverrides, profile, now]
  );

  const examSummary = useMemo(
    () => getHomeUpcomingExamSummary(unifiedEvents, now),
    [unifiedEvents, now]
  );

  const samplePreviewEvents = useMemo(() => getSampleProTimetableEvents(now), [now]);
  const currentUserName = profile?.name || user?.displayName || userName || 'Student';

  const formatReadableDate = (dateStr: string) => {
    try {
      const parsed = new Date(`${dateStr}T12:00:00`);
      if (Number.isNaN(parsed.getTime())) return dateStr;
      return parsed.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="pb-24 min-h-screen">
      {/* Header */}
      <div className="px-6 py-8">
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Hello, {currentUserName}!</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onNotifications}
              className="w-11 h-11 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-all relative"
            >
              <Bell className="w-5 h-5 text-foreground" strokeWidth={2} />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-muted" />
              )}
            </button>
            <button
              type="button"
              onClick={handleAvatarClick}
              onDoubleClick={handleAvatarDoubleClick}
              className="rounded-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 transition-transform active:scale-95 select-none"
              title="Profile"
              aria-label="Profile"
            >
              {profile?.avatar ? (
                <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-primary flex items-center justify-center">
                  <img
                    src={`https://api.dicebear.com/9.x/avataaars/svg?seed=${profile.avatar}&backgroundColor=b6e3f4,c0aede,d1d4f9`}
                    alt="User avatar"
                    className="w-full h-full object-cover select-none"
                  />
                </div>
              ) : (
                <div className="w-11 h-11 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold uppercase select-none">
                  {userName ? userName[0] : 'S'}
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Push Notification Banner */}
        {showNotificationBanner && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 bg-card border border-border rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between relative overflow-hidden shadow-sm"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-3xl -mr-16 -mt-16 rounded-full" />
            <div className="flex gap-3 items-start relative z-10">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Bell className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="text-foreground font-semibold">Enable Push Notifications</h3>
                <p className="text-secondary text-sm">Get real-time alerts for new past questions and department updates.</p>
              </div>
            </div>
            <div className="flex gap-2 w-full sm:w-auto relative z-10">
              <button
                onClick={handleDismissBanner}
                className="flex-1 sm:flex-none px-4 py-2 text-sm font-medium text-secondary hover:text-foreground transition-colors"
              >
                Not Now
              </button>
              <button
                onClick={handleEnableNotifications}
                className="flex-1 sm:flex-none px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:opacity-90 transition-opacity"
              >
                Enable
              </button>
            </div>
          </motion.div>
        )}

        {/* Search Bar */}
        <div className="mb-8">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={2} />
            <input
              type="text"
              placeholder="Search any course across UNN (e.g. MTH 111, COS 101, GST 102)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all text-base sm:text-sm"
            />
          </div>
          <div className="flex items-center gap-1.5 px-2 mt-2 text-xs text-secondary/80">
            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Search any course across PaperStack — even if it&apos;s not yet listed under your department.</span>
          </div>
        </div>

        {/* Department Shortcuts - Horizontal Row */}
        <div className="flex gap-3 mb-8 overflow-x-auto scrollbar-hide -mx-6 px-6">
          {loadingDepts ? (
            [1, 2, 3].map((i) => (
              <div key={i} className="flex-1 min-w-[30%] h-28 bg-muted/50 animate-pulse rounded-2xl" />
            ))
          ) : (
            departments.map((dept, index) => {
              const { Icon, gradient } = getDeptConfig(dept, index);
              const artwork = getDepartmentArtwork(dept);
              return (
                <motion.button
                  key={dept.id}
                  onClick={() => onExplore(dept.id)}
                  className={`flex-1 min-w-[30%] h-28 bg-gradient-to-br ${gradient.bg} rounded-2xl p-5 flex flex-col items-start justify-between hover:shadow-lg hover:shadow-black/20 transition-all relative overflow-hidden`}
                  style={{ backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.22), rgba(15, 23, 42, 0.66)), url(${artwork.backgroundUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.06 }}
                >
                  <div className={`absolute -top-4 -right-4 w-20 h-20 rounded-full ${gradient.glow} blur-2xl`} />
                  <div className="w-9 h-9 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
                    {artwork.iconUrl ? (
                      <img src={artwork.iconUrl} alt="" className="w-6 h-6 object-contain" />
                    ) : (
                      <Icon className="w-5 h-5 text-white" strokeWidth={1.5} />
                    )}
                  </div>
                  <span className="font-semibold text-xs leading-tight text-left text-white/95 drop-shadow-sm">{dept.name}</span>
                </motion.button>
              );
            })
          )}
        </div>

        {/* Upcoming Exams Highlight - Subscription-Aware & Multi-Exam Ready */}
        {!searchQuery && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-8"
          >
            {profileLoading ? (
              <div className="h-60 rounded-3xl bg-muted/50 animate-pulse" />
            ) : isPremium ? (
              /* ==================== PRO USER LIVE TIMETABLE WIDGET ==================== */
              <div className="bg-primary rounded-3xl p-6 min-h-[240px] flex flex-col relative overflow-hidden shadow-lg shadow-primary/15">
                <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 blur-3xl -mr-16 -mt-16 rounded-full" />

                <div className="flex items-start justify-between gap-3 mb-4 relative z-10">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="text-xl font-black text-primary-foreground">
                        {examSummary.todayExams.length > 0 ? "Today's Exam Schedule" : 'Upcoming Exams'}
                      </h3>
                      {examSummary.todayExams.length > 1 && (
                        <span className="rounded-full bg-amber-400/25 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-100">
                          {examSummary.todayExams.length} exams today
                        </span>
                      )}
                    </div>
                    <p className="text-primary-foreground/75 text-xs font-semibold">
                      {userDepartment?.name || 'Your department'}
                      {examSummary.featuredExam ? ` · ${formatReadableDate(examSummary.featuredExam.date)}` : ''}
                    </p>
                  </div>
                  <Calendar className="w-6 h-6 text-primary-foreground opacity-85 shrink-0" strokeWidth={1.8} />
                </div>

                {!profile?.departmentId ? (
                  <p className="text-primary-foreground/85 text-sm font-medium mb-6 relative z-10">
                    Set your department in Profile to see your personal exam schedule and reminders.
                  </p>
                ) : timetableLoading ? (
                  <div className="space-y-2.5 mb-5 relative z-10">
                    <div className="h-14 rounded-2xl bg-white/10 animate-pulse" />
                    <div className="h-12 rounded-2xl bg-white/10 animate-pulse" />
                  </div>
                ) : !examSummary.featuredExam ? (
                  <div className="mb-6 relative z-10 rounded-2xl bg-white/10 p-4 border border-white/15">
                    <p className="text-primary-foreground font-bold text-sm">
                      No upcoming exams scheduled right now
                    </p>
                    <p className="text-primary-foreground/75 text-xs mt-1">
                      Open your Personal Planner to add classes, study blocks, or check full department dates.
                    </p>
                  </div>
                ) : (
                  <div className="relative z-10 mb-5 space-y-2.5">
                    {/* Primary Featured Exam Card */}
                    <div className="rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-primary-foreground font-black text-base tracking-tight">
                              {examSummary.featuredExam.courseCode}
                            </span>
                            {examSummary.featuredExam.level && (
                              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                                {examSummary.featuredExam.level}
                              </span>
                            )}
                            {examSummary.featuredExam.optionBadge && (
                              <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-100">
                                {examSummary.featuredExam.optionBadge}
                              </span>
                            )}
                            {examSummary.featuredExam.isOverridden && (
                              <span className="rounded bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-100">
                                Customized
                              </span>
                            )}
                          </div>
                          <p className="text-primary-foreground/90 text-xs font-semibold mt-0.5 line-clamp-1">
                            {examSummary.featuredExam.title}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white text-primary px-2.5 py-1 text-[10px] font-black uppercase tracking-wider shadow-xs">
                          {examSummary.featuredExam.countdownLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-bold text-primary-foreground/85">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatExamTimeRange({
                            time: examSummary.featuredExam.startTime,
                            endTime: examSummary.featuredExam.endTime,
                          })}
                        </span>
                        {examSummary.featuredExam.venue && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {examSummary.featuredExam.venue}
                          </span>
                        )}
                        {examPaperCounts[examSummary.featuredExam.courseCode?.trim().toUpperCase()] > 0 && (
                          <span className="text-primary-foreground/75 text-[10px] uppercase tracking-wider">
                            📚 {examPaperCounts[examSummary.featuredExam.courseCode.trim().toUpperCase()]} past papers
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Additional Same-Day Exams OR Next Upcoming Exams */}
                    {(examSummary.additionalTodayExams.length > 0 ||
                      examSummary.upcomingExams.filter(e => e.id !== examSummary.featuredExam?.id).length > 0) && (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {(examSummary.additionalTodayExams.length > 0
                          ? examSummary.additionalTodayExams
                          : examSummary.upcomingExams.filter(e => e.id !== examSummary.featuredExam?.id).slice(0, 3)
                        ).map(exam => (
                          <div
                            key={exam.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-black/15 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-black text-primary-foreground">{exam.courseCode}</span>
                                {exam.level && (
                                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground/90">
                                    {exam.level}
                                  </span>
                                )}
                                <span className="text-primary-foreground/75 truncate">{exam.title}</span>
                              </div>
                            </div>
                            <div className="shrink-0 text-right text-[11px] font-bold text-primary-foreground/90">
                              <div>
                                {formatExamTimeRange({ time: exam.startTime, endTime: exam.endTime })}
                              </div>
                              <div className="text-[10px] text-primary-foreground/70">
                                {exam.date === examSummary.featuredExam?.date
                                  ? exam.status === 'completed_today'
                                    ? 'Earlier today'
                                    : 'Same day'
                                  : formatReadableDate(exam.date)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={() => navigate(profile?.departmentId ? '/timetable' : '/profile')}
                  className="w-full h-12 mt-auto bg-primary-foreground text-primary rounded-xl font-black text-xs uppercase tracking-widest hover:bg-opacity-90 transition-all relative z-10 shadow-lg"
                >
                  {profile?.departmentId ? 'Open Personal Timetable & Planner' : 'Set Department'}
                </button>
              </div>
            ) : (
              /* ==================== FREE USER INTENTIONAL PRO TIMETABLE PREVIEW ==================== */
              <div className="rounded-3xl border border-primary/25 bg-gradient-to-br from-[#0A2540] via-[#0F3156] to-[#124559] p-6 text-white shadow-lg relative overflow-hidden">
                <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

                <div className="flex items-start justify-between gap-3 mb-4 relative z-10">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-200 mb-2">
                      <Sparkles className="w-3 h-3" /> Sample Pro Timetable Preview
                    </div>
                    <h3 className="text-xl font-black text-white">
                      Never miss an exam or clash again
                    </h3>
                    <p className="text-white/75 text-xs font-medium mt-0.5">
                      See how PaperStack Pro organizes your department exam timetable, same-day papers, and 6:00 AM reminders:
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5 text-amber-300" />
                  </div>
                </div>

                {/* Intentional Non-Blurred Sample Schedule Cards */}
                <div className="space-y-2.5 mb-5 relative z-10">
                  {samplePreviewEvents.slice(0, 2).map((sample, idx) => (
                    <div
                      key={sample.id}
                      className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-1.5 self-stretch rounded-full shrink-0 ${
                            idx === 0 ? 'bg-sky-400' : 'bg-amber-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-black text-white">{sample.courseCode}</span>
                            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white/90">
                              Sample
                            </span>
                            {idx === 0 && (
                              <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                                2 exams today
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-white/90 truncate mt-0.5">{sample.title}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[10px] text-white/70 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatExamTimeRange({ time: sample.startTime, endTime: sample.endTime })}
                            </span>
                            {sample.venue && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {sample.venue}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-black text-white">
                        {idx === 0 ? '9:00 AM' : '2:00 PM'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 relative z-10">
                  <button
                    type="button"
                    onClick={() => navigate('/timetable')}
                    className="h-11 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-black uppercase tracking-wider text-white hover:bg-white/15 transition-colors"
                  >
                    Preview Interactive Planner
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/premium')}
                    className="h-11 rounded-xl bg-white px-4 text-xs font-black uppercase tracking-wider text-[#0A2540] shadow-md hover:bg-white/90 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-500" /> Unlock Pro Timetable
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* Recently Viewed or Search Results */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-bold text-foreground">
              {hasSearchQuery ? `Search Results (${filteredCourses.length})` : 'Recently Viewed Courses'}
            </h2>
            {hasSearchQuery && (
              <span className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                Searching All Departments
              </span>
            )}
          </div>

          {(hasSearchQuery ? loadingAllCourses : loadingCourses) ? (
            <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-6 px-6">
              {[1, 2].map((i) => (
                <div key={i} className="flex-shrink-0 w-64 h-48 bg-muted/50 animate-pulse rounded-2xl" />
              ))}
            </div>
          ) : recentCourses.length === 0 && !hasSearchQuery ? (
            <div className="flex flex-col items-center justify-center py-12 text-center select-none bg-muted/20 rounded-2xl border border-dashed border-border mx-auto max-w-sm">
              <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-4">
                <Database className="w-8 h-8 text-muted-foreground/50" />
              </div>
              <p className="text-secondary text-sm font-medium mb-4">You haven&apos;t viewed any courses yet.</p>
              <p className="text-xs text-secondary/60">Search above or explore departments to find courses.</p>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center select-none bg-card rounded-2xl border border-border">
              <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-4">
                <Search className="w-8 h-8 text-muted-foreground/50" />
              </div>
              <p className="text-secondary text-sm font-medium">No courses found matching &quot;{searchQuery}&quot;.</p>
              <p className="text-secondary/60 text-xs mt-1">Try searching by course code (e.g. &quot;MTH 111&quot;) or keywords.</p>
            </div>
          ) : (
            <div className="relative -mx-6 px-6">
              <div className="flex gap-4 overflow-x-auto scrollbar-hide snap-x snap-mandatory pb-4">
                {filteredCourses.map((course, index) => (
                  <motion.button
                    key={course.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => {
                      navigate(`/course/${course.id}/papers`, { state: { courseCode: course.code, courseTitle: course.title } });
                    }}
                    className="flex-shrink-0 snap-center bg-card border border-border rounded-2xl p-5 hover:border-primary transition-all w-72 text-left"
                  >
                    <div className="w-full h-36 bg-muted rounded-xl mb-4 flex items-center justify-center relative overflow-hidden group">
                      <div className="absolute inset-0 bg-primary/5 group-hover:bg-primary/10 transition-colors" />

                      {thumbnails[course.id] ? (
                        <img src={thumbnails[course.id]} alt="" className="w-full h-full object-cover relative z-[1]" />
                      ) : (
                        <div className="w-20 h-28 bg-white rounded-md shadow-sm border border-border/50 p-3 space-y-2 relative transform group-hover:scale-105 transition-transform">
                          <div className="w-3/4 h-2 bg-muted rounded-full animate-pulse" />
                          <div className="w-full h-1 bg-muted/60 rounded-full" />
                          <div className="space-y-1 pt-2">
                            {[1, 2, 3, 4].map(i => (
                              <div key={i} className="w-full h-1 bg-muted/30 rounded-full" />
                            ))}
                          </div>
                          <div className="absolute bottom-3 right-3 w-4 h-4 rounded-full bg-primary/10" />
                        </div>
                      )}

                      <div className="absolute top-2 right-2 px-2 py-1 bg-background/80 backdrop-blur rounded text-[10px] font-bold text-foreground z-[2]">
                        {course.semester === 'First' ? '1st' : '2nd'} Sem
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-foreground">{course.code}</span>
                        {hasSearchQuery && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-bold truncate max-w-[130px]">
                            {getCourseDeptLabel(course) || 'General'}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-foreground mb-2 line-clamp-1">{course.title}</div>

                      <div className="flex flex-col gap-1.5 mb-3">
                        {course.lecturer?.trim() && (
                          <div className="text-xs text-secondary flex items-center gap-1.5">
                            <UserCircle className="w-3.5 h-3.5" strokeWidth={2} />
                            <span className="truncate">{course.lecturer.trim()}</span>
                          </div>
                        )}
                        <div className="text-xs text-secondary flex items-center gap-2">
                          <span>{course.level}</span>
                          <span className="w-1 h-1 bg-secondary/30 rounded-full" />
                          <span>{formatPaperCount(course.papers)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-primary font-semibold">{formatViewPaperLabel(course.paperCount ?? course.papers)}</span>
                        <ChevronRight className="w-4 h-4 text-primary" strokeWidth={2} />
                      </div>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating WhatsApp Student Community Invitation Overlay Card */}
      {showCommunityBanner && (
        <CommunityInviteBanner
          userId={user?.uid}
          onDismissed={() => setCommunityBannerDismissedLocally(true)}
          onJoined={() => setCommunityBannerDismissedLocally(true)}
        />
      )}
    </div>
  );
}
