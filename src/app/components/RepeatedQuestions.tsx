import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Crown,
  ExternalLink,
  Filter,
  Layers,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import {
  useCourses,
  useDepartments,
  useRepeatedQuestions,
  useUserProfile,
} from '@/hooks/useData';
import { usePublishedRepeatedGroups, useRepeatedQuestionSummaries } from '@/hooks/useRepeatedQuestionsData';
import { resolveDepartmentSpec } from '@/data/curriculum';
import {
  buildCourseRepeatCards,
  filterCoursesForStudentContext,
  filterGroupsForDepartment,
  filterRepeatCardsForStudent,
  formatAppearanceCount,
  formatGroupCount,
  getSampleRepeatedCourses,
  getSampleRepeatedGroups,
  groupsFromLegacyItem,
  paperViewerPath,
  searchCourseRepeatCards,
  studentMayOpenRepeatedCourse,
  uniqueSorted,
  type CourseRepeatCard,
  type RepeatClassification,
  type RepeatedQuestionGroup,
} from '@/utils/repeatedQuestions';

function classificationStyles(kind: RepeatClassification) {
  if (kind === 'near') {
    return {
      card: 'bg-[#FFF8EB] dark:bg-amber-950/35 border-amber-200/80 dark:border-amber-800/60',
      bar: 'bg-amber-500',
      badge: 'bg-amber-100/90 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200',
      label: 'Near repeat',
    };
  }
  return {
    card: 'bg-[#ECFDF5] dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-800/60',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    badge: 'bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200',
    label: 'Exact repeat',
  };
}

