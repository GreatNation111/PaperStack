import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Search } from 'lucide-react';
import { catalog } from '@/public/catalog';
import { WHATSAPP_URL } from '@/lib/siteConfig';

interface SearchCourseItem {
  code: string;
  normalizedCode: string;
  title: string;
  departmentName: string;
  paperCount: number;
  path: string;
  schoolSlug: string;
}

function buildSearchIndex(): SearchCourseItem[] {
  const byKey = new Map<string, SearchCourseItem>();
  for (const school of catalog.schools) {
    if (school.comingSoon || !school.path) continue;
    for (const course of school.courses) {
      const key = `${school.slug}:${course.code.toLowerCase()}:gs`;
      byKey.set(key, {
        code: course.code,
        normalizedCode: course.code.toLowerCase().replace(/\s+/g, ''),
        title: course.title,
        departmentName: 'General Studies',
        paperCount: course.paperCount,
        path: course.path,
        schoolSlug: school.slug,
      });
    }
    for (const dept of school.departments) {
      for (const course of dept.courses) {
        const key = `${school.slug}:${course.code.toLowerCase()}`;
        const existing = byKey.get(key);
        if (!existing || course.paperCount > existing.paperCount) {
          byKey.set(key, {
            code: course.code,
            normalizedCode: course.code.toLowerCase().replace(/\s+/g, ''),
            title: course.title,
            departmentName: dept.name,
            paperCount: course.paperCount,
            path: course.path,
            schoolSlug: school.slug,
          });
        }
      }
    }
  }
  return [...byKey.values()].sort((a, b) => {
    if (b.paperCount !== a.paperCount) return b.paperCount - a.paperCount;
    return a.code.localeCompare(b.code);
  });
}

const SEARCH_INDEX = buildSearchIndex();

interface LandingCourseSearchProps {
  id?: string;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLInputElement>;
}

export function LandingCourseSearch({
  id,
  placeholder = 'Course code, e.g. ITE 403',
  inputRef,
}: LandingCourseSearchProps) {
  const [school, setSchool] = useState<'all' | 'unn' | 'yabatech'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    if (school === 'yabatech') return [];
    const trimmed = query.trim().toLowerCase();
    const compact = trimmed.replace(/\s+/g, '');
    if (!trimmed) {
      return SEARCH_INDEX.filter((item) => item.paperCount > 0).slice(0, 6);
    }
    return SEARCH_INDEX.filter((item) => {
      return (
        item.code.toLowerCase().includes(trimmed) ||
        item.normalizedCode.includes(compact) ||
        item.title.toLowerCase().includes(trimmed) ||
        item.departmentName.toLowerCase().includes(trimmed)
      );
    }).slice(0, 7);
  }, [query, school]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, school]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const navigateTo = (href: string) => {
    window.location.assign(href);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (school === 'yabatech') {
      setFeedback('YABATECH (Epe Campus) past questions are on the way. Request your department on WhatsApp.');
      return;
    }

    const trimmed = query.trim();
    if (!trimmed) {
      navigateTo(school === 'unn' ? '/unn' : '/schools');
      return;
    }

    const exact = results.find(
      (item) => item.normalizedCode === trimmed.toLowerCase().replace(/\s+/g, '')
    );
    const picked = exact || results[activeIndex] || results[0];
    if (picked) {
      navigateTo(picked.path);
      return;
    }

    setFeedback(`No course matched "${trimmed}" yet.`);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div id={id} ref={containerRef} className="relative w-full">
      <form
        onSubmit={handleSubmit}
        className="w-full rounded-[1.35rem] sm:rounded-2xl border border-slate-200/95 bg-white p-2.5 sm:p-2 shadow-[0_14px_34px_-16px_rgba(10,37,64,0.18)]"
      >
        {/* Mobile stacked layout / Desktop inline row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-0">
          {/* School selector */}
          <div className="relative flex items-center justify-between sm:justify-start px-2.5 sm:px-3 py-2 sm:py-0 border-b sm:border-b-0 sm:border-r border-slate-200/80 sm:min-w-[168px] shrink-0">
            <span className="sm:hidden font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 mr-3 shrink-0">
              SCHOOL
            </span>
            <select
              aria-label="Choose your school"
              value={school}
              onChange={(e) => {
                const next = e.target.value as 'all' | 'unn' | 'yabatech';
                setSchool(next);
                setFeedback(null);
              }}
              className="w-full appearance-none bg-transparent pr-6 text-sm font-semibold text-[#0A2540] outline-none cursor-pointer"
            >
              <option value="all">Choose your school</option>
              <option value="unn">UNN (Epe Campus) · Live</option>
              <option value="yabatech">YABATECH (Epe Campus) · Soon</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-400" />
          </div>

          {/* Course code input */}
          <div className="relative flex-1 flex items-center px-2.5 sm:px-3.5 py-2 sm:py-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 shrink-0 mr-2.5" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
                setFeedback(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              autoComplete="off"
              aria-label="Search course code"
              className="w-full bg-transparent text-sm text-[#0A2540] placeholder:text-slate-400 placeholder:font-['JetBrains_Mono',monospace] outline-none min-w-0"
            />
          </div>

          {/* Submit CTA */}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white px-5 py-3 sm:py-3 text-sm font-bold transition-colors shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] shrink-0 cursor-pointer"
          >
            <span>Find my course</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
      </form>

      {/* Live Autocomplete Dropdown */}
      {open && school !== 'yabatech' && results.length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-2 z-40 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_24px_50px_-16px_rgba(10,37,64,0.22)] max-h-72 overflow-y-auto"
        >
          <div className="px-3 py-1.5 font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>{query.trim() ? 'Matching courses · UNN (Epe Campus)' : 'Popular courses on file'}</span>
            <span>{results.length} shown</span>
          </div>
          {results.map((item, idx) => (
            <a
              key={`${item.path}-${idx}`}
              href={item.path}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                idx === activeIndex ? 'bg-indigo-50/90' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-['JetBrains_Mono',monospace] text-xs font-bold text-[#0A2540] shrink-0">
                  {item.code}
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#0A2540] truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{item.departmentName}</div>
                </div>
              </div>
              <span className="font-['JetBrains_Mono',monospace] text-[11px] font-semibold text-slate-500 shrink-0">
                {item.paperCount > 0
                  ? `${item.paperCount} ${item.paperCount === 1 ? 'paper' : 'papers'}`
                  : 'Outline'}
              </span>
            </a>
          ))}
        </div>
      )}

      {/* Inline helpful feedback if YABATECH (Epe Campus) or unmatched code */}
      {feedback && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2 text-xs text-[#0A2540]">
          <span>{feedback}</span>
          <div className="flex items-center gap-3 font-bold">
            <a href="/unn" className="text-[#4F46E5] hover:underline">
              Browse UNN (Epe Campus) →
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-700 hover:underline"
            >
              Request on WhatsApp
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
