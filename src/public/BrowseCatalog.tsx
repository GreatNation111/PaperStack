import { ArrowUpRight } from 'lucide-react';
import { catalog } from './catalog';
import type { CatalogCourse, CatalogSchool } from './types';

export function BrowseCatalog() {
  const featured = featuredCourses();
  const schools = [...catalog.schools].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)));

  return (
    <section id="browse" className="py-20 sm:py-28 px-4 sm:px-6 bg-[#F8FAFC] border-y border-slate-200/80">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              University Directory
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-5xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] break-words">
              Find past questions for your school
            </h2>
          </div>
          <p className="text-base sm:text-lg text-slate-600 max-w-md leading-relaxed">
            Pick your school, open your department or General Studies course code, check which sessions are on file, and read the full paper free.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 mb-5">
          {schools.map((school) =>
            school.comingSoon || !school.path ? (
              <ComingSoonCard key={school.id} school={school} />
            ) : (
              <a
                key={school.id}
                href={school.path}
                className="group relative rounded-[2rem] border border-slate-200 bg-white p-7 sm:p-9 hover:border-[#4F46E5] transition-all shadow-[0_16px_40px_-24px_rgba(10,37,64,0.16)] min-w-0 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <span className="inline-flex items-center rounded-full bg-[#0A2540] px-3 py-1 font-['JetBrains_Mono',monospace] text-xs font-bold text-white">
                      {school.shortName}
                    </span>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-[#0A2540] group-hover:bg-[#4F46E5] group-hover:border-[#4F46E5] group-hover:text-white transition-colors">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl sm:text-3xl font-extrabold text-[#0A2540] tracking-tight mb-3 break-words">
                    {school.name}
                  </h3>
                  <p className="text-slate-600 leading-relaxed">{school.summary}</p>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0A2540]">
                  <span>
                    {school.departments.length} B.Sc. (Ed.) Departments · {school.courses.length} General Studies Codes
                  </span>
                  <span className="text-[#4F46E5] group-hover:underline">Open directory →</span>
                </div>
              </a>
            )
          )}
        </div>

        <p className="text-sm font-medium text-slate-500 mb-12">More schools coming soon.</p>

        {featured.length > 0 && (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-100">
              <div>
                <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl font-extrabold text-[#0A2540]">
                  A few papers to start with
                </h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  Direct course-code archives with published past examination papers
                </p>
              </div>
              <a
                href="/schools"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A2540] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F46E5] transition-colors self-start sm:self-auto"
              >
                See every school <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((course) => (
                <li key={course.path} className="min-w-0">
                  <a
                    href={course.path}
                    className="group flex flex-col justify-between h-full rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 hover:border-[#4F46E5]/50 hover:bg-white transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold text-[#4F46E5] bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-md">
                        {course.code}
                      </span>
                      <span className="font-['JetBrains_Mono',monospace] text-[11px] font-semibold text-slate-500">
                        {course.paperCount} {course.paperCount === 1 ? 'paper' : 'papers'}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-[#0A2540] group-hover:text-[#4F46E5] break-words leading-snug transition-colors">
                      {course.code}: {course.title}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function ComingSoonCard({ school }: { school: CatalogSchool }) {
  return (
    <article className="rounded-[2rem] border border-dashed border-slate-300 bg-white/75 p-7 sm:p-9 min-w-0 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-3 mb-4">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-['JetBrains_Mono',monospace] text-xs font-bold text-slate-500">
            {school.shortName} · Coming soon
          </span>
        </div>
        <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl sm:text-3xl font-extrabold text-[#0A2540] tracking-tight mb-3 break-words">
          {school.name}
        </h3>
        <p className="text-slate-600 leading-relaxed">{school.summary}</p>
      </div>
      <div className="mt-6 pt-5 border-t border-slate-200/70 text-xs font-semibold text-slate-500">
        Departmental ND &amp; HND past paper verification in progress
      </div>
    </article>
  );
}

function featuredCourses(): CatalogCourse[] {
  const courses: CatalogCourse[] = [];
  for (const school of catalog.schools) {
    if (school.comingSoon) continue;
    for (const course of school.courses) {
      if (course.paperCount > 0) courses.push(course);
    }
    for (const department of school.departments) {
      for (const course of department.courses) {
        if (course.paperCount > 0) courses.push(course);
      }
    }
  }
  const seen = new Set<string>();
  return courses
    .sort((a, b) => b.paperCount - a.paperCount || a.code.localeCompare(b.code))
    .filter((course) => {
      if (seen.has(course.code)) return false;
      seen.add(course.code);
      return true;
    })
    .slice(0, 6);
}
