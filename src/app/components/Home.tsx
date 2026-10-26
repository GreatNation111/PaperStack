import { useState, useEffect, useMemo } from 'react';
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
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useDepartments, useRecentCourses, useNotifications, useUserProfile, useTimetable, useCourseThumbnails, useGlobalConfig } from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';
import { PremiumLock } from './PremiumLock';
import { useNavigate } from 'react-router-dom';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { getDepartmentArtwork } from '@/utils/departmentArtwork';
import { courseMatchesSearch } from '@/utils/search';
import { formatExamDateLabel, formatExamTimeRange, getTimetableWidgetState } from '@/utils/timetable';
import { useAppUpdater } from '@/utils/pwaUpdater';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';

interface HomeProps {
  userName: string;
  onNotifications: () => void;
  onExplore: (department?: string) => void;
}

export function Home({ userName, onNotifications, onExplore }: HomeProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { profile } = useUserProfile(user?.uid);
  const { departments, loading: loadingDepts } = useDepartments();
  const { courses: recentCourses, loading: loadingCourses } = useRecentCourses(user?.uid);
  const { unreadCount } = useNotifications(user?.uid);
  const { updateAvailable, isUpdating, applyAppUpdate } = useAppUpdater();
  const { timetable, } = useTimetable(profile?.departmentId);
  const { config } = useGlobalConfig();
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotificationBanner, setShowNotificationBanner] = useState(false);
  const [examPaperCounts, setExamPaperCounts] = useState<Record<string, number>>({});

  // Fetch real thumbnails for recently viewed courses
  const courseIds = useMemo(() => recentCourses.map(c => c.id), [recentCourses]);
  const { thumbnails } = useCourseThumbnails(courseIds);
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
    // Optionally save to local storage not to ask again
    localStorage.setItem('hideNotificationBanner', 'true');
  };

  // Fetch course paper counts for exam widget enrichment.
  // Maps courseCode → paper count so the timetable preview feels alive.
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
      } catch { /* non-critical enrichment */ }
    };
    fetchCounts();
  }, [profile?.departmentId]);

  // Dynamic icon mapping from admin-set icon field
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

  // Vibrant gradient palette for department cards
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

  const filteredCourses = recentCourses.filter(course => courseMatchesSearch(course, searchQuery));
  const userDepartment = departments.find(dept => dept.id === profile?.departmentId);
  const widgetState = getTimetableWidgetState(timetable?.exams, {
    level: profile?.level,
    programme: profile?.programme,
    option: profile?.option,
    semester: config.currentSemester,
  });
  const currentUserName = profile?.name || user?.displayName || userName || 'Student';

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
              type="button"
              onClick={() => void applyAppUpdate()}
              disabled={isUpdating}
              title={updateAvailable ? 'New update ready — tap to refresh' : 'Force refresh app with latest updates'}
              aria-label="Refresh app with latest updates"
              className={`h-11 rounded-full px-3.5 flex items-center gap-1.5 text-xs font-bold transition-all relative ${
                updateAvailable
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'bg-muted text-foreground hover:bg-muted/80'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} strokeWidth={2.2} />
              <span className="hidden sm:inline">{updateAvailable ? 'Update Ready' : 'Refresh App'}</span>
              {updateAvailable && (
                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
              )}
            </button>
            <button
              onClick={onNotifications}
              className="w-11 h-11 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-all relative"
            >
              <Bell className="w-5 h-5 text-foreground" strokeWidth={2} />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-muted" />
              )}
            </button>
            {/* Avatar: Show user's avatar from settings if available, else show first letter initial */}
            <div
              onDoubleClick={() => {
                localStorage.setItem('paperstack_admin_mode', 'true');
                navigate('/admin');
              }}
              className="cursor-default"
              title="Profile"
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
            </div>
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
        <div className="relative mb-8">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={2} />
          <input
            type="text"
            placeholder="Search course code, lecturer, or topic"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all"
          />
        </div>

        {/* Department Shortcuts - Horizontal Row */}
        {/* Only show if not searching, or keep showing? Usually hide during search, but user didn't specify. Keeping for now. */}
        <div className="flex gap-3 mb-8 overflow-x-auto scrollbar-hide -mx-6 px-6">
          {loadingDepts ? (
            // Skeleton loader for departments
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
                  transition={{ delay: index * 0.1 }}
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

        {/* Upcoming Exams Highlight - Department Scoped & Premium Gated */}
        {!searchQuery && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mb-8"
          >
            <PremiumLock
              isPremium={!!profile?.isPremium}
              featureName="Your exams, organized automatically"
              onAction={() => navigate('/premium')}
              compact={true}
            >
              <div className="bg-primary rounded-2xl p-6 min-h-[240px] flex flex-col relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 blur-3xl -mr-16 -mt-16 rounded-full" />

                <div className="flex items-start justify-between mb-4 relative z-10">
                  <div>
                    <h3 className="text-xl font-bold text-primary-foreground mb-1">
                      {widgetState.kind === 'today' ? "Today's Exams" : 'Upcoming Exams'}
                    </h3>
                    <p className="text-primary-foreground/70 text-sm font-medium">
                      {userDepartment?.name || 'Your department'}
                      {widgetState.kind !== 'empty' ? ` · ${formatExamDateLabel(widgetState.date)}` : ''}
                      {widgetState.kind !== 'empty' && widgetState.exams.length > 1 ? ` · ${widgetState.exams.length} papers` : ''}
                    </p>
                  </div>
                  <Calendar className="w-6 h-6 text-primary-foreground opacity-80" strokeWidth={1.5} />
                </div>

                {!profile?.departmentId ? (
                  <p className="text-primary-foreground/80 text-sm font-medium mb-6 relative z-10">
                    Set your department in Profile to see your personal exam days.
                  </p>
                ) : widgetState.kind === 'empty' ? (
                  <p className="text-primary-foreground/80 text-sm font-medium mb-6 relative z-10">
                    No exam days published for your department yet.
                  </p>
                ) : (
                  <div className="relative z-10 mb-5">
                    {widgetState.kind === 'upcoming' && (
                      <div className="flex items-baseline gap-2 mb-4">
                        <span className="text-primary-foreground text-4xl font-black">{widgetState.daysLeft}</span>
                        <span className="text-primary-foreground/80 text-sm font-bold uppercase tracking-widest">
                          {widgetState.daysLeft === 1 ? 'Day Left' : 'Days Left'}
                        </span>
                      </div>
                    )}
                    <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                      {widgetState.exams.map((exam, index) => {
                        const paperCount = examPaperCounts[exam.courseCode?.trim().toUpperCase()];
                        return (
                          <div key={`${exam.courseCode}-${index}`} className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-primary-foreground font-black text-sm tracking-tight">{exam.courseCode}</div>
                              {exam.title && (
                                <div className="text-primary-foreground/70 text-xs font-medium truncate">{exam.title}</div>
                              )}
                              {paperCount !== undefined && paperCount > 0 && (
                                <div className="text-primary-foreground/50 text-[10px] font-bold uppercase tracking-wider mt-0.5">
                                  📚 {paperCount} past {paperCount === 1 ? 'paper' : 'papers'} available
                                </div>
                              )}
                            </div>
                            <div className="text-primary-foreground/90 text-[11px] font-bold uppercase tracking-widest whitespace-nowrap">
                              {formatExamTimeRange(exam)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  onClick={() => navigate(profile?.departmentId ? '/timetable' : '/profile')}
                  className="w-full h-12 mt-auto bg-primary-foreground text-primary rounded-xl font-black text-xs uppercase tracking-widest hover:bg-opacity-90 transition-all relative z-10 shadow-lg"
                >
                  {profile?.departmentId ? 'View Full Timetable' : 'Set Department'}
                </button>
              </div>
            </PremiumLock>
          </motion.div>
        )}

        {/* Recently Viewed - Horizontal Carousel */}
        <div>
          <h2 className="text-xl font-bold text-foreground mb-4">{searchQuery ? 'Search Results' : 'Recently Viewed Courses'}</h2>

          {loadingCourses ? (
            <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-6 px-6">
              {[1, 2].map((i) => (
                <div key={i} className="flex-shrink-0 w-64 h-48 bg-muted/50 animate-pulse rounded-2xl" />
              ))}
            </div>
          ) : recentCourses.length === 0 && !searchQuery ? (
            <div className="flex flex-col items-center justify-center py-12 text-center select-none bg-muted/20 rounded-2xl border border-dashed border-border mx-auto max-w-sm">
              <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-4">
                <Database className="w-8 h-8 text-muted-foreground/50" />
              </div>
              <p className="text-secondary text-sm font-medium mb-4">You haven't viewed any courses yet.</p>
              <p className="text-xs text-secondary/60">Start exploring to build your history.</p>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center select-none">
              <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-4">
                <Search className="w-8 h-8 text-muted-foreground/50" />
              </div>
              <p className="text-secondary text-sm font-medium">No courses found.</p>
              <p className="text-secondary/60 text-xs mt-1">Try searching for a code like "PHY 101"</p>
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
                        /* Paper Skeleton Fallback */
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
                      <div className="font-bold text-foreground mb-1">{course.code}</div>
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
    </div>
  );
}
