import { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  FileText,
  ExternalLink,
  Bookmark,
  Search,
  Loader2,
  BookOpen,
  Calendar,
  Layers,
  Sparkles,
  CheckCircle,
} from 'lucide-react';
import { useCoursePapers, useCourse, useBookmarks, toggleBookmark, recordRecentCourse, Paper } from '@/hooks/useData';
import { useAuth } from '@/app/context/AuthContext';

/**
 * CoursePapers component:
 * - If a course only has 1 paper (no extra papers), seamlessly auto-redirects
 *   straight to PastQuestionsViewer with replace: true (preserving previous 1-to-1 behavior).
 * - If a course has 2 or more papers, renders a rich, modern paper selection interface
 *   displaying all papers for that course along with their generated thumbnails,
 *   academic year badges, semesters, page counts, and study actions.
 */
export function CoursePapers() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const { papers, loading: papersLoading } = useCoursePapers(courseId);
  const { course, loading: courseLoading } = useCourse(courseId);
  const { bookmarkIds } = useBookmarks(user?.uid);

  const [searchFilter, setSearchFilter] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const courseCode = location.state?.courseCode || course?.code || papers[0]?.code || '';
  const courseTitle = location.state?.courseTitle || course?.title || '';
  const isBookmarked = courseId ? bookmarkIds.includes(courseId) : false;

  // Auto-redirect ONLY when there is exactly 1 paper (course without extra papers)
  useEffect(() => {
    if (!papersLoading && papers.length === 1) {
      navigate(`/view-paper/${papers[0].id}`, {
        replace: true, // Replaces in history so pressing back in viewer returns to the course list
        state: { paper: papers[0] },
      });
    }
  }, [papersLoading, papers, navigate]);

  // Record this course in Recently Viewed
  useEffect(() => {
    if (user?.uid && courseId) {
      recordRecentCourse(user.uid, course || courseId, papers[0]).catch(err => {
        console.warn('[CoursePapers] Could not record recent course:', err);
      });
    }
  }, [user?.uid, courseId, course, papers]);

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/explore');
    }
  };

  const handleToggleBookmark = async () => {
    if (!user || !courseId) return;
    try {
      await toggleBookmark(user.uid, courseId, isBookmarked);
    } catch (err) {
      console.error('[CoursePapers] Failed to toggle bookmark:', err);
    }
  };

  const handleOpenPaper = (paper: Paper) => {
    navigate(`/view-paper/${paper.id}`, {
      state: { paper },
    });
  };

  // Available paper types for filtering
  const availableTypes = useMemo(() => {
    const types = new Set<string>();
    papers.forEach(p => {
      if (p.type && p.type.trim()) types.add(p.type.trim());
    });
    return Array.from(types);
  }, [papers]);

  // Filtered papers based on search and type pill
  const filteredPapers = useMemo(() => {
    return papers.filter(p => {
      if (selectedType !== 'all' && (p.type || '').toLowerCase() !== selectedType.toLowerCase()) {
        return false;
      }
      if (searchFilter.trim()) {
        const query = searchFilter.toLowerCase();
        const matchTitle = (p.title || '').toLowerCase().includes(query);
        const matchYear = String(p.year || '').toLowerCase().includes(query) || (p.academicYear || '').toLowerCase().includes(query);
        const matchType = (p.type || '').toLowerCase().includes(query);
        const matchCode = (p.code || '').toLowerCase().includes(query);
        if (!matchTitle && !matchYear && !matchType && !matchCode) return false;
      }
      return true;
    });
  }, [papers, selectedType, searchFilter]);

  // Loading state (or while preparing 1-paper auto-redirect)
  if (papersLoading || (papers.length === 1 && !papersLoading)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4 px-6 text-center">
        <div className="relative flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
          <FileText className="w-6 h-6 text-primary absolute" strokeWidth={1.5} />
        </div>
        <p className="text-foreground font-semibold text-base mt-2">
          {papers.length === 1 ? `Opening ${courseCode || 'course'} paper...` : `Loading ${courseCode || 'course'} papers...`}
        </p>
        <p className="text-secondary text-xs max-w-xs">
          Preparing your past question papers and study resources
        </p>
      </div>
    );
  }

  // Empty state: no papers found
  if (papers.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-background">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-20 h-20 bg-muted/60 rounded-3xl flex items-center justify-center mx-auto mb-5 border border-border/50 shadow-inner"
        >
          <BookOpen className="w-10 h-10 text-secondary/60" strokeWidth={1.5} />
        </motion.div>
        <h3 className="text-xl font-bold text-foreground mb-2">No Papers Available Yet</h3>
        <p className="text-secondary text-sm mb-6 max-w-sm leading-relaxed">
          Past questions and papers for <span className="text-foreground font-medium">{courseCode || 'this course'}</span> haven't been uploaded yet. Check back soon!
        </p>
        <button
          onClick={handleBack}
          className="px-6 py-2.5 bg-primary text-primary-foreground rounded-full font-medium hover:opacity-90 transition-opacity shadow-sm"
        >
          Go Back
        </button>
      </div>
    );
  }

  // Multi-paper course UI (papers.length > 1)
  return (
    <div className="min-h-screen pb-24 bg-background text-foreground">
      {/* Sticky Header */}
      <div
        className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border px-6 pb-4"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top, 0px))' }}
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={handleBack}
              className="p-2 -ml-2 text-foreground hover:bg-muted rounded-full transition-colors"
              title="Go Back"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={2} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-foreground tracking-tight">{courseCode}</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                  {papers.length} Papers
                </span>
              </div>
              {courseTitle && (
                <p className="text-xs text-secondary line-clamp-1 max-w-[200px] sm:max-w-md">
                  {courseTitle}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={handleToggleBookmark}
            className={`p-2.5 rounded-full transition-all ${
              isBookmarked
                ? 'text-primary bg-primary/10 hover:bg-primary/20'
                : 'text-secondary hover:text-foreground hover:bg-muted'
            }`}
            title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Course'}
          >
            <Bookmark
              className="w-5 h-5"
              strokeWidth={2}
              fill={isBookmarked ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 pt-6">
        {/* Course Banner */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-8 relative overflow-hidden shadow-sm">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold px-2.5 py-1 bg-primary/15 text-primary rounded-lg">
                  {course?.level || 'Undergraduate'}
                </span>
                {course?.semester && (
                  <span className="text-xs font-medium px-2.5 py-1 bg-accent/15 text-accent rounded-lg">
                    {course.semester === 'First' ? '1st Semester' : `${course.semester} Semester`}
                  </span>
                )}
                {course?.academicYear && (
                  <span className="text-xs font-medium px-2.5 py-1 bg-muted text-secondary rounded-lg">
                    {course.academicYear}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
                {courseCode} {courseTitle ? `— ${courseTitle}` : 'Past Papers'}
              </h1>
              <p className="text-sm text-secondary mt-1">
                This course has {papers.length} past questions and papers. Select one below to view or study.
              </p>
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
          {/* Type filters */}
          {availableTypes.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <button
                onClick={() => setSelectedType('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 ${
                  selectedType === 'all'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-card border border-border text-secondary hover:text-foreground hover:bg-muted'
                }`}
              >
                All Papers ({papers.length})
              </button>
              {availableTypes.map(type => {
                const count = papers.filter(p => (p.type || '').toLowerCase() === type.toLowerCase()).length;
                return (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 ${
                      selectedType.toLowerCase() === type.toLowerCase()
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'bg-card border border-border text-secondary hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    {type} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick search */}
          <div className="relative sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search year or title..."
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
              className="w-full bg-card border border-border rounded-full pl-9 pr-4 py-1.5 text-xs text-foreground placeholder:text-secondary outline-none focus:border-primary transition-colors"
            />
          </div>
        </div>

        {/* Papers Grid */}
        {filteredPapers.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card/40">
            <FileText className="w-8 h-8 text-secondary/40 mx-auto mb-2" />
            <p className="text-foreground font-medium text-sm">No papers match your search</p>
            <p className="text-secondary text-xs mt-1">Try clearing your search or filter pills.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <AnimatePresence>
              {filteredPapers.map((paper, index) => {
                const hasThumb = paper.thumbnailUrl && !imgErrors[paper.id];
                const displayYear = paper.academicYear || paper.year || 'Past Question';
                const displayType = paper.type || 'Exam';

                return (
                  <motion.div
                    key={paper.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => handleOpenPaper(paper)}
                    className="bg-card border border-border rounded-2xl overflow-hidden hover:border-primary transition-all duration-200 group cursor-pointer flex flex-col hover:shadow-lg"
                  >
                    {/* Thumbnail Section */}
                    <div className="relative aspect-[4/3] bg-muted/60 overflow-hidden flex items-center justify-center border-b border-border/40">
                      {hasThumb ? (
                        <img
                          src={paper.thumbnailUrl}
                          alt={paper.title || `${paper.code} Paper`}
                          onError={() => setImgErrors(prev => ({ ...prev, [paper.id]: true }))}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        /* Modern Fallback Paper Mockup */
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center relative group-hover:scale-102 transition-transform duration-300">
                          <div className="w-16 h-20 bg-background/80 rounded-lg border border-border/60 shadow-sm flex flex-col items-center justify-center p-3 relative mb-2">
                            <FileText className="w-8 h-8 text-primary/70 mb-1" strokeWidth={1.5} />
                            <div className="w-8 h-1 bg-border rounded-full mb-1" />
                            <div className="w-5 h-1 bg-border/60 rounded-full" />
                          </div>
                          <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                            {paper.pdfUrl ? 'PDF Document' : 'Native Document'}
                          </span>
                        </div>
                      )}

                      {/* Subtle dark gradient overlay on hover */}
                      <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />

                      {/* Overlaid Badges */}
                      <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
                        <span className="px-2.5 py-1 bg-background/85 backdrop-blur-md border border-border/40 rounded-md text-[11px] font-bold text-foreground shadow-sm">
                          {displayType}
                        </span>
                      </div>

                      <div className="absolute top-3 right-3 z-10">
                        <span className="px-2.5 py-1 bg-background/85 backdrop-blur-md border border-border/40 rounded-md text-[11px] font-semibold text-primary shadow-sm">
                          {displayYear}
                        </span>
                      </div>

                      {/* Page count pill on thumbnail */}
                      {typeof paper.pageCount === 'number' && paper.pageCount > 0 && (
                        <div className="absolute bottom-3 right-3 z-10">
                          <span className="px-2 py-0.5 bg-background/90 backdrop-blur-md border border-border/40 rounded-md text-[10px] font-medium text-secondary shadow-sm flex items-center gap-1">
                            <Layers className="w-3 h-3 text-secondary" />
                            {paper.pageCount} {paper.pageCount === 1 ? 'page' : 'pages'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Paper Info & Action */}
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-foreground text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                          {paper.title || `${paper.code} ${displayType} ${displayYear}`}
                        </h3>
                        <div className="flex items-center gap-2 mt-2 text-xs text-secondary">
                          {paper.semester && (
                            <span>{paper.semester === 'First' ? '1st Sem' : `${paper.semester} Sem`}</span>
                          )}
                          {paper.semester && <span>•</span>}
                          <span>{displayYear}</span>
                        </div>
                      </div>

                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleOpenPaper(paper);
                        }}
                        className="w-full py-2 px-3 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all duration-200 mt-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Paper</span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
