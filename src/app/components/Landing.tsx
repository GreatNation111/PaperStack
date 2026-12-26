import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, Minus, Plus, X } from 'lucide-react';
import { STUDENT_FAQS } from '@/public/faq';
import { BrowseCatalog } from '@/public/BrowseCatalog';
import { catalog } from '@/public/catalog';
import { PhoneHardwareFrame } from '@/app/components/LandingAppShowcase';
import { LandingCourseSearch } from '@/app/components/LandingCourseSearch';
import { LandingRepeatedShowcase } from '@/app/components/LandingRepeatedShowcase';
import { LandingNightBeforeSection } from '@/app/components/LandingNightBeforeSection';
import { formatCount } from '@/lib/growth';
import { NairaAmount, NairaText } from '@/app/components/NairaSymbol';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { useLivePricing } from '@/lib/useLivePricing';
import { type PlanId, type ProPlan } from '@/lib/pricingPlans';
import { WHATSAPP_URL } from '@/lib/siteConfig';

const FREE_FEATURES = [
  'Read past papers across your department',
  'Save up to 3 courses and 3 offline papers',
  'Preview repeated question groups',
  '5.0 CGPA calculator with credit units loaded for you',
  'Import result sheets from PDF or photo',
  '3 target GPA plans a month',
  '3 Stacky explanations a day',
] as const;

function proFeatures(proDaily: number) {
  return [
    'Full repeated question groups with every year they appeared',
    'Exam timetable filtered to your level and option',
    '6:00 AM reminders with links to the past papers',
    'Change exam venues or times when class reps post updates',
    'Saved semester GPA records and carryover tracking',
    'Unlimited target GPA plans',
    `${proDaily} Stacky explanations a day`,
  ];
}

const PLAN_ORDER: PlanId[] = ['exam_week', 'semester', 'full_session'];

function countCatalogPapers(): number {
  const seen = new Set<string>();
  let total = 0;
  for (const school of catalog.schools) {
    if (school.comingSoon) continue;
    for (const c of school.courses) {
      if (c.paperCount > 0 && !seen.has(`gs:${c.code}`)) {
        seen.add(`gs:${c.code}`);
        total += c.paperCount;
      }
    }
    for (const dept of school.departments) {
      for (const c of dept.courses) {
        if (c.paperCount > 0 && !seen.has(`${dept.slug}:${c.code}`)) {
          seen.add(`${dept.slug}:${c.code}`);
          total += c.paperCount;
        }
      }
    }
  }
  return total;
}

function planPeriodText(plan: ProPlan): string {
  if (plan.id === 'exam_week') return `for ${plan.durationDays} days`;
  if (plan.id === 'full_session') return 'for both semesters';
  return 'per semester';
}

function planSummaryText(plan: ProPlan): string {
  if (plan.id === 'exam_week') {
    return `${plan.durationDays} days. Good for a single CA test week or last-minute cramming.`;
  }
  if (plan.id === 'full_session') {
    return `Covers both 1st and 2nd semester, through your final paper or ${plan.durationDays} days.`;
  }
  return `Covers CA tests and every exam this semester, through your last paper or ${plan.durationDays} days.`;
}

