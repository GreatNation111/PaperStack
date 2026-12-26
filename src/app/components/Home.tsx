import { ToolArt, type ToolName } from './ToolArt';
import { StackyArt } from './StackyArt';
import { PaperThumbnail } from './PaperThumbnail';
import {
  SkeletonReveal,
  CourseRowSkeletonList,
  ExamPlannerSkeleton,
  DepartmentRailSkeleton,
} from './LoadingSkeleton';
import './folio.css';
import { PlannerWaves } from './PlannerWaves';
import { currentName, currentPolicy } from '@/lib/currentSchool';
import { campusPath } from '@/lib/currentSchool';
import { StudentHeader } from './StudentHeader';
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
  Crown,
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
import { getDepartmentArtwork } from '@/utils/departmentArtwork';
import { courseMatchesSearch } from '@/utils/search';
import { buildUnifiedTimetableEvents, formatExamTimeRange, getHomeUpcomingExamSummary } from '@/utils/timetable';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { CommunityInviteBanner } from './CommunityInviteBanner';
import { UserAvatar } from './UserAvatar';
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
    return allCourses.filter((course) => courseMatchesSearch(course, deferredSearchQuery));
  }, [allCourses, hasSearchQuery, deferredSearchQuery]);

  const filteredCourses = hasSearchQuery ? searchResults : recentCourses;

  // Fetch real thumbnails for courses currently in view (search results or recent courses)
  const activeCourseIds = useMemo(
    () => (hasSearchQuery ? searchResults.map((c) => c.id) : recentCourses.map((c) => c.id)),
    [hasSearchQuery, searchResults, recentCourses],
  );
  const { thumbnails } = useCourseThumbnails(activeCourseIds);
  const formatShortPaperCount = (count?: number) => {
    const safeCount = count || 0;
    if (safeCount <= 0) return 'Open';
    return `${safeCount} ${safeCount === 1 ? 'paper' : 'papers'}`;
  };
  const formatCategoryLabel = (category?: string) => {
    if (!category || category === 'exam') return null;
    return category.charAt(0).toUpperCase() + category.slice(1);
  };

  // Fetch course paper counts for exam widget enrichment.
  useEffect(() => {
    if (!profile?.departmentId) return;
    const fetchCounts = async () => {
      try {
        const q = query(collection(db, campusPath('courses')), where('departmentId', '==', profile.departmentId));
        const snap = await getDocs(q);
        const counts: Record<string, number> = {};
        snap.forEach((d) => {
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
      const dept = departments.find((d) => d.id === course.departmentId);
      if (dept) return dept.name;
    }
    if (course.departmentIds && course.departmentIds.length > 0) {
      const firstDept = departments.find((d) => course.departmentIds!.includes(d.id));
      if (firstDept) return firstDept.name;
    }
    return null;
  };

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
    [isPremium, timetable?.exams, personalEvents, examOverrides, profile, now],
  );

  const examSummary = useMemo(() => getHomeUpcomingExamSummary(unifiedEvents, now), [unifiedEvents, now]);

  const exam = examSummary.featuredExam;
  const more = (
    examSummary.additionalTodayExams.length
      ? examSummary.additionalTodayExams
      : examSummary.upcomingExams.filter((item) => item.id !== exam?.id)
  ).slice(0, 3);
  const tools = [
    ['/past-questions', 'Papers', 'pastquestions'],
    ...(currentPolicy()?.repeated === false ? [] : [['/repeated-questions', 'Repeats', 'repeated']]),
    ['/timetable', 'Timetable', 'timetable'],
    ['/academic?view=semester', 'CGPA', 'calculator'],
  ];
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
    <div className="min-h-screen ps-screen folio-home">
      <StudentHeader title={`Hello, ${currentUserName}!`} compactTitle="Home">
        <div className="flex items-center gap-3">
          <button
            aria-label="Notifications"
            onClick={onNotifications}
            className="ps-title-action flex items-center justify-center hover:bg-muted/80 transition-all relative"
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
            <UserAvatar
              user={{
                uid: user?.uid,
                name: currentUserName,
                avatar: profile?.avatar,
                photoURL: user?.photoURL,
                avatarMode: profile?.avatarMode,
              }}
              size={44}
              animate="hover"
              pro={isPremium}
              alt=""
            />
          </button>
        </div>
      </StudentHeader>
      <main className="folio">
        <label className="folio-find">
          <Search size={20} />
          <input
            type="search"
            aria-label="Find a course"
            placeholder={`Search ${currentName().split(' (')[0]} courses`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </label>
        {!hasSearchQuery && (
          <>
            <section className="folio-exam" aria-label="Exam planner">
              <PlannerWaves />
              <button
                type="button"
                onClick={() => navigate(isPremium && !profile?.departmentId ? '/profile' : '/timetable')}
              >
                <span className="folio-cap">
                  <Calendar size={16} />
                  {isPremium ? 'Exam planner' : 'Timetable preview'}
                  <ChevronRight size={19} />
                </span>
                {profileLoading || (isPremium && timetableLoading) ? (
                  <div role="status" aria-busy="true">
                    <span className="sr-only">Checking dates</span>
                    <ExamPlannerSkeleton />
                  </div>
                ) : !isPremium ? (
                  <div className="ps-reveal" style={{ display: 'grid', gap: 4 }}>
                    <strong>Plan your semester</strong>
                    <span>Explore a sample exam schedule</span>
                  </div>
                ) : exam ? (
                  <div className="ps-reveal" style={{ display: 'grid', gap: 4 }}>
                    <strong>
                      {exam.courseCode}
                      {exam.source === 'personal' && formatCategoryLabel(exam.category) && (
                        <em className="folio-cat">{formatCategoryLabel(exam.category)}</em>
                      )}
                      <small>{exam.countdownLabel}</small>
                    </strong>
                    <span>{exam.title}</span>
                    <span className="folio-meta">
                      {formatReadableDate(exam.date)} ·{' '}
                      {formatExamTimeRange({ time: exam.startTime, endTime: exam.endTime })}
                      {exam.venue && ` · ${exam.venue}`}
                    </span>
                    {exam.notes && <span className="folio-notes">{exam.notes}</span>}
                  </div>
                ) : !profile?.departmentId ? (
                  <div className="ps-reveal">
                    <strong>Set your department</strong>
                  </div>
                ) : (
                  <div className="ps-reveal" style={{ display: 'grid', gap: 4 }}>
                    <strong>No upcoming exams</strong>
                    <span>Add a class or study session to your planner</span>
                  </div>
                )}
              </button>
              {!isPremium && !profileLoading && (
                <button className="folio-pro" onClick={() => navigate('/premium?reason=countdown')}>
                  <Crown size={15} /> Unlock Pro timetable
                </button>
              )}
              {isPremium && exam && (
                <div className="folio-next">
                  {exam.optionBadge && <span>{exam.optionBadge}</span>}
                  {exam.isOverridden && <span>Customized</span>}
                  {examPaperCounts[exam.courseCode?.trim().toUpperCase()] > 0 && (
                    <span>{examPaperCounts[exam.courseCode.trim().toUpperCase()]} past papers</span>
                  )}
                  {more.map((item) => (
                    <button key={item.id} onClick={() => navigate('/timetable')}>
                      {item.courseCode} · {formatReadableDate(item.date)} ·{' '}
                      {formatExamTimeRange({ time: item.startTime, endTime: item.endTime })}
                    </button>
                  ))}
                </div>
              )}
            </section>
            <div className="folio-tools">
              {tools.map(([route, label, art]) => (
                <button
                  key={route}
                  onClick={() =>
                    navigate(
                      route,
                      route === '/past-questions'
                        ? { state: { selectedLevel: profile?.level, departmentId: profile?.departmentId } }
                        : undefined,
                    )
                  }
                >
                  <ToolArt name={art as ToolName} compact />
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
        {!hasSearchQuery && !loadingCourses && recentCourses.length === 0 ? (
          <section className="folio-start">
            <div>
              <h2>Find your first paper</h2>
              <p>Open a course and it’ll appear here next time.</p>
              <button onClick={() => navigate('/past-questions', {
                state: { selectedLevel: profile?.level, departmentId: profile?.departmentId },
              })}>Browse papers</button>
            </div>
            <StackyArt pro={!!isPremium} />
          </section>
        ) : (
          <section>
            <div className="folio-heading">
              <div className="folio-heading-title">
                <h2>{hasSearchQuery ? `Results (${filteredCourses.length})` : 'Recently viewed'}</h2>
                {!hasSearchQuery && filteredCourses.length > 0 && (
                  <span className="folio-count">{filteredCourses.length}</span>
                )}
              </div>
              {hasSearchQuery ? (
                <button onClick={() => setSearchQuery('')}>Clear</button>
              ) : (
                <button onClick={() => navigate('/library')}>
                  Library <ChevronRight size={15} />
                </button>
              )}
            </div>
            <SkeletonReveal
              loading={hasSearchQuery ? loadingAllCourses : loadingCourses}
              skeleton={<CourseRowSkeletonList count={3} />}
              label="Loading courses"
            >
              {!filteredCourses.length ? (
                <div role="status" className="text-center"><StackyArt scene="search" pro={isPremium} size={108}/><p>No matches. Try a course code or keyword.</p></div>
              ) : (
                <div className={`folio-list${!hasSearchQuery ? ' folio-list-scroll' : ''}`}>
                  {filteredCourses.map((course, index) => {
                    const thumbUrl = thumbnails[course.id]?.trim();
                    const countVal = course.paperCount ?? course.papers;
                    const metaLine = [course.level, formatShortPaperCount(countVal)].filter(Boolean).join(' · ');
                    const secondaryCaption = hasSearchQuery
                      ? getCourseDeptLabel(course)
                      : course.lecturer?.trim() || null;

                    return (
                      <button
                        key={course.id}
                        onClick={() =>
                          navigate(`/course/${course.id}/papers`, {
                            state: { courseCode: course.code, courseTitle: course.title },
                          })
                        }
                      >
                        <span
                          className={`folio-doc${thumbUrl ? ' folio-doc-photo' : ''}`}
                          data-color={index % 4}
                        >
                          <PaperThumbnail
                            src={thumbUrl}
                            className="folio-thumb-img"
                            fallback={<i />}
                          />
                        </span>
                        <span className="folio-row-body">
                          <span className="folio-row-top">
                            <b>{course.code}</b>
                            {metaLine && <span className="folio-row-pill">{metaLine}</span>}
                          </span>
                          <span className="folio-row-title">{course.title}</span>
                          {secondaryCaption && (
                            <small className="folio-row-sub">{secondaryCaption}</small>
                          )}
                        </span>
                        <ChevronRight size={17} className="folio-row-arrow" />
                      </button>
                    );
                  })}
                </div>
              )}
            </SkeletonReveal>
          </section>
        )}
        {!hasSearchQuery && (
          <section>
            <div className="folio-heading">
              <h2>Departments</h2>
              <button onClick={() => onExplore()}>
                Explore <ChevronRight size={15} />
              </button>
            </div>
            <SkeletonReveal
              loading={loadingDepts}
              skeleton={<DepartmentRailSkeleton count={4} />}
              label="Loading departments"
            >
              <div className="folio-depts">
                {departments.map((dept, index) => {
                  const { Icon, gradient } = getDeptConfig(dept, index);
                  const artwork = getDepartmentArtwork(dept);
                  return (
                    <motion.button
                      key={dept.id}
                      onClick={() => onExplore(dept.id)}
                      whileTap={{ scale: 0.97 }}
                      className={`bg-gradient-to-br ${gradient.bg}`}
                      style={{
                        backgroundImage: artwork
                          ? `linear-gradient(165deg,#12142830,#101129da),url(${artwork.backgroundUrl})`
                          : undefined,
                      }}
                    >
                      {artwork ? <img src={artwork.iconUrl} width={38} height={38} alt="" /> : <Icon />}
                      {dept.name}
                    </motion.button>
                  );
                })}
              </div>
            </SkeletonReveal>
          </section>
        )}
      </main>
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
