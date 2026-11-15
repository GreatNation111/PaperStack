import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { catalog, resolveCatalogPath } from './catalog';
import { breadcrumbItems } from './meta';
import type { CatalogCourse, CatalogDepartment, CatalogSchool } from './types';

function Crumbs({ items }: { items: Array<{ name: string; path: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#64748B]">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.path}-${item.name}`} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">/</span>}
              {last ? (
                <span className="font-semibold text-[#0A2540]" aria-current="page">
                  {item.name}
                </span>
              ) : (
                <a href={item.path} className="hover:text-[#4F46E5]">
                  {item.name}
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-[#0A2540] font-[Inter,system-ui,sans-serif]">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-3 min-w-0">
            <img src="/pwa-192x192.png" alt="" className="w-8 h-8" />
            <span className="font-bold tracking-tight truncate">PaperStack Nigeria</span>
          </a>
          <nav className="flex items-center gap-3 sm:gap-5 text-sm font-semibold">
            <a href="/schools" className="hover:text-[#4F46E5]">
              Past questions
            </a>
            <a href="/signin" className="hover:text-[#4F46E5]">
              Sign in
            </a>
            <a href="/signup" className="rounded-full bg-[#0A2540] text-white px-4 py-2 hover:bg-[#4F46E5]">
              Sign up
            </a>
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-6 py-10">{children}</main>
    </div>
  );
}

function PapersCta({ subject }: { subject: string }) {
  return (
    <aside className="mt-10 rounded-3xl bg-[#0A2540] text-white p-7 sm:p-9">
      <h2 className="text-2xl font-extrabold mb-3">Read the full {subject} past questions</h2>
      <p className="text-white/80 leading-relaxed max-w-2xl">
        This page lists the course and a short preview only. Sign up for a free PaperStack Nigeria account, or sign in, to open the complete examination papers.
      </p>
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <a href="/signup" className="inline-flex justify-center rounded-2xl bg-[#4F46E5] px-5 py-3 font-bold hover:bg-indigo-500">
          Sign up for full papers
        </a>
        <a href="/signin" className="inline-flex justify-center rounded-2xl border border-white/30 px-5 py-3 font-bold hover:bg-white/10">
          Sign in
        </a>
      </div>
    </aside>
  );
}

function CourseFacts({ course }: { course: CatalogCourse }) {
  const years = course.years.length ? course.years.join(', ') : 'Years will appear here as papers are added';
  const repeated =
    course.repeatedQuestionCount === 0
      ? 'No published repeated questions yet'
      : course.repeatedQuestionCount === 1
        ? '1 published repeated question'
        : `${course.repeatedQuestionCount} published repeated questions`;
  return (
    <dl className="grid gap-4 sm:grid-cols-3 my-8">
      <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
        <dt className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Level</dt>
        <dd className="mt-1 text-lg font-extrabold">{course.level || 'See department list'}</dd>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
        <dt className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Years available</dt>
        <dd className="mt-1 font-semibold">{years}</dd>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
        <dt className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Papers</dt>
        <dd className="mt-1 font-semibold">
          {course.paperCount} listed · {repeated}
        </dd>
      </div>
    </dl>
  );
}

function CourseBody({
  school,
  department,
  course,
}: {
  school: CatalogSchool;
  department: CatalogDepartment | null;
  course: CatalogCourse;
}) {
  const place = department ? `${department.name} at ${school.shortName}` : school.name;
  const siblings = (department ? department.courses : school.courses).filter((item) => item.path !== course.path).slice(0, 12);
  return (
    <article>
      <p className="text-sm font-bold text-[#4F46E5] mb-3">
        {school.shortName}
        {department ? ` · ${department.name}` : ' · General Studies'}
      </p>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">{course.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl">
        {course.code} ({course.title}) is {course.level ? `a ${course.level} course` : 'a course'} in {place}. These are {course.code} past questions for Nigerian students on PaperStack Nigeria.
        {course.paperCount > 0
          ? ` ${course.paperCount} past question ${course.paperCount === 1 ? 'paper is' : 'papers are'} listed${course.years.length ? ` for ${course.years.join(', ')}` : ''}.`
          : ' Full papers are added as they are published.'}
      </p>
      <CourseFacts course={course} />
      {course.teasers.length > 0 && (
        <section className="my-8">
          <h2 className="text-2xl font-extrabold mb-3">Questions students have seen before</h2>
          <p className="text-[#475569] mb-4">
            A short preview from published repeated questions. This is not the full paper and it does not include answers.
          </p>
          <ol className="list-decimal pl-5 space-y-3 text-[#0A2540]">
            {course.teasers.map((teaser) => (
              <li key={teaser} className="leading-relaxed">
                {teaser}
              </li>
            ))}
          </ol>
        </section>
      )}
      <PapersCta subject={course.code} />
      {siblings.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-extrabold mb-4">More {department ? department.name : school.shortName} past questions</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {siblings.map((item) => (
              <li key={item.path}>
                <a href={item.path} className="font-semibold text-[#4F46E5] hover:text-[#0A2540]">
                  {item.code} past questions
                </a>
                <span className="text-[#64748B]"> — {item.title}</span>
              </li>
            ))}
          </ul>
          <a href={department ? department.path : school.path} className="inline-flex mt-4 font-bold text-[#0A2540] hover:text-[#4F46E5]">
            All {department ? department.name : school.shortName} courses
          </a>
        </section>
      )}
    </article>
  );
}

