import {currentPolicy} from '@/lib/currentSchool';
import { currentLevels } from '@/lib/currentSchool';
import { StudentHeader } from './StudentHeader';
import { useState, useEffect, useMemo, useDeferredValue } from 'react';
import { Search, SlidersHorizontal, FileText, ChevronDown, ChevronRight, Award, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAllCourses, useDepartments, useCourses, useContributors, useUserProfile, useGlobalConfig, useCourseThumbnails, recordRecentCourse, Course } from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';
import { getDepartmentArtwork } from '@/utils/departmentArtwork';
import { courseMatchesSearch } from '@/utils/search';
import { getAcademicYearOptions, getAcademicYearSortValue, normalizeAcademicYear } from '@/utils/academicYear';
import { normalizeCourseCode } from '@/utils/courseAdmin';
import { UserAvatar } from './UserAvatar';
import { ProBadge } from './ProBadge';

interface ExploreProps {
  selectedDepartment?: string;
  onViewPastQuestions: (course?: string, level?: string | null, departmentId?: string) => void;
}

export function Explore({ selectedDepartment, onViewPastQuestions }: ExploreProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const { config, loading: configLoading } = useGlobalConfig();

  const departmentId = searchParams.get('department') || selectedDepartment || profile?.departmentId || 'physics_ed';
  const urlSearchQuery = searchParams.get('q') || '';
  const [localSearchInput, setLocalSearchInput] = useState(urlSearchQuery);
  const deferredSearchQuery = useDeferredValue(localSearchInput);

  // Keep local search input synced with URL search query if URL changes externally
  useEffect(() => {
    setLocalSearchInput(urlSearchQuery);
  }, [urlSearchQuery]);

  // Debounce syncing local search input to URL query params to avoid expensive router re-renders on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchParams(current => {
        const currentQ = current.get('q') || '';
        const trimmed = localSearchInput.trim();
        if ((currentQ || '') === trimmed) return current;
        const next = new URLSearchParams(current);
        if (trimmed) next.set('q', trimmed);
        else next.delete('q');
        return next;
      }, { replace: true });
    }, 250);

    return () => clearTimeout(timer);
  }, [localSearchInput, setSearchParams]);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const selectedLevel = searchParams.get('level');
  const selectedAcademicYear = searchParams.get('year') || 'all';
  const selectedSemester = searchParams.get('semester');
  const yearOptions = getAcademicYearOptions();

  const updateExploreParam = (key: string, value: string | null, replace = false) => {
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace });
  };

  // Apply admin defaults only after the stored config has finished loading.
  useEffect(() => {
    if (configLoading) return;

    const next = new URLSearchParams(searchParams);
    let changed = false;
    const semester = config.currentSemester === 'First' || config.currentSemester === 'Second'
      ? config.currentSemester
      : null;

    if (!next.has('semester') && semester) {
      next.set('semester', semester);
      changed = true;
    }
    // Personalized course discovery does not force an academic year filter on initial load
    if (!next.has('department') && (selectedDepartment || !profileLoading)) {
      const defaultDepartment = selectedDepartment
        || (profile?.departmentId && profile.departmentId !== 'General' ? profile.departmentId : 'physics_ed');
      next.set('department', defaultDepartment);
      changed = true;
    }

    if (changed) setSearchParams(next, { replace: true });
  }, [
    configLoading,
    config.currentSemester,
    config.currentSession,
    profileLoading,
    profile?.departmentId,
    searchParams,
    selectedDepartment,
    setSearchParams,
  ]);

  const { departments, loading: loadingDepts } = useDepartments();
  const { courses, loading: loadingCourses } = useCourses(departmentId);
  const { courses: allCourses, loading: loadingAllCourses } = useAllCourses();
  const { contributors, loading: loadingContribs } = useContributors();

  const currentDeptName = departments.find(d => d.id === departmentId)?.name || 'Select Department';
  const currentDepartment = departments.find(d => d.id === departmentId);
  const currentArtwork = currentDepartment ? getDepartmentArtwork(currentDepartment) : null;
  const userLevel = profile?.level || '100L';
  const hasSearchQuery = deferredSearchQuery.trim().length > 0;
  const searchCourses = hasSearchQuery ? allCourses : courses;
  const isLoadingCourseList = hasSearchQuery ? loadingAllCourses : loadingCourses;
  const needsAcademicProfile = !profile?.departmentId || profile.departmentId === 'General' || !profile?.level;

  const matchesSelectedPaperYear = (course: Course, yearKey: string) => {
    if (!yearKey || yearKey === 'all') return true;
    if (course.paperAcademicYearKeys?.includes(yearKey)) return true;
    const fallbackYear = course.academicYearKey || normalizeAcademicYear(course.academicYear)?.key || '';
    return Boolean((course.papers || 0) > 0 && fallbackYear === yearKey);
  };

  const filteredCourses = useMemo(() => {
    return searchCourses.filter(course => {
      if (hasSearchQuery) {
        if (!courseMatchesSearch(course, deferredSearchQuery)) return false;
        if (!matchesSelectedPaperYear(course, selectedAcademicYear)) return false;
        return true;
      }

      // Must match the effective level (either manually selected or user's level)
      const effectiveLevel = selectedLevel || userLevel;
      if (course.level !== effectiveLevel) return false;

      // Semester Filter: Only apply if we are in the default "Courses for you" view
      const effectiveSemester = selectedSemester && selectedSemester !== 'all'
        ? selectedSemester
        : config.currentSemester;
      if (effectiveSemester && course.semester
        && course.semester.toLowerCase() !== effectiveSemester.toLowerCase()) return false;

      if (!matchesSelectedPaperYear(course, selectedAcademicYear)) return false;

      return true;
    });
  }, [
    searchCourses,
    hasSearchQuery,
    deferredSearchQuery,
    selectedAcademicYear,
    selectedLevel,
    userLevel,
    selectedSemester,
    config.currentSemester,
  ]);

  const coursesForYou = useMemo(() => {
    if (hasSearchQuery) return filteredCourses;
    const seen = new Map<string, Course>();
    const currentSessionKey = normalizeAcademicYear(config.currentSession)?.key;
    for (const course of filteredCourses) {
      const codeKey = normalizeCourseCode(course.code || '');
      const existing = seen.get(codeKey);
      if (!existing) {
        seen.set(codeKey, course);
      } else {
        const coursePapers = (course.paperCount || 0) + (course.papers || 0);
        const existingPapers = (existing.paperCount || 0) + (existing.papers || 0);
        if (coursePapers > existingPapers) {
          seen.set(codeKey, course);
          continue;
        }
        const courseKey = course.paperAcademicYearKeys?.[0] || course.academicYearKey || normalizeAcademicYear(course.academicYear)?.key || '';
        const existingKey = existing.paperAcademicYearKeys?.[0] || existing.academicYearKey || normalizeAcademicYear(existing.academicYear)?.key || '';
        if (courseKey === currentSessionKey && existingKey !== currentSessionKey) {
          seen.set(codeKey, course);
        } else if (getAcademicYearSortValue(courseKey) > getAcademicYearSortValue(existingKey)) {
          seen.set(codeKey, course);
        }
      }
    }
    return [...seen.values()];
  }, [filteredCourses, hasSearchQuery, config.currentSession]);

  const exploreCourseIds = useMemo(() => coursesForYou.map(c => c.id), [coursesForYou]);
  const { thumbnails } = useCourseThumbnails(exploreCourseIds);

  return (
    <div className="min-h-screen ps-screen">
      <StudentHeader title="Explore">
        <button type="button" aria-label="Filter courses" aria-expanded={showFilter}
          className="ps-title-action" onClick={() => {
            setShowFilter(!showFilter);
            if (!showFilter) window.scrollTo(0, 0);
          }}>
          <SlidersHorizontal size={21} />
        </button>
      </StudentHeader>
      <div className="px-[18px] py-3">
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={2} />
            <input
              type="text"
              aria-label="Search all courses"
              placeholder="Search courses"
              value={localSearchInput}
              onChange={(e) => setLocalSearchInput(e.target.value)}
              data-tour="explore-search"
              className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all text-base sm:text-sm"
            />

          </div>
          <div className="flex items-center gap-1.5 px-2 mt-2 text-xs text-secondary/80">
            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Search covers every course in PaperStack, across all departments and faculties.</span>
          </div>
        </div>

        <AnimatePresence>
          {showFilter && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-6"
            >
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => updateExploreParam('level', null)}
                  className={`px-4 py-2 text-sm font-medium rounded-full transition-colors ${!selectedLevel ? 'bg-primary/10 text-primary' : 'bg-card border border-border text-foreground hover:bg-muted'}`}
                >
                  Your Level ({userLevel})
                </button>
                {currentLevels().map(lvl => (
                  <button
                    key={lvl}
                    onClick={() => updateExploreParam('level', lvl)}
                    className={`px-4 py-2 text-sm font-medium rounded-full transition-colors ${selectedLevel === lvl ? 'bg-primary/10 text-primary' : 'bg-card border border-border text-foreground hover:bg-muted'}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 flex-wrap mt-3">
                <select
                  value={selectedAcademicYear}
                  onChange={(e) => {
                    updateExploreParam('year', e.target.value);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-full bg-card border border-border text-foreground hover:bg-muted outline-none focus:border-primary"
                >
                  <option value="all">All Sessions</option>
                  {yearOptions.map(option => (
                    <option key={option.key} value={option.key}>{option.label}</option>
                  ))}
                </select>

                <select
                  value={selectedSemester || 'all'}
                  onChange={(e) => {
                    updateExploreParam('semester', e.target.value);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-full bg-card border border-border text-foreground hover:bg-muted outline-none focus:border-primary"
                >
                  <option value="all">All Semesters</option>
                  <option value="First">1st Semester</option>
                  <option value="Second">2nd Semester</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextDepartment = profile?.departmentId && profile.departmentId !== 'General'
                    ? profile.departmentId
                    : 'physics_ed';
                  setSearchParams({
                    department: nextDepartment,
                    year: 'all',
                    semester: config.currentSemester || 'all',
                  });
                }}
                className="mt-3 rounded-full border border-border px-4 py-2 text-sm text-secondary hover:text-foreground hover:bg-muted transition-colors"
              >
                Reset all filters
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {needsAcademicProfile && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 flex items-start gap-3">
            <div className="text-amber-600 text-xs font-medium">Please set your Department and Level in Profile.</div>
          </div>
        )}

        <div className="mb-6">
          <div className="text-xs text-secondary mb-2 px-1">Your department</div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsDropdownOpen(open => !open)}
              className="w-full bg-[#0A2540]/5 border border-border rounded-full px-5 py-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 bg-[#0A2540] rounded-full flex items-center justify-center overflow-hidden"
                  style={currentArtwork ? { backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.1), rgba(15, 23, 42, 0.36)), url(${currentArtwork.backgroundUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
                >
                  {currentArtwork && <img src={currentArtwork.iconUrl} alt="" className="w-6 h-6 object-contain" />}
                </div>
                <span className="font-semibold text-foreground">{loadingDepts ? 'Loading...' : currentDeptName}</span>
              </div>
              <motion.div animate={{ rotate: isDropdownOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                <ChevronDown className="w-5 h-5 text-secondary" strokeWidth={2} />
              </motion.div>
            </button>

            <AnimatePresence>
              {isDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  className="absolute left-0 right-0 top-full mt-2 z-30 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
                >
                  <div className="max-h-72 overflow-auto p-2">
                    {departments.map(dept => {
                      const artwork = getDepartmentArtwork(dept);
                      const isSelected = dept.id === departmentId;

                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => {
                            updateExploreParam('department', dept.id);
                            setIsDropdownOpen(false);
                          }}
                          className={`w-full flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${isSelected ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-foreground'}`}
                        >
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center overflow-hidden shrink-0"
                            style={{ backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.1), rgba(15, 23, 42, 0.42)), url(${artwork.backgroundUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                          >
                            <img src={artwork.iconUrl} alt="" className="w-7 h-7 object-contain" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">{dept.name}</div>
                            {dept.code && <div className="text-[10px] text-secondary font-bold uppercase tracking-wider">{dept.code}</div>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-8">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate('/timetable')}
            className="relative rounded-3xl p-6 flex flex-col items-center justify-center overflow-hidden min-h-[180px] bg-[#0A2540]"
            style={{ backgroundImage: 'linear-gradient(135deg, rgba(15, 23, 42, 0.18), rgba(15, 23, 42, 0.68)), url(/feature-art/timetable-bg.svg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            <div className="w-14 h-14 rounded-2xl bg-white/18 backdrop-blur-sm flex items-center justify-center mb-3 z-10 shadow-lg shadow-black/10">
              <img src="/feature-art/timetable-icon.svg" alt="" className="w-10 h-10 object-contain" />
            </div>
            <div className="text-center z-10">
              <div className="font-semibold text-white mb-1">Timetable</div>
              <div className="text-xs text-white/70">Exam schedule</div>
            </div>
          </motion.button>

          {currentPolicy()?.repeated!==false && <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate('/repeated-questions')}
            className="relative rounded-3xl p-6 flex flex-col items-center justify-center overflow-hidden min-h-[180px] bg-teal-600"
            style={{ backgroundImage: 'linear-gradient(135deg, rgba(6, 78, 59, 0.16), rgba(6, 78, 59, 0.64)), url(/feature-art/repeated-bg.svg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            <div className="w-14 h-14 rounded-2xl bg-white/18 backdrop-blur-sm flex items-center justify-center mb-3 z-10 shadow-lg shadow-black/10">
              <img src="/feature-art/repeated-icon.svg" alt="" className="w-10 h-10 object-contain" />
            </div>
            <div className="text-center z-10">
              <div className="font-semibold text-white mb-1">Repeated</div>
              <div className="text-xs text-white/70">High-yield questions</div>
            </div>
          </motion.button>}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onViewPastQuestions(undefined, selectedLevel || userLevel, departmentId)}
            className="relative rounded-3xl p-5 flex flex-col items-center justify-center overflow-hidden min-h-[180px] bg-indigo-600"
            style={{ backgroundImage: 'linear-gradient(135deg, rgba(49, 46, 129, 0.12), rgba(49, 46, 129, 0.62)), url(/feature-art/pastquestions-bg.svg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            <div className="w-14 h-14 rounded-2xl bg-white/18 backdrop-blur-sm flex items-center justify-center mb-3 z-10 shadow-lg shadow-black/10">
              <img src="/feature-art/pastquestions-icon.svg" alt="" className="w-12 h-12 object-contain" />
            </div>
            <div className="text-center z-10">
              <div className="font-semibold text-white mb-1">Past Questions</div>
              <div className="text-xs text-white/70">Find papers by course</div>
            </div>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate('/academic?view=semester')}
            className="relative rounded-3xl p-5 flex flex-col items-center justify-center overflow-hidden min-h-[180px] bg-[#126B62]"
            style={{ backgroundImage: 'linear-gradient(135deg, rgba(18, 107, 98, 0.12), rgba(18, 107, 98, 0.68)), url(/feature-art/calculator-bg.svg)', backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            <div className="w-16 h-16 rounded-2xl bg-white/18 backdrop-blur-sm flex items-center justify-center mb-3 z-10 shadow-lg shadow-black/10"><img src="/feature-art/calculator-icon.svg" alt="" className="w-12 h-12 object-contain" /></div>
            <div className="text-center z-10"><div className="font-semibold text-white mb-1">CGPA Calculator</div><div className="text-xs text-white/70">Calculate your CGPA &amp; GPA</div></div>
          </motion.button>
        </div>

        <div className="mb-8">
          <h2 className="text-xl font-bold text-foreground mb-4">
            {hasSearchQuery ? 'Search Results' : 'Courses for you'}
            {!hasSearchQuery && <span className="text-primary ml-2 text-sm font-normal">({selectedLevel || userLevel}) • {selectedSemester === 'First' ? '1st' : selectedSemester === 'Second' ? '2nd' : 'All'} Sem</span>}
            {hasSearchQuery && <span className="text-primary ml-2 text-sm font-normal">all departments</span>}
          </h2>
          <div className="flex gap-4 overflow-x-auto pb-4 -mx-6 px-6 scrollbar-hide">
            {isLoadingCourseList ? (
              [1, 2].map((i) => <div key={i} className="flex-shrink-0 w-72 h-48 bg-muted/50 animate-pulse rounded-2xl" />)
            ) : coursesForYou.length === 0 ? (
              <div className="w-full flex flex-col items-center justify-center py-8 text-center bg-card/50 rounded-2xl border border-dashed border-border">
                <FileText className="w-8 h-8 text-secondary/30 mb-2" />
                <div className="text-secondary text-sm">{hasSearchQuery ? 'No courses match that search.' : 'No courses found matching criteria.'}</div>
              </div>
            ) : (
              coursesForYou.map((course, index) => (
                <motion.button
                  key={course.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(index * 0.05, 0.25) }}
                  onClick={() => {
                    if (user?.uid) {
                      recordRecentCourse(user.uid, course).catch(err => {
                        console.warn('[Explore] Could not record recent course:', err);
                      });
                    }
                    navigate(`/course/${course.id}/papers`, { state: { courseCode: course.code, courseTitle: course.title } });
                  }}
                  className="flex-shrink-0 w-72 bg-card border border-border rounded-2xl p-5 hover:border-primary transition-all text-left"
                >
                  <div className="w-full h-32 bg-muted rounded-xl mb-4 flex items-center justify-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-primary/5 group-hover:bg-primary/10 transition-colors z-[1]" />
                    {thumbnails[course.id] ? (
                      <img src={thumbnails[course.id]} alt="" className="w-full h-full object-cover relative z-0 group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <FileText className="w-10 h-10 text-secondary group-hover:scale-110 transition-transform" strokeWidth={1.5} />
                    )}
                    <div className="absolute top-2 right-2 px-2 py-1 bg-background/80 backdrop-blur rounded text-[10px] font-bold text-foreground z-[2]">
                      {course.semester === 'First' ? '1st' : '2nd'} Sem
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="font-bold text-foreground">{course.code}</div>
                      {hasSearchQuery && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-bold truncate max-w-[130px]">
                          {departments.find(d => d.id === course.departmentId)?.name || 'General'}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-foreground mb-2 line-clamp-1">{course.title}</div>
                    <div className="text-xs text-secondary mb-3 flex items-center gap-2">
                      <span>{course.level}</span>
                      <span className="w-1 h-1 bg-secondary rounded-full" />
                      <span>{course.semester === 'First' ? '1st' : '2nd'} Sem</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-secondary font-medium">View {(course.paperCount ?? course.papers) === 1 ? 'Paper' : 'Papers'}</span>
                      <ChevronRight className="w-4 h-4 text-primary" strokeWidth={2} />
                    </div>
                  </div>
                </motion.button>
              ))
            )}
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold text-foreground mb-4">Top Contributors</h2>
          <div className="flex gap-4 overflow-x-auto pb-4 -mx-6 px-6 scrollbar-hide">
            {loadingContribs ? (
              [1, 2].map((i) => <div key={i} className="flex-shrink-0 w-64 h-32 bg-muted/50 animate-pulse rounded-2xl" />)
            ) : contributors.length === 0 ? (
              <div className="w-full flex flex-col items-center justify-center py-6 text-center">
                <div className="text-secondary text-sm">No contributors yet.</div>
              </div>
            ) : (
              contributors.map((contributor, index) => {
                return (
                <motion.div key={contributor.id || `${contributor.name}-${index}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + index * 0.1 }} className="flex-shrink-0 w-64 bg-card border border-border rounded-2xl p-5">
                  <div className="flex items-start gap-3 mb-3">
                    <UserAvatar
                      user={{ id: contributor.id, name: contributor.name, avatar: contributor.avatar }}
                      size={48}
                      alt={contributor.name}
                      pro={Boolean(contributor.isPremium)}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="font-semibold text-foreground truncate">{contributor.name}</div>
                        {contributor.isPremium && <ProBadge />}
                      </div>
                      <div className="text-xs text-secondary">{contributor.department} • {contributor.levelOrYear}</div>
                    </div>
                  </div>
                  <div className="text-sm text-secondary mb-2">{contributor.contributionCount} past questions</div>
                  {contributor.badge && <div className="flex items-center gap-2 bg-accent/10 text-accent px-3 py-1.5 rounded-lg text-xs font-medium"><Award className="w-3.5 h-3.5" strokeWidth={2} />{contributor.badge}</div>}
                </motion.div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
