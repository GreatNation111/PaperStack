import { ArrowRight, BookOpen, Check, FileText, MapPin, MessageCircle } from 'lucide-react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { SUPPORT_MAILTO } from '@/lib/siteConfig';

export const CONTRIBUTORS_INVITE = 'https://chat.whatsapp.com/KfneXnAfMW00PIDriU2CRv?s=cl&p=a&iam=2';

const roles = [
  { number: '01', icon: MapPin, title: 'Map your campus', detail: 'Help identify your school’s departments, programmes, levels and courses using information you are permitted to share.' },
  { number: '02', icon: BookOpen, title: 'Find missing papers', detail: 'Work with students and campus contacts to find lawfully shareable past questions, handbooks and course guides.' },
  { number: '03', icon: FileText, title: 'Keep the library useful', detail: 'Send complete, readable PDFs with course code, course title, session, semester and any relevant department or level.' },
];

function JoinButton() {
  return (
    <a href={CONTRIBUTORS_INVITE} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#4F46E5] px-6 py-3 text-sm font-bold text-white hover:bg-[#4338CA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4F46E5]">
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      Join the WhatsApp group
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </a>
  );
}

export default function JoinTheTeam() {
  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#0A2540]">
      <header className="border-b border-slate-200 bg-white">
        <nav aria-label="Primary" className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <a href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight"><PaperStackLogo className="h-8 w-8 shrink-0" />PaperStack</a>
          <a href="/schools" className="text-sm font-semibold hover:underline">Browse schools</a>
        </nav>
      </header>
      <main>
        <section className="bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"><span className="h-2 w-2 rounded-full bg-emerald-500" />Contributor recruitment open</div>
              <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">PaperStack Campus Contributors</p>
              <h1 className="max-w-xl text-4xl font-extrabold leading-[1.07] tracking-[-0.045em] sm:text-6xl">Build the library your campus deserves.</h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">Good study materials should not be difficult to find. We are building PaperStack for students across Nigeria, and we need people who know their campuses better than we ever could. Help the next student find what you once had to search for.</p>
              <div className="mt-8"><JoinButton /></div>
              <p className="mt-4 max-w-lg text-xs leading-relaxed text-slate-500">This is a volunteer initiative, open to students at Nigerian universities and polytechnics. WhatsApp may show your phone number to other group members.</p>
            </div>
            <figure className="relative min-h-[330px] overflow-hidden rounded-[2rem] bg-[#0A2540] sm:min-h-[420px]">
              <img src="/landing/campus-student.jpg" alt="Student studying on campus" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0A2540] to-transparent px-7 pb-7 pt-28 text-white">
                <figcaption className="text-sm font-semibold tracking-wide">Campus by campus. Course by course.</figcaption>
                <p className="mt-2 max-w-sm text-2xl font-bold tracking-tight">One student can make a difference for an entire department.</p>
              </div>
            </figure>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">Your role</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">How you can help</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {roles.map(({ number, icon: Icon, title, detail }) => (
              <article key={number} className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
                <div className="flex items-center justify-between"><Icon className="h-7 w-7 text-[#4F46E5]" aria-hidden="true" /><span className="font-mono text-sm text-slate-500">{number}</span></div>
                <h3 className="mt-7 text-xl font-bold tracking-tight">{title}</h3><p className="mt-3 leading-7 text-slate-600">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="bg-[#0A2540] text-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-2">
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-300">Quality matters</p><h2 className="mt-3 max-w-md text-3xl font-extrabold tracking-tight sm:text-4xl">Every paper should be worth opening.</h2><p className="mt-5 max-w-md leading-7 text-slate-300">We handle review and publication for now, so you do not need admin access. Help us make sure material is useful, accurate and safe to share.</p></div>
            <ul className="space-y-5">
              {['Clear, complete scans or PDFs in the correct page order.', 'Accurate school, course code, course title, session, semester and level where known.', 'Materials you have permission or another lawful basis to share. No confidential or unreleased exams.', 'No matriculation numbers, student results, private records or other personal information.'].map(text => <li key={text} className="flex items-start gap-4 border-b border-white/15 pb-4"><Check className="mt-1 h-5 w-5 shrink-0 text-indigo-300" aria-hidden="true" /><span className="leading-6">{text}</span></li>)}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <div className="rounded-[2rem] border border-indigo-100 bg-white px-6 py-10 text-center sm:px-12 sm:py-14">
            <h2 className="text-3xl font-extrabold tracking-tight">Ready to represent your campus?</h2>
            <p className="mx-auto mt-4 max-w-xl leading-7 text-slate-600">Join the group, introduce yourself with your school and department, then tell us which materials or courses you can help us find.</p>
            <div className="mt-7"><JoinButton /></div>
            <p className="mt-5 text-xs text-slate-500">Questions? <a href={SUPPORT_MAILTO} className="underline">Contact PaperStack</a>. Participation is voluntary and does not imply official affiliation with any institution.</p>
          </div>
        </section>
      </main>
      <footer className="border-t border-slate-200 px-5 py-6 text-sm text-slate-600">
        <nav aria-label="Footer" className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 sm:px-3">
          <a className="font-semibold text-[#0A2540]" href="/">PaperStack Nigeria</a><a href="/schools">Schools</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refunds">Refunds</a>
        </nav>
      </footer>
    </div>
  );
}
