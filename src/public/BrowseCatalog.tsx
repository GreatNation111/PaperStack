import { catalog } from './catalog';
import type { CatalogCourse } from './types';

const linkClass = 'font-semibold text-[#4F46E5] hover:text-[#0A2540] underline-offset-2 hover:underline';

export function BrowseCatalog() {
  const featured = featuredCourses();

  return (
    <section id="browse" className="py-24 px-6 bg-[#F8FAFC] border-t border-slate-100">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-3xl mb-12">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#4F46E5] mb-3">Nigeria</p>
          <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-4">
            Browse past questions by school and course
          </h2>
          <p className="text-lg text-[#475569] leading-relaxed">
            PaperStack Nigeria lists YABATECH departments (in affiliation with UNN) and UNN General Studies courses.
            Open a course code to see which years are available, then sign in for the full papers.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 mb-10">
          {catalog.schools.map((school) => (
            <a
              key={school.id}
              href={school.path}
              className="rounded-3xl border border-slate-200 bg-white p-7 hover:border-[#4F46E5]/40 hover:shadow-lg transition-all"
            >
              <p className="text-sm font-bold text-[#4F46E5] mb-2">{school.shortName}</p>
              <h3 className="text-2xl font-extrabold text-[#0A2540] mb-3">{school.name}</h3>
              <p className="text-[#475569] leading-relaxed">{school.summary}</p>
            </a>
          ))}
        </div>

        <div className="mb-10">
          <h3 className="text-xl font-extrabold text-[#0A2540] mb-4">YABATECH departments</h3>
          <ul className="flex flex-wrap gap-3">
            {catalog.schools
              .find((school) => school.slug === 'yabatech')
              ?.departments.map((department) => (
                <li key={department.id}>
                  <a
                    href={department.path}
                    className="inline-flex rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0A2540] hover:border-[#4F46E5] hover:text-[#4F46E5]"
                  >
                    {department.name}
                  </a>
                </li>
              ))}
          </ul>
        </div>

        <div className="mb-10">
          <h3 className="text-xl font-extrabold text-[#0A2540] mb-4">UNN GSP course codes</h3>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.schools
              .find((school) => school.slug === 'unn')
              ?.courses.map((course) => (
                <li key={course.path}>
                  <a href={course.path} className={linkClass}>
                    {course.code} past questions
                  </a>
                  <p className="text-sm text-[#64748B]">{course.title}</p>
                </li>
              ))}
          </ul>
        </div>

        {featured.length > 0 && (
          <div className="mb-8">
            <h3 className="text-xl font-extrabold text-[#0A2540] mb-4">Course codes with papers</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {featured.map((course) => (
                <li key={course.path}>
                  <a href={course.path} className="font-semibold text-[#0A2540] hover:text-[#4F46E5]">
                    {course.code}: {course.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <a href="/schools" className="inline-flex font-bold text-[#4F46E5] hover:text-[#0A2540]">
          See every school and department
        </a>
      </div>
    </section>
  );
}

function featuredCourses(): CatalogCourse[] {
  const courses: CatalogCourse[] = [];
  for (const school of catalog.schools) {
    for (const course of school.courses) {
      if (course.paperCount > 0) courses.push(course);
    }
    for (const department of school.departments) {
      for (const course of department.courses) {
        if (course.paperCount > 0) courses.push(course);
      }
    }
  }
  return courses.sort((a, b) => b.paperCount - a.paperCount || a.code.localeCompare(b.code)).slice(0, 8);
}
