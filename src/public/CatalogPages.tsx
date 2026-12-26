import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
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
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2 min-w-0">
            <PaperStackLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="font-bold tracking-tight truncate">PaperStack Nigeria</span>
          </a>
          <nav className="flex items-center gap-2 sm:gap-4 text-sm font-semibold shrink-0">
            <a href="/schools" className="hidden sm:inline hover:text-[#4F46E5]">
              Past questions
            </a>
            <a href="/signin" className="hover:text-[#4F46E5]">
              Sign in
            </a>
            <a href="/signup" className="rounded-full bg-[#0A2540] text-white px-3 sm:px-4 py-2 hover:bg-[#4F46E5]">
              Sign up
            </a>
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">{children}</main>
    </div>
  );
}

function PapersCta({ subject }: { subject: string }) {
  return (
    <aside className="mt-10 rounded-3xl bg-[#0A2540] text-white p-6 sm:p-9">
      <h2 className="text-2xl font-extrabold mb-3 break-words">Open the full {subject} papers</h2>
      <p className="text-white/80 leading-relaxed max-w-2xl">
        This page is the map. PaperStack accounts are for adults aged 18 and over. Create a free account or sign in to read the complete papers.
      </p>
      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <a href="/signup" className="inline-flex justify-center rounded-2xl bg-[#4F46E5] px-5 py-3 font-bold hover:bg-indigo-500">
          Sign up free
        </a>
        <a href="/signin" className="inline-flex justify-center rounded-2xl border border-white/30 px-5 py-3 font-bold hover:bg-white/10">
          Sign in
        </a>
      </div>
    </aside>
  );
}

function FaqBlock({ items }: { items?: Array<{ question: string; text: string }> }) {
  if (!items?.length) return null;
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-extrabold mb-4">Questions students ask</h2>
      <div className="space-y-3">
        {items.map((faq) => (
          <details key={faq.question} className="rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 sm:px-5 py-4">
            <summary className="cursor-pointer font-bold break-words">{faq.question}</summary>
            <p className="mt-3 text-[#475569] leading-relaxed break-words">{faq.text}</p>
          </details>
        ))}
      </div>
    </section>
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
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4 break-words">{course.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl break-words">
        {course.intro || `${course.code} (${course.title}) in ${place}.`}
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
      <FaqBlock items={course.faqs} />
      {siblings.length > 0 && (
        <section className="mt-12">
          <h2 className="text-2xl font-extrabold mb-4 break-words">More from {department ? department.name : school.shortName}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {siblings.map((item) => (
              <li key={item.path} className="min-w-0">
                <a href={item.path} className="font-semibold text-[#4F46E5] hover:text-[#0A2540] break-words">
                  {item.code} past questions
                </a>
                <span className="text-[#64748B] break-words"> — {item.title}</span>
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
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4 break-words">{catalog.index.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl mb-8">
        {catalog.index.intro || catalog.index.description}
      </p>
      <div className="grid gap-6">
        {catalog.schools.map((school) =>
          school.comingSoon || !school.path ? (
            <ComingSoonSchool key={school.id} school={school} />
          ) : (
            <section key={school.id} className="rounded-3xl border border-slate-200 p-5 sm:p-6 min-w-0">
              <h2 className="text-2xl font-extrabold break-words">
                <a href={school.path} className="hover:text-[#4F46E5]">
                  {school.shortName} past questions
                </a>
              </h2>
              <p className="text-[#475569] mt-2 mb-4">{school.summary}</p>
              {school.departments.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {school.departments.map((department) => (
                    <li key={department.id} className="max-w-full">
                      <a href={department.path} className="inline-flex max-w-full rounded-full bg-[#F8FAFC] border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-[#4F46E5] break-words">
                        {department.name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {school.courses.length > 0 && (
                <ul className="grid gap-2 sm:grid-cols-2 mt-4">
                  {school.courses.map((course) => (
                    <li key={course.path} className="min-w-0">
                      <a href={course.path} className="font-semibold text-[#4F46E5] hover:text-[#0A2540] break-words">
                        {course.code} past questions
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        )}
      </div>
      <p className="text-sm text-[#64748B] mt-6">More schools coming soon.</p>
      <FaqBlock items={catalog.index.faqs} />
    </article>
  );
}

function ComingSoonSchool({ school }: { school: CatalogSchool }) {
  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 sm:p-6">
      <p className="text-sm font-bold text-[#64748B] mb-2">{school.shortName} · Coming soon</p>
      <h2 className="text-2xl font-extrabold">{school.name}</h2>
      <p className="text-[#475569] mt-2">{school.summary}</p>
    </section>
  );
}

function SchoolPage({ school }: { school: CatalogSchool }) {
  return (
    <article>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4 break-words">{school.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl">{school.intro || school.summary}</p>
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
          <h2 className="text-2xl font-extrabold mb-4">General Studies</h2>
          <CourseLinkList courses={school.courses} />
        </section>
      )}
      <PapersCta subject={school.shortName} />
      <FaqBlock items={school.faqs} />
    </article>
  );
}

function DepartmentPage({ school, department }: { school: CatalogSchool; department: CatalogDepartment }) {
  return (
    <article>
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4 break-words">{department.h1}</h1>
      <p className="text-lg text-[#334155] leading-relaxed max-w-3xl">
        {department.intro || `${department.name} past questions at ${school.name}.`}
      </p>
      <section className="mt-8">
        <h2 className="text-2xl font-extrabold mb-4">Course codes</h2>
        <CourseLinkList courses={department.courses} />
      </section>
      <PapersCta subject={department.name} />
      <FaqBlock items={department.faqs} />
    </article>
  );
}

function CourseLinkList({ courses }: { courses: CatalogCourse[] }) {
  return (
    <ul className="divide-y divide-slate-200 border border-slate-200 rounded-2xl">
      {courses.map((course) => (
        <li key={course.path} className="p-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 min-w-0">
          <a href={course.path} className="font-bold text-[#0A2540] hover:text-[#4F46E5] break-words min-w-0">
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
