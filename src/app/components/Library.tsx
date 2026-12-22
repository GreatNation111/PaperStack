import { StackyArt } from './StackyArt';
import { PaperThumbnail } from './PaperThumbnail';
import { usesAndroidNavigation } from '@/native/platform';
import { StudentHeader } from './StudentHeader';
import { useMemo, useState } from 'react';
import { Bookmark, FileText, Search, ChevronRight, X, Download, Trash2 } from 'lucide-react';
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
  const { thumbnails } = useCourseThumbnails(courseIds);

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
      <div className="mx-auto max-w-2xl px-[18px] pt-3">
        <div className="library-search flex items-center gap-3 pl-4 pr-1">
          <Search size={20} aria-hidden />
          <input type="search" className="flex-1 min-w-0 h-12 text-base bg-transparent outline-none"
            aria-label="Search library" placeholder="Search courses or codes"
            value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button aria-label="Clear search" className="grid size-12 place-items-center" onClick={() => setQuery('')}><X size={18} /></button>}
        </div>
        {noResults && <p role="status" className="py-8 text-center"><StackyArt scene="search" pro={!!profile?.isPremium} size={112}/>No matches in your library.</p>}

        {(downloadsLoading || papers.length > 0 || !term) && (
          <section aria-label="Downloads">
            <h2>Downloads</h2>
            <div className="library-group">
              {downloadsLoading ? <div role="status" className="p-5">Loading downloads…</div> :
                !papers.length ? (
                  <button className="library-open" onClick={() => navigate('/explore')}>
                    <StackyArt scene="read" size={78} pro={!!profile?.isPremium} />
                    <span className="flex-1"><strong>No downloads yet</strong><small>Open a paper and tap Download.</small></span>
                    <ChevronRight size={18} />
                  </button>
                ) : papers.map(paper => (
                  <div className="library-row" key={paper.id}>
                    <button className="library-open" onClick={() => navigate(`/view-paper/${paper.id}`, { state: { paper } })}>
                      <PaperThumbnail src={paper.thumbnailUrl} className="library-paper"
                        fallback={<span className="library-symbol"><Download size={21} /></span>} />
                      <span><strong>{paper.code || paper.title}</strong>
                        <small>{[paper.year, paper.semester, paper.code && paper.title !== paper.code && paper.title].filter(Boolean).join(' · ')}</small>
                      </span>
                    </button>
                    <button className="library-action" aria-label={`Delete download for ${paper.code} ${paper.year}`}
                      onClick={() => void handleDeleteDownload(paper.id)}><Trash2 size={18} /></button>
                  </div>
                ))}
            </div>
          </section>
        )}

        {(loading || saved.length > 0 || !term) && (
          <section aria-label="Saved courses">
            <h2>Saved courses</h2>
            <div className="library-group">
              {loading ? <div role="status" className="p-5">Loading courses…</div> :
                !saved.length ? (
                  <button className="library-open" onClick={() => navigate('/explore')}>
                    <StackyArt scene="books" size={78} pro={!!profile?.isPremium} />
                    <span className="flex-1"><strong>No saved courses yet</strong><small>Explore courses and bookmark your favourites.</small></span>
                    <ChevronRight size={18} />
                  </button>
                ) : saved.map(course => (
                  <div className="library-row" key={course.id}>
                    <button className="library-open" onClick={() => handleOpenCourse(course)}>
                      <PaperThumbnail src={thumbnails[course.id]} className="library-paper"
                        fallback={<span className="library-paper"><FileText size={23} /></span>} />
                      <span><strong>{course.code}</strong><small>{course.title}</small></span>
                    </button>
                    <button className="library-action" aria-label={`Remove bookmark for ${course.code}`}
                      onClick={() => void handleRemoveBookmark(course.id)}><Bookmark size={18} fill="currentColor" /></button>
                  </div>
                ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