export function CatalogOutlet() {
  const { pathname } = useLocation();
  const match = resolveCatalogPath(pathname);
  if (!match) {
    return (
      <Shell>
        <h1 className="text-4xl font-black mb-4">This page is not on PaperStack Nigeria</h1>
        <p className="text-lg text-[#475569] mb-6">Try a school, department, or course-code past questions page.</p>
        <a href="/schools" className="font-bold text-[#4F46E5]">
          Browse past questions by school
        </a>
      </Shell>
    );
  }

  return (
    <Shell>
      <Crumbs items={breadcrumbItems(match)} />
      {match.kind === 'index' && <SchoolIndex />}
      {match.kind === 'school' && <SchoolPage school={match.school} />}
      {match.kind === 'department' && <DepartmentPage school={match.school} department={match.department} />}
      {match.kind === 'course' && <CourseBody school={match.school} department={match.department} course={match.course} />}
    </Shell>
  );
}

function SchoolIndex() {
  return (
    <article>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">{catalog.index.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl mb-8">{catalog.index.description}</p>
      <div className="grid gap-6">
        {catalog.schools.map((school) => (
          <section key={school.id} className="rounded-3xl border border-slate-200 p-6">
            <h2 className="text-2xl font-extrabold">
              <a href={school.path} className="hover:text-[#4F46E5]">
                {school.shortName} past questions
              </a>
            </h2>
            <p className="text-[#475569] mt-2 mb-4">{school.summary}</p>
            {school.departments.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {school.departments.map((department) => (
                  <li key={department.id}>
                    <a href={department.path} className="inline-flex rounded-full bg-[#F8FAFC] border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-[#4F46E5]">
                      {department.name}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {school.courses.map((course) => (
                  <li key={course.path}>
                    <a href={course.path} className="font-semibold text-[#4F46E5] hover:text-[#0A2540]">
                      {course.code} past questions
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}

function SchoolPage({ school }: { school: CatalogSchool }) {
  return (
    <article>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">{school.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl">{school.summary}</p>
      <p className="mt-4 text-[#475569] max-w-3xl">
        {school.name} past questions on PaperStack Nigeria. Pick a {school.departments.length ? 'department or course code' : 'GSP course code'} to see the level, years on file, and a sign-in link for the full papers.
      </p>
      {school.departments.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl font-extrabold mb-4">Departments</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {school.departments.map((department) => (
              <li key={department.id} className="rounded-2xl border border-slate-200 p-5">
                <h3 className="text-xl font-bold">
                  <a href={department.path} className="hover:text-[#4F46E5]">
                    {department.name}
                  </a>
                </h3>
                <p className="text-sm text-[#64748B] mt-2">{department.courses.length} course codes</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {school.courses.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl font-extrabold mb-4">{school.shortName === 'UNN' ? 'GSP courses' : 'Courses'}</h2>
          <CourseLinkList courses={school.courses} />
        </section>
      )}
      <PapersCta subject={school.shortName} />
    </article>
  );
}

function DepartmentPage({ school, department }: { school: CatalogSchool; department: CatalogDepartment }) {
  return (
    <article>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">{department.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl">
        {department.name} is a {school.shortName} department ({school.name}, in affiliation with the University of Nigeria). Browse {department.courses.length} course-code past questions, including the level and how many papers are listed.
      </p>
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold mb-4">Course codes</h2>
        <CourseLinkList courses={department.courses} />
      </section>
      <PapersCta subject={department.name} />
    </article>
  );
}

function CourseLinkList({ courses }: { courses: CatalogCourse[] }) {
  return (
    <ul className="divide-y divide-slate-200 border border-slate-200 rounded-2xl">
      {courses.map((course) => (
        <li key={course.path} className="p-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <a href={course.path} className="font-bold text-[#0A2540] hover:text-[#4F46E5]">
            {course.code} past questions — {course.title}
          </a>
          <span className="text-sm text-[#64748B]">
            {course.level || 'Level varies'}
            {course.paperCount > 0 ? ` · ${course.paperCount} papers` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}
