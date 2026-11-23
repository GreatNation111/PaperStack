import { catalog } from './catalog';
import type { CatalogCourse, CatalogSchool } from './types';

const linkClass = 'font-semibold text-[#4F46E5] hover:text-[#0A2540] underline-offset-2 hover:underline break-words';

export function BrowseCatalog() {
  const featured = featuredCourses();
  const schools = [...catalog.schools].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)));

  return (
    <section id="browse" className="py-16 sm:py-24 px-4 sm:px-6 bg-[#F8FAFC] border-t border-slate-100">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-3xl mb-10 sm:mb-12">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#4F46E5] mb-3">Schools</p>
          <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-4 break-words">
            Find past questions for your school
          </h2>
          <p className="text-lg text-[#475569] leading-relaxed">
            Pick your school, then a department or course code. See which years we have, and open the full paper when you are ready to revise.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 mb-4">
          {schools.map((school) =>
            school.comingSoon || !school.path ? (
              <ComingSoonCard key={school.id} school={school} />
            ) : (
              <a
                key={school.id}
                href={school.path}
                className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 hover:border-[#4F46E5]/40 hover:shadow-lg transition-all min-w-0"
              >
                <p className="text-sm font-bold text-[#4F46E5] mb-2">{school.shortName}</p>
                <h3 className="text-2xl font-extrabold text-[#0A2540] mb-3 break-words">{school.name}</h3>
                <p className="text-[#475569] leading-relaxed">{school.summary}</p>
              </a>
            )
          )}
        </div>
        <p className="text-sm text-[#64748B] mb-10">More schools coming soon.</p>

        {featured.length > 0 && (
          <div className="mb-8">
            <h3 className="text-xl font-extrabold text-[#0A2540] mb-4">A few papers to start with</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {featured.map((course) => (
                <li key={course.path} className="min-w-0">
                  <a href={course.path} className={linkClass}>
                    {course.code}: {course.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <a href="/schools" className="inline-flex font-bold text-[#4F46E5] hover:text-[#0A2540]">
          See every school
        </a>
      </div>
    </section>
  );
}

function ComingSoonCard({ school }: { school: CatalogSchool }) {
  return (
    <article className="rounded-3xl border border-dashed border-slate-300 bg-white/70 p-6 sm:p-7 min-w-0">
      <p className="text-sm font-bold text-[#64748B] mb-2">{school.shortName} · Coming soon</p>
      <h3 className="text-2xl font-extrabold text-[#0A2540] mb-3 break-words">{school.name}</h3>
      <p className="text-[#475569] leading-relaxed">{school.summary}</p>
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