export function RepeatedQuestions() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const { departments } = useDepartments();
  const isPremium = Boolean(profile?.isPremium);

  const rawDept = profile?.departmentId || (profile as { department?: string } | null)?.department;
  const resolvedDeptId = useMemo(() => {
    if (!rawDept) return undefined;
    const exactMatch = departments.find(
      (dept) => dept.id === rawDept || dept.name.toLowerCase() === String(rawDept).toLowerCase()
    );
    if (exactMatch) return exactMatch.id;
    const spec = resolveDepartmentSpec(rawDept);
    if (spec) {
      const specMatch = departments.find((dept) => dept.name.toLowerCase() === spec.name.toLowerCase());
      if (specMatch) return specMatch.id;
    }
    return String(rawDept);
  }, [rawDept, departments]);

  const resolvedDepartmentName = useMemo(() => {
    if (!rawDept) return 'Your department';
    const found = departments.find(
      (dept) => dept.id === rawDept || dept.name.toLowerCase() === String(rawDept).toLowerCase()
    );
    if (found) return found.name;
    const spec = resolveDepartmentSpec(rawDept);
    return spec?.name || String(rawDept);
  }, [rawDept, departments]);

  const { courses, loading: coursesLoading } = useCourses(resolvedDeptId);
  const { summaries, loading: summariesLoading } = useRepeatedQuestionSummaries(resolvedDeptId, isPremium);
  const { data: legacyData, loading: legacyLoading } = useRepeatedQuestions(resolvedDeptId, isPremium);

  const selectedCourseId = searchParams.get('course') || '';
  const [searchQuery, setSearchQuery] = useState('');
  const [includeAllLevels, setIncludeAllLevels] = useState(false);
  const [classificationFilter, setClassificationFilter] = useState<'all' | RepeatClassification>('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const sampleCards = useMemo(() => getSampleRepeatedCourses(), []);

  const relevantCourses = useMemo(
    () =>
      filterCoursesForStudentContext(courses, {
        departmentId: resolvedDeptId,
        level: profile?.level,
        option: profile?.option,
        includeAllLevels,
        includeAllOptions: includeAllLevels,
      }),
    [courses, resolvedDeptId, profile?.level, profile?.option, includeAllLevels]
  );

  const realCards = useMemo(() => {
    if (!resolvedDeptId) return [];
    const cards = buildCourseRepeatCards({
      courses,
      summaries,
      legacyItems: isPremium ? legacyData?.items || [] : [],
      departmentId: resolvedDeptId,
    });
    return filterRepeatCardsForStudent(cards, {
      departmentId: resolvedDeptId,
      level: profile?.level,
      includeAllLevels,
      courses: relevantCourses,
    });
  }, [courses, relevantCourses, summaries, legacyData?.items, isPremium, resolvedDeptId, profile?.level, includeAllLevels]);

  const usingSample = !isPremium && !summariesLoading && !coursesLoading && realCards.length === 0;
  const catalogCards = usingSample ? sampleCards : realCards;
  const visibleCards = useMemo(
    () => searchCourseRepeatCards(catalogCards, searchQuery),
    [catalogCards, searchQuery]
  );

  const selectedCard = useMemo(() => {
    if (!selectedCourseId) return undefined;
    const direct = catalogCards.find((card) => card.courseId === selectedCourseId);
    if (direct) return direct;
    const matchedCourse = courses.find((course) => course.id === selectedCourseId);
    const codeTarget = (matchedCourse?.code || selectedCourseId).trim().toUpperCase();
    return catalogCards.find((card) => card.courseCode?.trim().toUpperCase() === codeTarget);
  }, [catalogCards, courses, selectedCourseId]);
  const selectedIsSample = Boolean(selectedCard?.isSample);
  const mayOpenSelected = Boolean(
    selectedCard &&
      studentMayOpenRepeatedCourse({
        courseId: selectedCard.courseId,
        departmentId: resolvedDeptId,
        isSample: selectedIsSample,
        departmentCourseIds: courses.map((course) => course.id),
        visibleCardIds: realCards.map((card) => card.courseId),
      })
  );
  const canLoadLiveGroups = Boolean(isPremium && mayOpenSelected && !selectedIsSample);

  const { groups: liveGroups, loading: groupsLoading } = usePublishedRepeatedGroups(
    canLoadLiveGroups ? selectedCard?.courseId || selectedCourseId : undefined,
    canLoadLiveGroups,
    resolvedDeptId,
    selectedCard?.courseCode
  );

  const courseGroups = useMemo(() => {
    if (!mayOpenSelected || !selectedCourseId) return [] as RepeatedQuestionGroup[];
    if (selectedIsSample) return getSampleRepeatedGroups(selectedCourseId);
    if (liveGroups.length > 0) return filterGroupsForDepartment(liveGroups, resolvedDeptId);
    if (!isPremium && selectedCard?.preview) {
      return [
        {
          id: `${selectedCard.courseId}_preview`,
          courseId: selectedCard.courseId,
          courseCode: selectedCard.courseCode,
          courseTitle: selectedCard.courseTitle,
          classification: selectedCard.preview.classification,
          status: 'published' as const,
          canonicalText: selectedCard.preview.canonicalText,
          appearanceCount: selectedCard.preview.appearanceCount,
          years: selectedCard.preview.years,
          semesters: [],
          examTypes: [],
          appearances: [
            {
              paperId: 'preview',
              academicYear: selectedCard.preview.years[0],
              questionNumber: 'Preview',
            },
          ],
          source: 'sample' as const,
        },
      ];
    }
    const legacyItem = (legacyData?.items || []).find(
      (item) => item.courseId === selectedCourseId || item.courseCode?.toUpperCase() === selectedCard?.courseCode
    );
    return legacyItem ? groupsFromLegacyItem(legacyItem, resolvedDeptId) : [];
  }, [selectedCourseId, selectedIsSample, mayOpenSelected, liveGroups, isPremium, selectedCard, legacyData?.items, resolvedDeptId]);

  const yearOptions = uniqueSorted(courseGroups.flatMap((group) => group.years));
  const semesterOptions = uniqueSorted(courseGroups.flatMap((group) => group.semesters));

  const filteredGroups = useMemo(() => {
    return courseGroups.filter((group) => {
      if (classificationFilter !== 'all' && group.classification !== classificationFilter) return false;
      if (yearFilter !== 'all' && !group.years.includes(yearFilter)) return false;
      if (semesterFilter !== 'all' && !group.semesters.includes(semesterFilter)) return false;
      return true;
    });
  }, [courseGroups, classificationFilter, yearFilter, semesterFilter]);

  const totalGroups = realCards.reduce((sum, card) => sum + card.publishedGroupCount, 0);
  const loading = profileLoading || coursesLoading || summariesLoading || (isPremium && legacyLoading);

  const openCourse = (card: CourseRepeatCard) => {
    setClassificationFilter('all');
    setYearFilter('all');
    setSemesterFilter('all');
    setExpandedGroupId(null);
    const params = new URLSearchParams(searchParams);
    params.set('course', card.courseId);
    setSearchParams(params, { state: { fromRepeatList: true } });
  };

  const handleBack = () => {
    setExpandedGroupId(null);
    if (selectedCourseId && !location.state?.fromRepeatList) {
      // Direct course links have no list entry to pop back to.
      const params = new URLSearchParams(searchParams);
      params.delete('course');
      setSearchParams(params, { replace: true });
    } else if (window.history.state?.idx > 0) {
      // Pop the existing entry. Pushing another list would reopen this course on Back.
      navigate(-1);
    } else {
      navigate('/explore', { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-28">
      <header className="sticky top-0 z-20 bg-gradient-to-br from-[#115E59] via-[#0F766E] to-[#0D9488] text-white shadow-md px-4 pt-4 pb-4 rounded-b-3xl">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
                aria-label="Go back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-100">
                    High-yield revision
                  </span>
                  {!isPremium && !profileLoading && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 border border-amber-300/40">
                      <Sparkles className="w-2.5 h-2.5" />
                      Sample Pro Preview
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-teal-50/90 truncate">
                  {resolvedDepartmentName}
                  {profile?.level ? ` · ${profile.level}` : ''}
                  {profile?.option ? ` · ${profile.option}` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 mt-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-none">
                {selectedCard ? selectedCard.courseCode : 'Repeated Questions'}
              </h1>
              <p className="mt-1 text-xs font-semibold text-teal-50/90">
                {selectedCard
                  ? `${selectedCard.courseTitle || 'Course repeats'} · ${formatGroupCount(selectedCard.publishedGroupCount)}`
                  : usingSample
                    ? 'Sample of how verified repeats are organised by course'
                    : `${visibleCards.length} ${visibleCards.length === 1 ? 'course' : 'courses'} with verified repeats`}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {!isPremium && !profileLoading && (
          <div className="rounded-2xl bg-gradient-to-r from-[#1E3A8A] via-blue-800 to-indigo-900 text-white p-4 sm:p-5 shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  PaperStack Pro preview
                </div>
                <h2 className="text-base sm:text-lg font-extrabold">
                  See which questions keep returning in your papers
                </h2>
                <p className="text-xs text-blue-100 leading-relaxed max-w-xl">
                  Free students can browse relevant courses and availability. Pro unlocks the verified question
                  groups, year-by-year appearances, and source papers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/premium?reason=repeats')}
                className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-4 py-2.5 shadow-sm transition-colors"
              >
                <Crown className="w-4 h-4" />
                Upgrade to Pro
              </button>
            </div>
          </div>
        )}

        {!resolvedDeptId && !profileLoading && (
          <div className="rounded-2xl border border-border bg-card p-5">
            <h3 className="text-sm font-extrabold text-foreground">Set your department to personalise this</h3>
            <p className="mt-1 text-xs text-secondary leading-relaxed">
              PaperStack uses your profile to show the courses that actually belong to your department, level and option.
            </p>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-xs font-extrabold"
            >
              Open profile
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {!mayOpenSelected && (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="flex-1 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search a course code or title"
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium outline-none focus:border-teal-600"
                />
              </label>
              <button
                type="button"
                onClick={() => setIncludeAllLevels((value) => !value)}
                className={`h-11 px-4 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                  includeAllLevels
                    ? 'bg-teal-800 text-white border-teal-800'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Filter className="w-4 h-4" />
                {includeAllLevels ? 'All levels' : profile?.level || 'My level'}
              </button>
            </div>

            {!usingSample && realCards.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Courses', value: String(realCards.length) },
                  { label: 'Groups', value: String(totalGroups) },
                  { label: 'Exact', value: String(realCards.reduce((sum, card) => sum + card.exactCount, 0)) },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-3">
                    <div className="text-lg font-extrabold text-slate-900 dark:text-white">{stat.value}</div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-secondary">{stat.label}</div>
                  </div>
                ))}
              </div>
            )}

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : visibleCards.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 px-6 py-16 text-center">
                <BookOpen className="w-10 h-10 mx-auto text-secondary/40 mb-3" />
                <h3 className="text-sm font-extrabold text-foreground">No verified repeats for this view yet</h3>
                <p className="mt-2 text-xs text-secondary leading-relaxed max-w-sm mx-auto">
                  Courses only appear here after an admin reviews and publishes repeated-question groups. Empty courses stay out of the list on purpose.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleCards.map((card) => (
                  <button
                    key={card.courseId}
                    type="button"
                    onClick={() => openCourse(card)}
                    className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-teal-600/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                            {card.courseCode}
                          </h3>
                          {card.isSample && (
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                              Sample
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-secondary mt-0.5 truncate">
                          {card.courseTitle || 'Repeated questions for this course'}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-secondary shrink-0 mt-1" />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 px-2.5 py-1">
                        {formatGroupCount(card.publishedGroupCount)}
                      </span>
                      {card.exactCount > 0 && (
                        <span className="text-[11px] font-bold rounded-full bg-emerald-50 text-emerald-800 px-2.5 py-1">
                          {card.exactCount} exact
                        </span>
                      )}
                      {card.nearCount > 0 && (
                        <span className="text-[11px] font-bold rounded-full bg-amber-50 text-amber-800 px-2.5 py-1">
                          {card.nearCount} near
                        </span>
                      )}
                      {card.level && (
                        <span className="text-[11px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-1">
                          {card.level}
                        </span>
                      )}
                    </div>
                    {card.years.length > 0 && (
                      <p className="mt-2 text-[11px] font-semibold text-secondary">
                        Appeared in {card.years.join(' · ')}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {mayOpenSelected && selectedCard && (
          <CourseRepeatView
            card={selectedCard}
            groups={filteredGroups}
            loading={Boolean(canLoadLiveGroups && groupsLoading)}
            isPremium={isPremium}
            classificationFilter={classificationFilter}
            yearFilter={yearFilter}
            semesterFilter={semesterFilter}
            yearOptions={yearOptions}
            semesterOptions={semesterOptions}
            expandedGroupId={expandedGroupId}
            onClassificationFilter={setClassificationFilter}
            onYearFilter={setYearFilter}
            onSemesterFilter={setSemesterFilter}
            onToggleGroup={(id) => setExpandedGroupId((current) => (current === id ? null : id))}
            onUpgrade={() => navigate('/premium?reason=repeats')}
            onOpenPaper={(paperId, pageNumber) => {
              const path = paperViewerPath(paperId, pageNumber);
              if (!isPremium) {
                navigate('/premium?reason=repeats');
                return;
              }
              if (path && !paperId.startsWith('sample')) navigate(path);
            }}
          />
        )}
      </main>
    </div>
  );
}

function CourseRepeatView({
  card,
  groups,
  loading,
  isPremium,
  classificationFilter,
  yearFilter,
  semesterFilter,
  yearOptions,
  semesterOptions,
  expandedGroupId,
  onClassificationFilter,
  onYearFilter,
  onSemesterFilter,
  onToggleGroup,
  onUpgrade,
  onOpenPaper,
}: {
  card: CourseRepeatCard;
  groups: RepeatedQuestionGroup[];
  loading: boolean;
  isPremium: boolean;
  classificationFilter: 'all' | RepeatClassification;
  yearFilter: string;
  semesterFilter: string;
  yearOptions: string[];
  semesterOptions: string[];
  expandedGroupId: string | null;
  onClassificationFilter: (value: 'all' | RepeatClassification) => void;
  onYearFilter: (value: string) => void;
  onSemesterFilter: (value: string) => void;
  onToggleGroup: (id: string) => void;
  onUpgrade: () => void;
  onOpenPaper: (paperId: string, pageNumber?: number | null) => void;
}) {
  const previewOnly = !isPremium;
  const visibleGroups = previewOnly ? groups.slice(0, 1) : groups;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700 dark:text-teal-300">
              {card.level || 'Course'}
              {card.semester ? ` · ${card.semester} semester` : ''}
            </p>
            <h2 className="text-lg font-extrabold text-foreground mt-1">{card.courseTitle || card.courseCode}</h2>
          </div>
          <div className="text-right">
            <div className="text-xl font-extrabold text-foreground">{card.publishedGroupCount}</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-secondary">Groups</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {card.years.map((year) => (
            <span key={year} className="text-[11px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
              {year}
            </span>
          ))}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {([
          ['all', 'All'],
          ['exact', 'Exact'],
          ['near', 'Near'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onClassificationFilter(value)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
              classificationFilter === value
                ? 'bg-teal-800 text-white border-teal-800'
                : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 dark:border-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
        {yearOptions.map((year) => (
          <button
            key={year}
            type="button"
            onClick={() => onYearFilter(yearFilter === year ? 'all' : year)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
              yearFilter === year
                ? 'bg-teal-800 text-white border-teal-800'
                : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 dark:border-slate-800'
            }`}
          >
            {year}
          </button>
        ))}
        {semesterOptions.map((semester) => (
          <button
            key={semester}
            type="button"
            onClick={() => onSemesterFilter(semesterFilter === semester ? 'all' : semester)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
              semesterFilter === semester
                ? 'bg-teal-800 text-white border-teal-800'
                : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 dark:border-slate-800'
            }`}
          >
            {semester}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-secondary">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-14 text-center">
          <Layers className="w-10 h-10 mx-auto text-secondary/40 mb-3" />
          <h3 className="text-sm font-extrabold">No groups match these filters</h3>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map((group) => {
            const styles = classificationStyles(group.classification);
            const expanded = expandedGroupId === group.id;
            return (
              <article key={group.id} className={`rounded-2xl border overflow-hidden ${styles.card}`}>
                <div className="flex">
                  <div className={`w-1.5 ${styles.bar}`} />
                  <div className="flex-1 p-4">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <span className={`text-[10px] font-extrabold uppercase tracking-widest px-2 py-1 rounded-full ${styles.badge}`}>
                        {styles.label}
                      </span>
                      <span className="text-[11px] font-bold text-secondary">
                        {formatAppearanceCount(group.appearanceCount)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap">
                      {previewOnly ? `${group.canonicalText.slice(0, 220)}${group.canonicalText.length > 220 ? '…' : ''}` : group.canonicalText}
                    </p>
                    {group.years.length > 0 && (
                      <p className="mt-2 text-[11px] font-semibold text-secondary">
                        {group.years.join(' · ')}
                        {group.semesters.length ? ` · ${group.semesters.join(', ')}` : ''}
                      </p>
                    )}
                    {group.appearances.length > 0 && (
                      <button
                        type="button"
                        onClick={() => (previewOnly ? onUpgrade() : onToggleGroup(group.id))}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-teal-800 dark:text-teal-300"
                      >
                        {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        {previewOnly ? 'Unlock source papers' : expanded ? 'Hide appearances' : 'Inspect appearances'}
                      </button>
                    )}
                    {expanded && !previewOnly && (
                      <div className="mt-3 space-y-2">
                        {group.appearances.map((appearance, index) => (
                          <div
                            key={`${appearance.paperId}-${index}`}
                            className="rounded-xl bg-white/70 dark:bg-slate-950/40 border border-white/60 dark:border-slate-800 p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-foreground">
                                  {appearance.academicYear || 'Unknown year'}
                                  {appearance.semester ? ` · ${appearance.semester}` : ''}
                                  {appearance.examType ? ` · ${appearance.examType}` : ''}
                                </p>
                                <p className="text-[11px] font-medium text-secondary mt-0.5">
                                  {appearance.questionNumber ? `${appearance.questionNumber}` : 'Question'}
                                  {appearance.pageNumber ? ` · p.${appearance.pageNumber}` : ''}
                                  {appearance.paperTitle ? ` · ${appearance.paperTitle}` : ''}
                                </p>
                                {appearance.questionText && appearance.questionText !== group.canonicalText && (
                                  <p className="mt-2 text-xs text-secondary leading-relaxed">{appearance.questionText}</p>
                                )}
                              </div>
                              {appearance.paperId && !appearance.paperId.startsWith('sample') && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPaper(appearance.paperId, appearance.pageNumber)}
                                  className="shrink-0 inline-flex items-center gap-1 text-[11px] font-extrabold text-teal-800"
                                >
                                  Open
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {previewOnly && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-4">
          <p className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
            {Math.max(card.publishedGroupCount - 1, 0)} more verified {card.publishedGroupCount - 1 === 1 ? 'group stays' : 'groups stay'} behind Pro
          </p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
            Unlock every appearance, original wording, exam type, question number and source paper for this course.
          </p>
          <button
            type="button"
            onClick={onUpgrade}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-4 py-2.5"
          >
            <Crown className="w-4 h-4" />
            Get Pro access
          </button>
        </div>
      )}
    </div>
  );
}
