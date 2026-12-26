import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { catalog } from './catalog';
import { WHATSAPP_URL } from '@/lib/siteConfig';
import type { CatalogCourse } from './types';

function featuredCourses(): CatalogCourse[] {
  const withPapers: CatalogCourse[] = [];
  for (const school of catalog.schools) {
    if (school.comingSoon) continue;
    for (const course of school.courses) {
      if (course.paperCount > 0) withPapers.push(course);
    }
    for (const department of school.departments) {
      for (const course of department.courses) {
        if (course.paperCount > 0) withPapers.push(course);
      }
    }
  }
  const seen = new Set<string>();
  return withPapers
    .sort((a, b) => b.paperCount - a.paperCount || a.code.localeCompare(b.code))
    .filter((course) => {
      if (seen.has(course.code)) return false;
      seen.add(course.code);
      return true;
    })
    .slice(0, 4);
}

export function BrowseCatalog({ onFindCourse }: { onFindCourse?: () => void }) {
  const [selectedSchool, setSelectedSchool] = useState<'unn' | 'yabatech'>('unn');
  const [showAllDeptsMobile, setShowAllDeptsMobile] = useState(false);

  const unn = catalog.schools.find((s) => s.slug === 'unn');
  const yabatech = catalog.schools.find((s) => s.slug === 'yabatech');
  const featured = featuredCourses();

  const sortedDepts = [...(unn?.departments || [])].sort(
    (a, b) => b.courses.length - a.courses.length
  );
  const maxDeptCourses = Math.max(1, sortedDepts[0]?.courses.length || 151);

  return (
    <section
      id="schools"
      className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-[#F8FAFC] border-b border-slate-200/80"
    >
      <div className="max-w-[1400px] mx-auto">
        {/* Header split */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-2.5">
              SCHOOLS
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08]">
              Find your{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                school.
              </span>
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-600 max-w-sm leading-relaxed">
            Pick your school and department, then your course code. More schools are on the way.
          </p>
        </div>

        {/* School Filter Pills */}
        <div className="flex flex-wrap items-center gap-2.5 mb-7">
          <button
            type="button"
            onClick={() => setSelectedSchool('unn')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              selectedSchool === 'unn'
                ? 'bg-[#0A2540] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>UNN (Epe Campus)</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedSchool('yabatech')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              selectedSchool === 'yabatech'
                ? 'bg-[#0A2540] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <span>YABATECH (Epe Campus)</span>
            <span className="font-['JetBrains_Mono',monospace] text-[9px] uppercase tracking-wider opacity-70">
              COMING SOON
            </span>
          </button>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Main UNN (Epe Campus) Card */}
          <div
            className={`lg:col-span-7 rounded-[1.75rem] border bg-white p-6 sm:p-8 shadow-[0_18px_46px_-28px_rgba(10,37,64,0.16)] transition-opacity ${
              selectedSchool === 'yabatech' ? 'border-slate-200 opacity-75' : 'border-slate-200/95'
            }`}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <span className="inline-flex items-center rounded-full bg-[#0A2540] px-3 py-1 font-['JetBrains_Mono',monospace] text-[11px] font-bold text-white">
                UNN (Epe Campus)
              </span>
              <a
                href="/unn"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline"
              >
                <span>Open directory</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl sm:text-[1.65rem] font-extrabold text-[#0A2540] tracking-tight mb-1.5">
              {unn?.name || 'University of Nigeria, Nsukka'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {unn?.summary ||
                'B.Sc. (Ed.) programmes and General Studies past questions, listed by course code.'}
            </p>

            <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-3.5">
              COURSE CODES PER DEPARTMENT
            </div>

            <div className="space-y-2.5">
              {sortedDepts.map((dept, idx) => {
                const hiddenOnMobile = !showAllDeptsMobile && idx >= 5;
                const pct = Math.max(18, Math.round((dept.courses.length / maxDeptCourses) * 100));
                return (
                  <a
                    key={dept.slug}
                    href={dept.path}
                    className={`group items-center gap-3 py-0.5 hover:text-[#4F46E5] transition-colors ${
                      hiddenOnMobile ? 'hidden lg:grid' : 'grid'
                    } grid-cols-[minmax(0,1.4fr)_minmax(72px,0.9fr)_36px]`}
                  >
                    <span className="text-xs sm:text-sm font-medium text-[#0A2540] group-hover:text-[#4F46E5] truncate">
                      {dept.name}
                    </span>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4F46E5] group-hover:bg-[#4338CA] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-['JetBrains_Mono',monospace] text-xs text-slate-500 text-right">
                      {dept.courses.length}
                    </span>
                  </a>
                );
              })}
            </div>

            {sortedDepts.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllDeptsMobile((prev) => !prev)}
                className="lg:hidden mt-4 text-xs font-bold text-[#4F46E5] hover:underline"
              >
                {showAllDeptsMobile ? 'Show fewer departments' : 'See all departments'}
              </button>
            )}

            {/* General Studies strip on Desktop */}
            {unn && unn.courses.length > 0 && (
              <div className="hidden lg:block mt-6 pt-5 border-t border-slate-100">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-2">
                  GENERAL STUDIES
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-['JetBrains_Mono',monospace] text-xs text-[#0A2540]">
                  {unn.courses.slice(0, 10).map((course, idx) => (
                    <span key={course.path} className="inline-flex items-center gap-2">
                      {idx > 0 && <span className="text-slate-300">·</span>}
                      <a href={course.path} className="hover:text-[#4F46E5] hover:underline">
                        {idx === 0 ? course.code : course.code.replace(/^GSP\s+/i, '')}
                      </a>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column Stack */}
          <div className="lg:col-span-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* YABATECH (Epe Campus) Coming Soon Card */}
              <div
                className={`rounded-3xl border bg-white p-5 sm:p-6 transition-all ${
                  selectedSchool === 'yabatech'
                    ? 'border-[#4F46E5] shadow-md'
                    : 'border-slate-200/90'
                }`}
              >
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 font-['JetBrains_Mono',monospace] text-[10px] font-bold text-slate-500 mb-3">
                  YABATECH (Epe Campus) · Coming soon
                </span>
                <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-base font-extrabold text-[#0A2540] leading-snug mb-1.5">
                  {yabatech?.name || 'Yaba College of Technology'}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  ND and HND past questions are on the way.
                </p>
              </div>

              {/* Request School WhatsApp Card */}
              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-base font-extrabold text-[#0A2540] leading-snug mb-1.5">
                    Your school is not here?
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mb-4">
                    Tell us on WhatsApp which school you want next.
                  </p>
                </div>
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-full bg-[#14532D] hover:bg-[#166534] text-white px-4 py-2.5 text-xs font-bold transition-colors text-center"
                >
                  Chat with us on WhatsApp
                </a>
              </div>
            </div>

            {/* A Few Papers to Start With */}
            {featured.length > 0 && (
              <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 pb-3 mb-2 border-b border-slate-100">
                  A FEW PAPERS TO START WITH
                </div>
                <div className="divide-y divide-slate-100">
                  {featured.map((course) => (
                    <a
                      key={course.path}
                      href={course.path}
                      className="group flex items-center justify-between gap-3 py-3 hover:text-[#4F46E5] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[11px] font-bold text-[#0A2540] shrink-0">
                          {course.code}
                        </span>
                        <span className="text-xs sm:text-sm font-medium text-[#0A2540] group-hover:text-[#4F46E5] truncate">
                          {course.title}
                        </span>
                      </div>
                      <span className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-500 shrink-0">
                        {course.paperCount} {course.paperCount === 1 ? 'paper' : 'papers'}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom CTAs */}
        <div className="mt-8 flex flex-wrap items-center gap-5">
          {onFindCourse ? (
            <button
              type="button"
              onClick={onFindCourse}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white px-5 py-3 text-sm font-bold transition-colors shadow-[0_12px_26px_-10px_rgba(79,70,229,0.55)] cursor-pointer"
            >
              <span>Find my course</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
          ) : (
            <a
              href="/unn"
              className="inline-flex items-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white px-5 py-3 text-sm font-bold transition-colors shadow-[0_12px_26px_-10px_rgba(79,70,229,0.55)]"
            >
              <span>Find my course</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </a>
          )}
          <a
            href="/schools"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#4F46E5] hover:underline"
          >
            <span>See every school</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