export function Landing() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>('semester');
  const [openFaqIndices, setOpenFaqIndices] = useState<Set<number>>(() => new Set([0, 1]));
  const [showAllFaqsMobile, setShowAllFaqsMobile] = useState(false);
  const heroSearchInputRef = useRef<HTMLInputElement>(null);

  const pricing = useLivePricing();
  const catalogPaperTotal = useMemo(() => countCatalogPapers(), []);
  const [targetStudents, setTargetStudents] = useState<number | null>(null);
  const [livePapers, setLivePapers] = useState<number>(catalogPaperTotal);

  // Fetch real live signed-up student & paper counts from /api/growth?action=social
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/growth?action=social')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { students?: unknown; papers?: unknown } | null) => {
        if (cancelled || !data) return;
        if (typeof data.students === 'number' && Number.isSafeInteger(data.students) && data.students > 0) {
          setTargetStudents(data.students);
        }
        if (typeof data.papers === 'number' && Number.isSafeInteger(data.papers) && data.papers > 0) {
          setLivePapers(data.papers);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const paperTotal = livePapers;

  const planCards = PLAN_ORDER.map((id) => pricing.plans.find((p) => p.id === id)).filter(
    (p): p is ProPlan => Boolean(p)
  );
  const activePlan =
    planCards.find((p) => p.id === selectedPlanId) ||
    planCards.find((p) => p.id === 'semester') ||
    planCards[0];

  const focusHeroSearch = () => {
    setMobileMenuOpen(false);
    const el = document.getElementById('hero-search');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => heroSearchInputRef.current?.focus(), 350);
  };

  const toggleFaq = (idx: number) => {
    setOpenFaqIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const proChecklist = proFeatures(pricing.stacky.proDailyLimit);

  return (
    <div className="min-h-screen bg-white text-[#0A2540] selection:bg-[#4F46E5] selection:text-white overflow-x-clip font-[Inter,system-ui,sans-serif]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2 shrink-0">
            <PaperStackLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg sm:text-xl font-extrabold text-[#0A2540] tracking-tight">
              PaperStack
            </span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a href="#schools" className="hover:text-[#0A2540] transition-colors">
              Find a course
            </a>
            <a href="#repeats" className="hover:text-[#0A2540] transition-colors">
              Repeats
            </a>
            <a href="#pricing" className="hover:text-[#0A2540] transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#0A2540] transition-colors">
              FAQ
            </a>
            <a href="/join-the-team" className="hover:text-[#0A2540] transition-colors">Join the team</a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <a
              href="/signin"
              className="text-sm font-semibold text-[#0A2540] hover:text-[#4F46E5] transition-colors px-1.5 py-1"
            >
              Sign in
            </a>
            <button
              type="button"
              onClick={focusHeroSearch}
              className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#0A2540] hover:bg-[#4F46E5] text-white px-5 py-2.5 text-sm font-bold transition-colors cursor-pointer"
            >
              <span>Find my course</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0A2540]"
            >
              {mobileMenuOpen ? (
                <X className="h-4.5 w-4.5" />
              ) : (
                <span className="flex flex-col gap-1.5" aria-hidden="true">
                  <span className="h-[1.8px] w-4 rounded-full bg-[#0A2540]" />
                  <span className="h-[1.8px] w-4 rounded-full bg-[#0A2540]" />
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden border-t border-slate-200 bg-white overflow-hidden"
            >
              <div className="px-4 py-4 flex flex-col gap-2 text-sm font-semibold text-[#0A2540]">
                <a
                  href="#schools"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 hover:bg-slate-50"
                >
                  Find a course
                </a>
                <a
                  href="#repeats"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 hover:bg-slate-50"
                >
                  Repeats
                </a>
                <a
                  href="#pricing"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 hover:bg-slate-50"
                >
                  Pricing
                </a>
                <a
                  href="#faq"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 hover:bg-slate-50"
                >
                  FAQ
                </a>
                <a href="/join-the-team" className="rounded-xl px-3 py-2.5 hover:bg-slate-50">Join the team</a>
                <button
                  type="button"
                  onClick={focusHeroSearch}
                  className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] text-white px-4 py-3 text-sm font-bold"
                >
                  <span>Find my course</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* HERO SECTION */}
      <section className="relative bg-white pt-10 sm:pt-14 lg:pt-16 pb-12 lg:pb-16 px-4 sm:px-6 lg:px-10 xl:px-14 overflow-hidden">
        {/* Diagonal Midnight-Navy Right Backdrop Panel on Desktop */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute top-0 bottom-0 right-0 w-[39%] bg-[#0A1628]"
          style={{
            clipPath: 'polygon(22% 0%, 100% 0%, 100% 100%, 0% 100%)',
          }}
        >
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage: 'radial-gradient(#6366F1 1.25px, transparent 1.25px)',
              backgroundSize: '18px 18px',
            }}
          />
        </div>

        <div className="relative z-10 max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy + Working Search Column */}
          <div className="lg:col-span-7 text-left">
            <div className="inline-block border-b-2 border-[#4F46E5] pb-1 font-['JetBrains_Mono',monospace] text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-5">
              PAPERSTACK NIGERIA
            </div>

            <h1 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-[2.45rem] sm:text-5xl lg:text-[3.55rem] font-extrabold tracking-[-0.035em] leading-[1.06] text-[#0A2540] mb-5">
              See which exam questions your school{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5] tracking-[-0.02em]">
                keeps bringing back.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed mb-7">
              PaperStack is built for Nigerian university and polytechnic students aged 18 and over. Type your course code to find free past papers and spot questions that came up in more than one year. Past papers are available for <a href="/unn" className="font-semibold text-[#4F46E5] hover:underline">UNN</a> now. <a href="/schools" className="font-semibold text-[#4F46E5] hover:underline">Check current school coverage</a> as the collection grows.
            </p>

            {/* Working School + Course Search Bar */}
            <div className="max-w-xl">
              <LandingCourseSearch
                id="hero-search"
                inputRef={heroSearchInputRef}
                placeholder="Course code, e.g. ITE 403"
              />
              <p className="mt-2.5 text-xs text-slate-500">
                Search is free. Opening a paper takes a free account, no card.
              </p>
            </div>

            {/* Social Proof Pill + Anchor Link */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4">
              <span className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-['JetBrains_Mono',monospace] text-xs text-slate-600 shadow-2xs">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 ring-4 ring-emerald-100" />
                {targetStudents === null ? (
                  <span>Built for adult students in Nigeria</span>
                ) : (
                  <>
                    <span className="font-bold text-[#0A2540] tabular-nums">{formatCount(targetStudents)}</span>
                    <span>students signed up</span>
                  </>
                )}
              </span>

              <a
                href="#repeats"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#4F46E5] hover:underline self-start sm:self-auto"
              >
                <span>See a repeated question</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Right Composition (Desktop lg+) */}
          <div className="hidden lg:block lg:col-span-5 relative">
            <div className="relative mx-auto max-w-[430px] pt-4 pb-12">
              <div className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0A1628] shadow-[0_26px_70px_-20px_rgba(10,22,40,0.55)]">
                <img
                  src="/landing/hero-study-group.jpg"
                  alt="Nigerian university students revising past examination questions together on PaperStack"
                  width={1440}
                  height={810}
                  loading="eager"
                  className="w-full h-[310px] object-cover object-top"
                />
              </div>

              {/* Floating Top-Right Pill */}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-[#0A2540] shadow-xl absolute -top-1 -right-3 z-20">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEF0FF] text-[#4F46E5] font-['JetBrains_Mono',monospace] text-xs font-extrabold">
                  2×
                </div>
                <div>
                  <div className="text-xs font-extrabold leading-tight">
                    Repeated question spotted
                  </div>
                  <div className="text-[10px] text-slate-500 font-['JetBrains_Mono',monospace] mt-0.5">
                    ITE 403 · 2024/25 · 2025/26
                  </div>
                </div>
              </div>

              {/* Overlapping Real Example Dark Card */}
              <div className="absolute bottom-0 -left-8 z-20 w-[305px] rounded-2xl border border-white/12 bg-[#0E1118] p-4 text-white shadow-2xl">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="rounded-full bg-[#FDE68A] px-2.5 py-0.5 font-['JetBrains_Mono',monospace] text-[9px] font-extrabold uppercase tracking-wider text-[#78350F]">
                    NEAR REPEAT
                  </span>
                  <span className="font-['JetBrains_Mono',monospace] text-[11px] font-semibold text-slate-400">
                    ITE 403
                  </span>
                </div>
                <p className="text-xs font-bold text-white leading-snug mb-3">
                  What is maintenance in the workshop? State and explain types of maintenance.
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className="rounded-md bg-white/8 border border-white/10 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[10px] text-slate-300">
                    2024/2025 · Q7
                  </span>
                  <span className="rounded-md bg-white/8 border border-white/10 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[10px] text-slate-300">
                    2025/2026 · Q3
                  </span>
                </div>
                <div className="border-t border-white/10 pt-2.5 flex items-center gap-2 font-['JetBrains_Mono',monospace] text-[10px]">
                  <span className="font-bold text-amber-300">REAL EXAMPLE</span>
                  <span className="text-slate-400">from the papers on file</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE STATS PROOF BAR */}
      <div className="bg-white border-y border-slate-200/80">
        <div className="max-w-[1400px] mx-auto px-0 lg:px-6 xl:px-10 grid grid-cols-3 divide-x divide-slate-200/80">
          <div className="px-3.5 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5">
            <span className="font-['JetBrains_Mono',monospace] text-xl sm:text-2xl font-extrabold text-[#0A2540]">
              {paperTotal > 0 ? paperTotal : 'Past papers'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-sm text-slate-500">{paperTotal > 0 ? 'papers on file' : 'Browse the archive'}</span>
              <span className="rounded bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 font-['JetBrains_Mono',monospace] text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
                LIVE
              </span>
            </div>
          </div>

          <div className="px-3.5 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
            <a
              href="/unn"
              className="self-start rounded-full bg-[#EEF0FF] px-3 py-0.5 font-['JetBrains_Mono',monospace] text-xs font-extrabold text-[#4F46E5] hover:bg-[#4F46E5] hover:text-white transition-colors"
            >
              UNN (Epe Campus)
            </a>
            <span className="text-xs sm:text-sm text-slate-500">live schools</span>
          </div>

          <div className="px-3.5 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5">
            <span className="font-['JetBrains_Mono',monospace] text-xl sm:text-2xl font-extrabold text-emerald-600">
              Free
            </span>
            <span className="text-xs sm:text-sm text-slate-500">to read</span>
          </div>
        </div>
      </div>

      {/* REPEATED QUESTION COMPARISON SECTION */}
      <LandingRepeatedShowcase />

      {/* THE NIGHT BEFORE + HOW IT WORKS (WITH REUSED PAPER STACK PHYSICS) */}
      <LandingNightBeforeSection onFindCourse={focusHeroSearch} />

      {/* STACKY AI SHOWCASE (USING OUR REAL INTERACTIVE STACKY PHONE MOCKUP!) */}
      <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-white border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#0A1D37] text-white px-6 sm:px-10 lg:px-14 pt-10 sm:pt-14 pb-10 lg:pb-12 shadow-[0_28px_70px_-24px_rgba(10,22,40,0.5)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.14]"
              style={{
                backgroundImage: 'radial-gradient(#6366F1 1.25px, transparent 1.25px)',
                backgroundSize: '20px 20px',
              }}
            />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              {/* Left Copy */}
              <div className="lg:col-span-6">
                <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#A5B4FC] mb-3.5">
                  STACKY
                </p>
                <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold tracking-[-0.03em] leading-[1.08] text-white mb-5">
                  Know what was asked,{' '}
                  <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#A5B4FC]">
                    and how to answer it.
                  </span>
                </h2>

                <p className="text-base sm:text-lg text-slate-200 leading-relaxed mb-4">
                  Open Stacky beside any question. It breaks a 10-mark answer into marks, tests you on it, or explains it in Pidgin.
                </p>
                <p className="hidden sm:block text-sm text-slate-400 leading-relaxed mb-6">
                  Free gives you {pricing.stacky.freeDailyLimit} explanations a day, refilled every morning. Pro gives you {pricing.stacky.proDailyLimit}.
                </p>

                <div className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs sm:text-sm text-slate-300 mb-6">
                  Stacky is an AI. Check its answers against your lecture notes.
                </div>

                <a
                  href="/welcome"
                  className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-white hover:text-[#A5B4FC] transition-colors"
                >
                  <span>Try Stacky free</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>

              {/* Right Column: Real Interactive PaperStack Stacky Phone Mockup */}
              <div className="lg:col-span-6 flex justify-center">
                <PhoneHardwareFrame screenId="stacky" compact />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ALL SEMESTER: CGPA & EXAM TIMETABLE */}
      <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-[#F8FAFC] border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto">
          <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
            ALL SEMESTER
          </p>
          <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] mb-10 max-w-xl">
            Your CGPA and exam dates,{' '}
            <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
              sorted.
            </span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* CGPA Card — Icon stacked above full-width copy */}
            <div className="rounded-[1.75rem] border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs flex flex-col items-start">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-100 mb-5">
                <img src="/feature-art/calculator-icon.svg" alt="" className="h-7 w-7" />
              </div>
              <div className="flex items-baseline gap-2 mb-1.5">
                <span className="font-['JetBrains_Mono',monospace] text-2xl sm:text-3xl font-extrabold text-[#4F46E5]">
                  5.0
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-xs text-slate-500">
                  scale
                </span>
              </div>
              <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-base sm:text-lg font-extrabold text-[#0A2540] mb-2">
                CGPA calculator
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Pick your department and level. Courses and credit units load by themselves. Import a result sheet or set a target.
              </p>
            </div>

            {/* Timetable Card — Icon stacked above full-width copy */}
            <div className="rounded-[1.75rem] border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs flex flex-col items-start">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A1628] mb-5">
                <img src="/feature-art/timetable-icon.svg" alt="" className="h-7 w-7" />
              </div>
              <div className="flex items-baseline gap-2 mb-1.5">
                <span className="font-['JetBrains_Mono',monospace] text-2xl sm:text-3xl font-extrabold text-[#0A2540]">
                  6:00 AM
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-xs text-slate-500">
                  · Pro
                </span>
              </div>
              <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-base sm:text-lg font-extrabold text-[#0A2540] mb-2">
                Exam timetable
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Departmental timetables mix levels and options. PaperStack shows only your papers. Pro adds a 6:00 AM reminder on paper mornings.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="hidden sm:block text-xs text-slate-500">
              Your entered grades save as you type, even if the tab closes.
            </p>
            <a
              href="/welcome"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#4F46E5] hover:underline"
            >
              <span>Open the free CGPA calculator</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* SCHOOLS DIRECTORY */}
      <BrowseCatalog onFindCourse={focusHeroSearch} />

      {/* PRICING SECTION WITH INTERACTIVE PRO PLAN SWITCHER */}
      <section
        id="pricing"
        className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-white border-b border-slate-200/80"
      >
        <div className="max-w-[1400px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-end mb-10 sm:mb-12">
            <div className="lg:col-span-7">
              <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
                PRICING
              </p>
              <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08]">
                Past questions stay free.{' '}
                <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                  Pro covers your semester.
                </span>
              </h2>
            </div>
            <p className="lg:col-span-5 text-sm sm:text-base text-slate-600 leading-relaxed">
              Read papers and use the CGPA calculator without paying a kobo. Upgrade when you want the full repeat history, 6:00 AM exam alerts and more Stacky.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Free Card */}
            <div className="lg:col-span-6 rounded-[1.75rem] border border-slate-200/95 bg-white p-6 sm:p-8 shadow-[0_16px_42px_-26px_rgba(10,37,64,0.14)]">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <div className="hidden sm:block font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-1">
                    ALWAYS OPEN
                  </div>
                  <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl font-extrabold text-[#0A2540]">
                    PaperStack Free
                  </h3>
                </div>
                <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-[#0A2540]">
                  Free
                </span>
              </div>

              {/* Compact summary on mobile */}
              <p className="sm:hidden text-sm text-slate-600 leading-relaxed mb-5">
                Papers, CGPA calculator, 3 offline papers, {pricing.stacky.freeDailyLimit} Stacky a day.
              </p>

              {/* Full checklist on desktop */}
              <ul className="hidden sm:block space-y-2.5 my-6">
                {FREE_FEATURES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/signup"
                className="block w-full rounded-xl border border-slate-200 hover:border-[#0A2540] hover:bg-[#0A2540] hover:text-white py-3 text-center text-sm font-bold text-[#0A2540] transition-colors"
              >
                Create free account
              </a>
            </div>

            {/* Pro Card with Working 3-Tab Plan Switcher */}
            {activePlan && (
              <div className="lg:col-span-6 rounded-[1.75rem] bg-[#0A1D37] text-white p-6 sm:p-8 shadow-[0_28px_65px_-22px_rgba(10,22,40,0.48)] border border-white/10">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300 mb-1">
                  COVERS CA AND EXAMS
                </div>
                <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl font-extrabold text-white mb-5">
                  PaperStack Pro
                </h3>

                {/* Interactive Segmented Plan Switcher */}
                <div
                  role="tablist"
                  aria-label="Choose Pro plan duration"
                  className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/[0.08] p-1.5 mb-6"
                >
                  {planCards.map((plan) => {
                    const selected = plan.id === activePlan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setSelectedPlanId(plan.id)}
                        className={`rounded-xl px-2 py-2.5 text-center transition-all cursor-pointer ${
                          selected
                            ? 'bg-white text-[#0A2540] shadow-sm'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{plan.name}</div>
                        <div
                          className={`mt-0.5 font-['JetBrains_Mono',monospace] text-[11px] font-bold ${
                            selected ? 'text-[#4F46E5]' : 'text-slate-300'
                          }`}
                        >
                          <NairaAmount amount={plan.amount} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Animated Selected Plan Details */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activePlan.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    <div className="flex items-baseline gap-2.5 mb-3">
                      <span className="font-['JetBrains_Mono',monospace] text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                        <NairaAmount amount={activePlan.amount} />
                      </span>
                      <span className="text-xs sm:text-sm text-slate-400">
                        {planPeriodText(activePlan)}
                      </span>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed mb-6">
                      <NairaText text={planSummaryText(activePlan)} />
                    </p>
                  </motion.div>
                </AnimatePresence>

                <div className="text-xs font-bold text-white mb-3.5">Everything in Free, plus:</div>
                <ul className="space-y-2.5 mb-7">
                  {proChecklist.map((item, idx) => (
                    <li
                      key={item}
                      className={`items-start gap-2.5 text-sm text-slate-200 ${
                        idx >= 3 ? 'hidden sm:flex' : 'flex'
                      }`}
                    >
                      <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#4F46E5]/30 text-indigo-300">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <a
                  href="/welcome"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-500 text-white py-3.5 text-sm font-bold transition-colors shadow-[0_12px_28px_-10px_rgba(79,70,229,0.6)]"
                >
                  <span>Start with Pro</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                </a>

                <p className="mt-4 text-[11px] text-slate-400 leading-relaxed">
                  One payment per period. Paid with Paystack. If Pro never turns on, we activate it or refund you.{' '}
                  <a href="/refunds" className="underline text-slate-300 hover:text-white">
                    Full refund policy
                  </a>
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* FAQ SECTION — STICKY LEFT COLUMN, INDEPENDENTLY SCROLLABLE RIGHT COLUMN ON DESKTOP & IPAD */}
      <section
        id="faq"
        className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-[#F8FAFC] border-b border-slate-200/80"
      >
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-14 items-start">
          {/* Left Sticky Column (Stays Fixed While Right FAQ List Scrolls on Desktop/iPad!) */}
          <div className="md:col-span-5 md:sticky md:top-28 self-start">
            <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              FAQ
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.5rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] mb-6">
              Before you make{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                an account.
              </span>
            </h2>

            <div className="hidden md:block rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs max-w-sm">
              <div className="text-sm font-extrabold text-[#0A2540] mb-1.5">
                My school is not listed, or a paper is missing
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Message us on WhatsApp, or email{' '}
                <a
                  href="mailto:support@paperstack.ng"
                  className="font-semibold text-[#4F46E5] hover:underline"
                >
                  support@paperstack.ng
                </a>
                .
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center rounded-full bg-[#14532D] hover:bg-[#166534] text-white px-5 py-2.5 text-xs font-bold transition-colors"
              >
                Chat with us on WhatsApp
              </a>
            </div>
          </div>

          {/* Right Foldable FAQ Column (Scrollable Container on Desktop & iPad!) */}
          <div className="md:col-span-7">
            <div className="md:max-h-[540px] md:overflow-y-auto md:pr-2 space-y-2.5">
              {STUDENT_FAQS.map((faq, idx) => {
                const isOpen = openFaqIndices.has(idx);
                const hiddenOnMobile = !showAllFaqsMobile && idx >= 3;
                return (
                  <div
                    key={faq.question}
                    className={`rounded-2xl border bg-white transition-colors ${
                      hiddenOnMobile ? 'hidden md:block' : 'block'
                    } ${isOpen ? 'border-[#C7D2FE] shadow-2xs' : 'border-slate-200/90'}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-sm sm:text-[15px] font-bold text-[#0A2540]">
                        {faq.question}
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500">
                        {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                            {idx === 1 ? (
                              <>
                                Live now:{' '}
                                <a
                                  href="/unn"
                                  className="inline-flex items-center rounded-full bg-[#EEF0FF] px-2.5 py-0.5 font-['JetBrains_Mono',monospace] text-[11px] font-bold text-[#4F46E5] mx-0.5"
                                >
                                  UNN (Epe Campus)
                                </a>
                                . YABATECH ND/HND papers are not available yet. More schools are on the way. PaperStack is not affiliated with any school.
                              </>
                            ) : (
                              faq.answer
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            {/* Mobile "See all 12 questions" button */}
            {!showAllFaqsMobile && (
              <button
                type="button"
                onClick={() => setShowAllFaqsMobile(true)}
                className="md:hidden mt-4 text-sm font-bold text-[#4F46E5] hover:underline"
              >
                See all {STUDENT_FAQS.length} questions
              </button>
            )}

            <p className="mt-5 text-xs sm:text-sm text-slate-500">
              Still not sure?{' '}
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#4F46E5] hover:underline"
              >
                Message us on WhatsApp
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* FROM THE BUILDER + STUDENT QUOTE */}
      <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-white">
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Oba's Builder Note */}
          <div className="md:col-span-7 rounded-[1.75rem] border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_16px_42px_-28px_rgba(10,37,64,0.14)] flex flex-col justify-between">
            <div>
              <p className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-4">
                FROM THE BUILDER
              </p>
              <p className="text-base sm:text-[17px] text-[#0A2540] leading-[1.7]">
                I built PaperStack because of a coursemate. One day she came to school only to collect past questions a friend had promised to bring. That night it hit me: nobody should come to school just to find a past question. What if you could open an app and browse them, no stress? That&apos;s PaperStack. The day I announced Repeated Questions, someone saw it and paid for our domain to support it.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <PaperStackLogo className="w-6 h-6 shrink-0" />
              <div>
                <div className="text-sm font-extrabold text-[#0A2540] leading-tight">Oba</div>
                <div className="text-xs text-slate-500">builder of PaperStack</div>
              </div>
            </div>
          </div>

          {/* Real Student Testimonial */}
          <div className="md:col-span-5 rounded-[1.75rem] border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_16px_42px_-28px_rgba(10,37,64,0.14)] flex flex-col justify-center">
            <div className="rounded-2xl bg-[#F0F2FF] p-5 text-sm sm:text-[15px] text-[#0A2540] leading-relaxed mb-4">
              &ldquo;Honestly nice work on paper stack especially the aspect of helping students calculating their cgpa. Big respect.&rdquo;
            </div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0A2540] text-xs font-bold text-white shrink-0">
                D
              </span>
              <span className="text-xs font-semibold text-slate-600">David, PaperStack user</span>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL SEARCH CTA CARD STRADDLING DARK FOOTER */}
      <div className="relative bg-white pt-4">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-[#0A1628]"
        />
        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className="rounded-[2rem] bg-[#ECEFFF] border border-indigo-200/60 p-7 sm:p-12 shadow-[0_24px_60px_-24px_rgba(10,22,40,0.28)]">
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl sm:text-4xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.1] mb-2.5">
              Your next paper has a date.{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                See what it repeats.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mb-6">
              Type your course code and check what has come back before.
            </p>

            <div className="max-w-2xl">
              <LandingCourseSearch placeholder="Course code, e.g. ZEB 441" />
              <p className="mt-2.5 text-xs text-slate-500">Free account. No card.</p>
            </div>
          </div>
        </div>
      </div>

      {/* CLEAN DARK FOOTER */}
      <footer className="bg-[#0A1628] text-white pt-14 pb-10 px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="max-w-[1400px] mx-auto">
          <div className="grid grid-cols-3 md:grid-cols-12 gap-8 pb-10 border-b border-white/10">
            {/* Brand column */}
            <div className="col-span-3 md:col-span-4">
              <div className="flex items-center gap-2 mb-3">
                <PaperStackLogo className="w-6 h-6 shrink-0" />
                <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold tracking-tight">
                  PaperStack
                </span>
              </div>
              <p className="hidden md:block text-xs text-slate-400 leading-relaxed max-w-xs">
                Past questions, exam prep and a 5.0 CGPA calculator for Nigerian tertiary students aged 18+. School coverage is growing.
              </p>
            </div>

            {/* Directory */}
            <div className="col-span-1 md:col-span-2">
              <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3">
                DIRECTORY
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>
                  <a href="/schools" className="hover:text-white transition-colors">
                    Browse school coverage
                  </a>
                </li>
              </ul>
            </div>

            {/* Platform */}
            <div className="col-span-1 md:col-span-2">
              <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3">
                PLATFORM
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>
                  <a href="/signin" className="hover:text-white transition-colors">
                    Sign in
                  </a>
                </li>
                <li>
                  <a href="/signup" className="hover:text-white transition-colors">
                    Create account
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-white transition-colors">
                    Pricing
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div className="col-span-1 md:col-span-2">
              <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3">
                LEGAL
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>
                  <a href="/terms" className="hover:text-white transition-colors">
                    Terms
                  </a>
                </li>
                <li>
                  <a href="/privacy" className="hover:text-white transition-colors">
                    Privacy
                  </a>
                </li>
                <li>
                  <a href="/refunds" className="hover:text-white transition-colors">
                    Refunds
                  </a>
                </li>
                <li>
                  <a href="/copyright" className="hover:text-white transition-colors">
                    Copyright
                  </a>
                </li>
                <li>
                  <a href="/join-the-team" className="hover:text-white transition-colors">
                    Join the team
                  </a>
                </li>
              </ul>
            </div>

            {/* Reach us */}
            <div className="col-span-3 md:col-span-2">
              <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3">
                REACH US
              </div>
              <div className="flex flex-wrap md:flex-col gap-2">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  WhatsApp us
                </a>
                <a
                  href="mailto:support@paperstack.ng"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  support@paperstack.ng
                </a>
                <a
                  href="https://x.com/obaibiolorun"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                >
                  X @obaibiolorun
                </a>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>&copy; {new Date().getFullYear()} PaperStack</p>
            <p>PaperStack isn&apos;t affiliated with any school. For adults aged 18+. Papers are for study only.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
