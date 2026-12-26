import { StackyArt } from './StackyArt';
import { PaperThumbnail } from './PaperThumbnail';
import { CourseRowSkeletonList, SkeletonReveal } from './LoadingSkeleton';
import { usesAndroidNavigation } from '@/native/platform';
import { StudentHeader } from './StudentHeader';
import { useMemo, useState } from 'react';
import { Bookmark, Search, ChevronRight, X, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { useUserProfile, useBookmarkedCourses, toggleBookmark, Course, useCourseThumbnails, useDownloadedPapers, removePaperDownload } from '@/hooks/useData';
import { removeOfflinePaper } from '@/lib/indexedDB';
import { toast } from '@/lib/toast';
import "./library.css";

export function Library() {
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const { courses, loading } = useBookmarkedCourses(user?.uid);
  const { papers: downloadedPapers, loading: downloadsLoading } = useDownloadedPapers(user?.uid);

  // Fetch real thumbnails for bookmarked courses
  const courseIds = useMemo(() => courses.map(c => c.id), [courses]);
  const { thumbnails } = useCourseThumbnails(courseIds, user);

  const navigate = useNavigate();

  const handleRemoveBookmark = async (courseId: string) => {
    if (user?.uid) {
      await toggleBookmark(user.uid, courseId, true); // true = currently bookmarked, so remove
    }
  };

  const handleOpenCourse = (course: Course) => {
    navigate(`/course/${course.id}/papers`);
  };

  const handleDeleteDownload = async (paperId: string) => {
    if (!user?.uid) return;
    if (!confirm('Remove this paper from your downloads?')) return;

    try {
      await removeOfflinePaper(paperId);
      await removePaperDownload(user.uid, paperId);
    } catch (err) {
      console.error('Failed to delete downloaded paper:', err);
      toast.error('Could not remove that download.');
    }
  };

  const formatShortPaperCount = (count?: number) => {
    const safeCount = count || 0;
    if (safeCount <= 0) return 'Open';
    return `${safeCount} ${safeCount === 1 ? 'paper' : 'papers'}`;
  };

  const formatShortSemester = (semester?: string) => {
    if (!semester) return null;
    const clean = semester.trim().toLowerCase();
    if (clean === 'first' || clean === '1st') return '1st Sem';
    if (clean === 'second' || clean === '2nd') return '2nd Sem';
    return semester;
  };

  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase().replace(/\s+/g, '');
  const matches = (...fields: (string | undefined)[]) =>
    fields.some(field => field?.toLowerCase().replace(/\s+/g, '').includes(term));
  const papers = term ? downloadedPapers.filter(p => matches(p.code, p.title, p.year, p.semester)) : downloadedPapers;
  const saved = term ? courses.filter(c => matches(c.code, c.title, c.semester)) : courses;
  const noResults = term && !loading && !downloadsLoading && !papers.length && !saved.length;

  return (
    <div className="min-h-screen ps-screen ps-library text-foreground" data-android={usesAndroidNavigation()}>
      <StudentHeader title="Library" />
      <div className="mx-auto max-w-2xl px-[18px] pt-3 pb-10">
        <div className="library-search flex items-center gap-3 pl-4 pr-1">
          <Search size={20} aria-hidden />
          <input type="search" className="flex-1 min-w-0 h-12 text-base bg-transparent outline-none"
            aria-label="Search library" placeholder="Search courses or codes"
            value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button aria-label="Clear search" className="grid size-12 place-items-center" onClick={() => setQuery('')}><X size={18} /></button>}
        </div>
        {noResults && <p role="status" className="py-8 text-center ps-reveal"><StackyArt scene="search" pro={!!profile?.isPremium} size={112}/>No matches in your library.</p>}

        {(downloadsLoading || papers.length > 0 || !term) && (
          <section aria-label="Downloads">
            <div className="library-heading">
              <h2>Downloads</h2>
              {!downloadsLoading && papers.length > 0 && (
                <span className="library-count">{papers.length}</span>
              )}
            </div>
            <SkeletonReveal
              loading={downloadsLoading}
              skeleton={<CourseRowSkeletonList count={3} showAction className="library-skel-card" />}
              label="Loading downloads"
            >
              <div className={`library-group${!term && papers.length > 0 ? ' library-group-scroll' : ''}`}>
                {!papers.length ? (
                  <button className="library-empty" onClick={() => navigate('/explore')}>
                    <StackyArt scene="read" size={78} pro={!!profile?.isPremium} />
                    <span className="flex-1"><strong>No downloads yet</strong><small>Open a paper and tap Download.</small></span>
                    <ChevronRight size={18} className="library-empty-arrow" />
                  </button>
                ) : papers.map((paper, index) => {
                  const pillText = [paper.year, formatShortSemester(paper.semester)].filter(Boolean).join(' · ') || 'Offline';
                  const displayTitle = paper.code && paper.title && paper.title.trim().toUpperCase() !== paper.code.trim().toUpperCase()
                    ? paper.title
                    : paper.title || 'Past question paper';
                  const subCaption = [paper.type, 'Saved offline'].filter(Boolean).join(' · ');

                  return (
                    <div className="library-row" key={paper.id}>
                      <button className="library-open" onClick={() => navigate(`/view-paper/${paper.id}`, { state: { paper } })}>
                        <span className="library-doc" data-color={index % 4}>
                          <PaperThumbnail
                            src={paper.thumbnailUrl}
                            className="library-thumb-img"
                            fallback={<i />}
                          />
                        </span>
                        <span className="library-row-body">
                          <span className="library-row-top">
                            <b>{paper.code || paper.title}</b>
                            <span className="library-row-pill">{pillText}</span>
                          </span>
                          <span className="library-row-title">{displayTitle}</span>
                          <small className="library-row-sub">{subCaption}</small>
                        </span>
                      </button>
                      <button
                        className="library-action library-action-danger"
                        aria-label={`Delete download for ${paper.code} ${paper.year}`}
                        onClick={() => void handleDeleteDownload(paper.id)}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </SkeletonReveal>
          </section>
        )}

        {(loading || saved.length > 0 || !term) && (
          <section aria-label="Saved courses">
            <div className="library-heading">
              <h2>Saved courses</h2>
              {!loading && saved.length > 0 && (
                <span className="library-count">{saved.length}</span>
              )}
            </div>
            <SkeletonReveal
              loading={loading}
              skeleton={<CourseRowSkeletonList count={3} showAction className="library-skel-card" />}
              label="Loading saved courses"
            >
              <div className={`library-group${!term && saved.length > 0 ? ' library-group-scroll' : ''}`}>
                {!saved.length ? (
                  <button className="library-empty" onClick={() => navigate('/explore')}>
                    <StackyArt scene="books" size={78} pro={!!profile?.isPremium} />
                    <span className="flex-1"><strong>No saved courses yet</strong><small>Explore courses and bookmark your favourites.</small></span>
                    <ChevronRight size={18} className="library-empty-arrow" />
                  </button>
                ) : saved.map((course, index) => {
                  const countVal = course.paperCount ?? course.papers;
                  const metaLine = [course.level, formatShortPaperCount(countVal)].filter(Boolean).join(' · ');
                  const subCaption = [formatShortSemester(course.semester), course.lecturer?.trim()].filter(Boolean).join(' · ') || null;

                  return (
                    <div className="library-row" key={course.id}>
                      <button className="library-open" onClick={() => handleOpenCourse(course)}>
                        <span className="library-doc" data-color={index % 4}>
                          <PaperThumbnail
                            src={thumbnails[course.id]}
                            className="library-thumb-img"
                            fallback={<i />}
                          />
                        </span>
                        <span className="library-row-body">
                          <span className="library-row-top">
                            <b>{course.code}</b>
                            {metaLine && <span className="library-row-pill">{metaLine}</span>}
                          </span>
                          <span className="library-row-title">{course.title}</span>
                          {subCaption && <small className="library-row-sub">{subCaption}</small>}
                        </span>
                      </button>
                      <button
                        className="library-action"
                        aria-label={`Remove bookmark for ${course.code}`}
                        onClick={() => void handleRemoveBookmark(course.id)}
                      >
                        <Bookmark size={17} fill="currentColor" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </SkeletonReveal>
          </section>
        )}
      </div>
    </div>
  );
}
