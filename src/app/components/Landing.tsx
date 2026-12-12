import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Crown,
  Mail,
  MessageCircle,
  PlusSquare,
  Share,
} from 'lucide-react';
import { STUDENT_FAQS } from '@/public/faq';
import { BrowseCatalog } from '@/public/BrowseCatalog';
import { LandingAppShowcase, LandingStackyMark } from '@/app/components/LandingAppShowcase';
import { NairaAmount, NairaSymbol, NairaText } from '@/app/components/NairaSymbol';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { PaperStackScrollSection } from '@/app/components/PaperStackScrollSection';
import { useLivePricing } from '@/lib/useLivePricing';
import {
  defaultPlan,
  planFallbackNote,
  planPeriodLabel,
  type ProPlan,
} from '@/lib/pricingPlans';
import { SUPPORT_MAILTO, WHATSAPP_URL } from '@/lib/siteConfig';
import { HERO, rememberReferralCode } from '@/lib/growth';
import { SocialProof } from '@/app/components/SocialProof';

const BROWSE_DIMENSIONS = [
  { code: 'DEPT', label: 'Department' },
  { code: 'CODE', label: 'Course Code' },
  { code: 'LVL', label: '100L to 500L' },
  { code: 'REP', label: 'Repeated Topics' },
  { code: 'GPA', label: '5.0 Calculator' },
  { code: 'TIME', label: 'Exam Timetable' },
] as const;

function freeFeatures(stackyDaily: number) {
  return [
    'Read past examination papers across your department',
    'Save up to 3 courses and 3 offline papers for data-free study',
    'Preview repeated question groups across exam years',
    'Full 5.0 Semester GPA & CGPA calculator with auto-loaded credit units',
    'Import semester result sheets from PDF or photo',
    'Up to 3 Target GPA simulations every month',
    `${stackyDaily} Stacky AI explanations every day, refilled each morning`,
  ];
}

function proFeatures(stackyDaily: number) {
  return [
    'Everything in Free, with unlimited saved courses and offline papers',
    'Full Repeated Questions groups and appearance history for your courses',
    'Personalized exam timetable filtered strictly to your level and option',
    '6:00 AM exam-morning push notifications with direct past-paper links',
    'Customize exam venues or times locally when class reps post changes',
    'Save permanent semester GPA records and carryover tracking in Academic Space',
    'Unlimited Target GPA plans with CA + Exam score breakdowns',
    `${stackyDaily} Stacky AI explanations every day`,
  ];
}

const PLAN_ORDER: ProPlan['id'][] = ['exam_week', 'semester', 'full_session'];

/** Crisp tactile pinned past-question paper sheets visible across Mobile, iPad, and Desktop */
function HeroCornerPinnedSheets() {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none z-0">
      {/* Top-Left Pinned Exam Script Sheet — Visible on Mobile, iPad, and Desktop */}
      <div className="block absolute -top-3 -left-6 sm:-top-4 sm:-left-7 lg:-top-4 lg:-left-6 w-40 sm:w-52 lg:w-60 rounded-xl border border-slate-300/95 bg-[#FFFDF8] p-3 sm:p-4 shadow-[0_16px_36px_-12px_rgba(10,37,64,0.2)] -rotate-[9deg]">
        <span className="absolute top-2.5 right-4 sm:right-6 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-[#4F46E5] ring-2 ring-indigo-200 shadow-xs" />
        <div className="font-['JetBrains_Mono',monospace] text-[8px] sm:text-[9px] font-bold text-[#0A2540]/70 uppercase tracking-wider border-b border-slate-200/90 pb-1 sm:pb-1.5 mb-1.5 sm:mb-2">
          GSP 101 · 1ST SEMESTER
        </div>
        <div className="space-y-1.5">
          <div className="h-1.5 w-4/5 rounded-full bg-slate-300/85" />
          <div className="h-1.5 w-full rounded-full bg-slate-200/90" />
          <div className="hidden sm:block h-1.5 w-2/3 rounded-full bg-slate-200/80" />
        </div>
      </div>

      {/* Top-Right Pinned Exam Script Sheet — Visible on Mobile, iPad, and Desktop */}
      <div className="block absolute -top-3 -right-6 sm:-top-4 sm:-right-7 lg:-top-4 lg:-right-5 w-40 sm:w-52 lg:w-60 rounded-xl border border-slate-300/95 bg-[#FFFDF8] p-3 sm:p-4 shadow-[0_18px_40px_-12px_rgba(10,22,40,0.28)] rotate-[10deg]">
        <span className="absolute top-2.5 left-4 sm:left-6 h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-[#F59E0B] ring-2 ring-amber-200 shadow-xs" />
        <div className="font-['JetBrains_Mono',monospace] text-[8px] sm:text-[9px] font-bold text-[#0A2540]/75 uppercase tracking-wider border-b border-slate-200/90 pb-1 sm:pb-1.5 mb-1.5 sm:mb-2 text-right">
          CSC 201 · TIME: 2 HRS
        </div>
        <div className="space-y-1.5">
          <div className="h-1.5 w-3/4 ml-auto rounded-full bg-slate-300/85" />
          <div className="h-1.5 w-full rounded-full bg-slate-200/90" />
          <div className="hidden sm:block h-1.5 w-1/2 ml-auto rounded-full bg-slate-200/80" />
        </div>
      </div>

      {/* Bottom-Left Tucked Exam Sheet — Visible on Mobile, iPad, and Desktop */}
      <div className="block absolute bottom-16 -left-8 sm:bottom-14 sm:-left-8 lg:bottom-12 lg:-left-10 w-40 sm:w-48 lg:w-52 rounded-xl border border-slate-300/90 bg-[#FFFDF8] p-3 sm:p-3.5 shadow-[0_14px_30px_-12px_rgba(10,37,64,0.16)] rotate-[7deg]">
        <span className="absolute top-2.5 right-4 h-2.5 w-2.5 rounded-full bg-[#0D9488] ring-2 ring-teal-200" />
        <div className="font-['JetBrains_Mono',monospace] text-[8px] sm:text-[9px] font-bold text-[#0A2540]/70">
          MTH 101 · SECTION B
        </div>
        <div className="mt-1.5 sm:mt-2 space-y-1.5">
          <div className="h-1.5 w-5/6 rounded-full bg-slate-300/80" />
          <div className="h-1.5 w-3/5 rounded-full bg-slate-200/85" />
        </div>
      </div>
    </div>
  );
}

export function Landing() {
  useEffect(() => {
    rememberReferralCode(new URLSearchParams(window.location.search).get('ref'));
  }, []);
  const [activeInstallTab, setActiveInstallTab] = useState<'ios' | 'android'>('ios');
  const pricing = useLivePricing();
  const semesterPlan = defaultPlan(pricing);
  const planCards = PLAN_ORDER.map((id) => pricing.plans.find((plan) => plan.id === id)).filter(
    (plan): plan is ProPlan => Boolean(plan)
  );

  return (
    <div className="min-h-screen bg-white text-[#0A2540] selection:bg-[#4F46E5] selection:text-white overflow-x-clip font-[Inter,system-ui,sans-serif]">
      {/* Crisp Paper-White Top Navigation (Small-Mobile Safe — Never Cuts Off!) */}
      <header
        className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <a href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PaperStackLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-[17px] sm:text-xl font-extrabold text-[#0A2540] tracking-tight whitespace-nowrap">
              PaperStack<span className="hidden sm:inline"> Nigeria</span>
            </span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-8 text-sm font-semibold text-[#0A2540]/75"
          >
            <a href="/schools" className="hover:text-[#4F46E5] transition-colors">
              Schools &amp; Courses
            </a>
            <a href="#inside-app" className="hover:text-[#4F46E5] transition-colors">
              Inside PaperStack
            </a>
            <a href="#features" className="hover:text-[#4F46E5] transition-colors">
              How It Helps
            </a>
            <a href="#compare" className="hover:text-[#4F46E5] transition-colors">
              Free vs Pro
            </a>
            <a href="#faq" className="hover:text-[#4F46E5] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <a
              href="/signin"
              className="text-xs sm:text-sm font-bold text-[#0A2540]/85 hover:text-[#4F46E5] transition-colors px-2 py-1.5 whitespace-nowrap"
            >
              Sign in
            </a>
            <a
              href="/welcome"
              className="inline-flex items-center gap-1 rounded-full bg-[#0A2540] hover:bg-[#4F46E5] text-white px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-extrabold transition-colors shadow-xs whitespace-nowrap"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5 hidden min-[380px]:inline" strokeWidth={2.5} />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section: Authentic PaperStack Flyer Split (Crisp Paper Left + Diagonal Midnight Stage Right + Pinned Sheets) */}
      <section className="relative bg-gradient-to-b from-[#F8FAFC] via-white to-[#F1F5F9] pt-16 sm:pt-20 lg:pt-24 pb-28 sm:pb-32 px-4 sm:px-6 overflow-hidden">
        {/* Diagonal Midnight-Navy Right Backdrop Panel (Direct signature from your original PaperStack Flyer!) */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute top-0 bottom-0 right-0 w-[47%] bg-[#0A1628]"
          style={{
            clipPath: 'polygon(11% 0%, 100% 0%, 100% 100%, 0% 100%)',
          }}
        >
          <div
            className="absolute right-0 bottom-0 h-72 w-72 opacity-[0.16]"
            style={{
              backgroundImage: 'radial-gradient(#6366F1 1.5px, transparent 1.5px)',
              backgroundSize: '16px 16px',
            }}
          />
        </div>

        {/* Subtle Pinned Past-Question Sheets at the Hero Corners */}
        <HeroCornerPinnedSheets />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Crisp Paper Column */}
          <div className="lg:col-span-6 text-left">
            <div className="inline-flex items-center gap-2 border-b-2 border-[#4F46E5] pb-1 font-['JetBrains_Mono',monospace] text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5] mb-5">
              <span>Past Questions · Repeated Topics · 5.0 CGPA</span>
            </div>

            <h1 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-4xl sm:text-6xl xl:text-[4.1rem] font-extrabold tracking-[-0.035em] leading-[1.05] text-[#0A2540] mb-6 break-words">
              {HERO.titleLead}
              <span className="block mt-2 font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5] tracking-[-0.02em]">
                {HERO.titleAccent}
              </span>
            </h1>

            <p className="text-base sm:text-lg lg:text-xl text-slate-600 max-w-xl leading-relaxed mb-8">
              {HERO.sub}
            </p>
            <SocialProof tone="landing" />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 max-w-lg">
              <a
                href="/welcome"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] text-white px-7 py-4 text-base font-extrabold transition-all shadow-[0_14px_30px_-10px_rgba(79,70,229,0.55)]"
              >
                <span>Start Reading Free</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2.75} />
              </a>
              <a
                href="#inside-app"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white hover:border-[#0A2540] text-[#0A2540] px-6 py-4 text-base font-bold transition-colors"
              >
                <span>See Inside PaperStack</span>
              </a>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200/90 grid grid-cols-3 gap-4 max-w-lg">
              <div>
                <div className="font-['JetBrains_Mono',monospace] text-xl sm:text-2xl font-extrabold text-[#0A2540]">
                  <NairaSymbol />0
                </div>
                <div className="text-xs font-medium text-slate-500 mt-0.5">Past question papers</div>
              </div>
              <div>
                <div className="font-['JetBrains_Mono',monospace] text-xl sm:text-2xl font-extrabold text-[#4F46E5]">
                  5.00
                </div>
                <div className="text-xs font-medium text-slate-500 mt-0.5">Auto-unit GPA scale</div>
              </div>
              <div>
                <div className="font-['JetBrains_Mono',monospace] text-xl sm:text-2xl font-extrabold text-emerald-600">
                  Offline
                </div>
                <div className="text-xs font-medium text-slate-500 mt-0.5">Read without data</div>
              </div>
            </div>
          </div>

          {/* Right Art-Directed Composition: Nigerian Study Trio + Stacked Exam Scripts + Live App Callouts */}
          <div className="lg:col-span-6 relative">
            <div className="relative mx-auto max-w-xl">
              {/* Crisp Tucked Exam Paper Sheet Behind Photo Frame (Visible on Mobile, iPad, and Desktop) */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute -top-4 right-3 sm:-top-5 sm:right-6 w-44 sm:w-52 rounded-xl border border-slate-300 bg-[#FFFDF8] px-3.5 py-2.5 shadow-md rotate-[5deg] z-0"
              >
                <div className="font-['JetBrains_Mono',monospace] text-[8px] sm:text-[9px] font-bold text-[#0A2540]/75 uppercase tracking-wider">
                  ITE 403 · QUESTION 1 (10 MARKS)
                </div>
                <div className="mt-1 space-y-1">
                  <div className="h-1 w-4/5 rounded-full bg-slate-300/80" />
                  <div className="h-1 w-3/5 rounded-full bg-slate-200" />
                </div>
              </div>

              <div className="relative z-10 overflow-hidden rounded-[2rem] border border-slate-800/80 bg-[#0A1628] shadow-[0_30px_80px_-20px_rgba(10,22,40,0.5)]">
                <img
                  src="/landing/hero-study-group.jpg"
                  alt="Nigerian university students revising past examination questions together on PaperStack"
                  width={1440}
                  height={810}
                  loading="eager"
                  className="w-full h-[290px] sm:h-[360px] object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0A1628] via-[#0A1628]/60 to-transparent"
                />

                {/* Tactile Stacked Course Paper Labels inside bottom of frame */}
                <div className="relative z-10 px-4 sm:px-5 pb-4 -mt-8 flex flex-wrap items-center gap-2">
                  {[
                    { code: 'ITE 403', session: '2025/2026' },
                    { code: 'MCB 201', session: '2024/2025' },
                    { code: 'GSP 201', session: '2024/2025' },
                  ].map((folder) => (
                    <span
                      key={folder.code}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A2540] shadow-xs font-['JetBrains_Mono',monospace]"
                    >
                      <span>{folder.code}</span>
                      <span className="text-slate-500 font-normal">({folder.session})</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Floating Top-Right Callout Pill */}
              <div className="hidden sm:flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[#0A2540] shadow-xl absolute -top-5 -right-3 z-20">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5] font-['JetBrains_Mono',monospace] text-xs font-extrabold">
                  3×
                </div>
                <div>
                  <div className="text-xs font-extrabold leading-tight">Repeated Question Spotted</div>
                  <div className="text-[11px] text-slate-500 font-['JetBrains_Mono',monospace]">
                    2023 · 2024 · 2025 Exams
                  </div>
                </div>
              </div>

              {/* Overlapping Dark-Mode App Preview Card */}
              <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-8 sm:-left-5 z-20 rounded-2xl border border-white/15 bg-[#0E1118] p-4 text-white shadow-2xl sm:max-w-[295px]">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[10px] font-bold text-emerald-300">
                    FIRST CLASS TRACK
                  </span>
                  <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold text-white">
                    4.58 / 5.00
                  </span>
                </div>
                <p className="text-xs font-semibold text-white/90 leading-snug mb-2.5">
                  Auto-loaded 21 department credit units &amp; matched 4 repeated questions for tomorrow’s paper.
                </p>
                <div className="flex items-center gap-2 border-t border-white/10 pt-2.5">
                  <LandingStackyMark size={22} mood="happy" />
                  <span className="text-[11px] font-bold text-indigo-300">
                    Stacky ready · Standard or Pidgin
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Docked Browse Strip Straddling Hero Seam (Inspired directly by your PaperStack Flyer bottom bar!) */}
      <div className="relative z-30 -mt-14 sm:-mt-16 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto rounded-[1.75rem] border border-slate-200 bg-white p-5 sm:p-6 shadow-[0_22px_50px_-20px_rgba(10,37,64,0.16)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4F46E5]" aria-hidden="true" />
              <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-sm font-extrabold text-[#0A2540]">
                What you can browse:
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2">
              {BROWSE_DIMENSIONS.map((item) => (
                <a
                  key={item.code}
                  href={
                    item.code === 'DEPT' || item.code === 'CODE' || item.code === 'LVL'
                      ? '#browse'
                      : '#inside-app'
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-[#F8FAFC] hover:border-[#4F46E5] hover:bg-indigo-50/40 px-3 py-2 text-xs font-bold text-[#0A2540] transition-colors"
                >
                  <span className="font-['JetBrains_Mono',monospace] text-[10px] font-extrabold text-[#4F46E5]">
                    {item.code}
                  </span>
                  <span className="truncate">{item.label}</span>
                </a>
              ))}
            </div>

            <a
              href="/schools"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2540] hover:bg-[#4F46E5] text-white px-4 py-2.5 text-xs font-extrabold transition-colors shrink-0"
            >
              <span>Browse Schools</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* 3-Phone Spotlight Interactive Showcase */}
      <LandingAppShowcase />

      {/* Scroll-Driven Tilted Physics Paper Stack Section (01 -> 02 -> 03 -> 04) */}
      <PaperStackScrollSection />

      {/* Public School & Course Directory (SEO Prerendered) */}
      <BrowseCatalog />

      {/* Free vs Pro Comparison & Plans */}
      <section id="compare" className="py-20 sm:py-28 px-4 sm:px-6 bg-white border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-3xl mb-14">
            <p className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              Honest Student Pricing
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-5xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] mb-4">
              Past questions stay free.{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                Pro runs your semester.
              </span>
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Read past papers and calculate your GPA without paying a kobo. Upgrade to Pro when you want full repeated-question groups, 6:00 AM exam-morning alerts, unlimited offline papers, and 10× more daily Stacky help.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {/* Free Card */}
            <div className="rounded-[2rem] bg-[#F8FAFC] border border-slate-200 p-7 sm:p-10 flex flex-col justify-between">
              <div>
                <div className="flex flex-col items-start gap-3 mb-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Always Open
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl font-extrabold text-[#0A2540]">
                      PaperStack Free
                    </h3>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-white px-4 py-1.5 font-['JetBrains_Mono',monospace] text-sm font-extrabold text-[#0A2540]">
                    <NairaSymbol />0 Forever
                  </span>
                </div>

                <ul className="space-y-3.5 my-7 border-t border-slate-200/80 pt-7">
                  {freeFeatures(pricing.stacky.freeDailyLimit).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-slate-700">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/welcome"
                className="w-full py-4 rounded-2xl border border-slate-300 bg-white hover:bg-[#0A2540] hover:border-[#0A2540] hover:text-white text-[#0A2540] font-extrabold text-sm sm:text-base transition-colors text-center"
              >
                Create Free Account
              </a>
            </div>

            {/* Pro Card */}
            <div className="rounded-[2rem] bg-[#0A2540] text-white border-2 border-[#4F46E5] p-7 sm:p-10 shadow-[0_26px_60px_-24px_rgba(10,37,64,0.45)] flex flex-col justify-between relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 h-44 w-44 opacity-[0.14]"
                style={{
                  backgroundImage: 'radial-gradient(#818CF8 1.5px, transparent 1.5px)',
                  backgroundSize: '14px 14px',
                }}
              />
              <div className="relative z-10">
                <div className="flex flex-col items-start gap-3 mb-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-amber-300 font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-wider mb-1">
                      <Crown className="w-3.5 h-3.5" /> {semesterPlan.name} · Recommended
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl font-extrabold text-white">
                      PaperStack Pro
                    </h3>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-['JetBrains_Mono',monospace] text-3xl font-extrabold text-white tracking-tight">
                      <NairaAmount amount={semesterPlan.amount} />
                    </div>
                    <div className="text-xs font-bold text-indigo-300 mt-0.5">full semester</div>
                  </div>
                </div>

                <ul className="space-y-3.5 my-7 border-t border-white/12 pt-7">
                  {proFeatures(pricing.stacky.proDailyLimit).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-white/90">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#4F46E5]/35 text-indigo-200">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/welcome"
                className="relative z-10 w-full py-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-500 text-white font-extrabold text-sm sm:text-base transition-colors flex items-center justify-center gap-2"
              >
                <span>Start with Pro</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
              </a>
            </div>
          </div>

          {/* 3 Duration Cards */}
          <div className="mt-12">
            <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl sm:text-2xl font-extrabold text-[#0A2540] tracking-tight mb-2">
              Pick how long you want Pro active
            </h3>
            <p className="text-sm sm:text-base text-slate-600 mb-6 max-w-2xl">
              Most students choose Semester so CA tests, daily Stacky revision, and the entire exam timetable stay covered even when dates shift. Exam Week is a 7-day cram pass, and Full Session covers both 1st and 2nd semester.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              {planCards.map((plan) => {
                const highlighted = plan.id === semesterPlan.id;
                const orderClass =
                  plan.id === 'semester'
                    ? 'order-1 sm:order-2'
                    : plan.id === 'exam_week'
                      ? 'order-2 sm:order-1'
                      : 'order-3';
                const note = planFallbackNote(plan);
                return (
                  <a
                    key={plan.id}
                    href="/welcome"
                    className={`rounded-3xl p-6 flex flex-col justify-between min-w-0 transition-all ${orderClass} ${highlighted
                      ? 'bg-[#0A2540] text-white border-2 border-[#4F46E5] shadow-xl'
                      : 'bg-[#F8FAFC] text-[#0A2540] border border-slate-200 hover:border-[#4F46E5]/50'
                      }`}
                  >
                    <div>
                      <div className="mb-4">
                        <div
                          className={`font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider ${highlighted ? 'text-amber-300' : 'text-[#4F46E5]'
                            }`}
                        >
                          <NairaText text={plan.tagline} />
                        </div>
                        <h4 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl font-extrabold mt-1">
                          {plan.name}
                        </h4>
                      </div>
                      <div className="font-['JetBrains_Mono',monospace] text-3xl font-extrabold tracking-tight">
                        <NairaAmount amount={plan.amount} />
                      </div>
                      <p
                        className={`text-xs font-bold uppercase tracking-wider mt-1 ${highlighted ? 'text-indigo-200' : 'text-slate-500'
                          }`}
                      >
                        {planPeriodLabel(plan)}
                      </p>
                      <p
                        className={`text-sm mt-4 leading-relaxed ${highlighted ? 'text-white/90' : 'text-slate-700'
                          }`}
                      >
                        <NairaText text={plan.detail} />
                      </p>
                      {note && (
                        <p
                          className={`text-xs mt-3 leading-relaxed ${highlighted ? 'text-white/65' : 'text-slate-500'
                            }`}
                        >
                          <NairaText text={note} />
                        </p>
                      )}
                    </div>
                    <span
                      className={`mt-6 inline-flex items-center justify-center w-full py-3 rounded-xl text-sm font-extrabold ${highlighted
                        ? 'bg-[#4F46E5] text-white'
                        : 'bg-white border border-slate-200 text-[#0A2540]'
                        }`}
                    >
                      Choose {plan.name}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Student FAQ Section */}
      <section id="faq" className="py-20 sm:py-28 px-4 sm:px-6 bg-[#F8FAFC] border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4">
            <p className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              Student FAQ
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-4xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.1] mb-4">
              Questions students ask before signing up.
            </h2>
            <p className="text-base text-slate-600 leading-relaxed mb-6">
              Straight answers on past papers, departmental course units, Stacky limits, and offline access.
            </p>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="text-sm font-extrabold text-[#0A2540] mb-1">
                Want your department’s papers added faster?
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                Message the PaperStack team on WhatsApp to request courses or contribute clean past scripts from your class.
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A2540] hover:bg-[#4F46E5] text-white px-4 py-2.5 text-xs font-bold transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>Chat with us on WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-3.5">
            {STUDENT_FAQS.map((faq, index) => (
              <details
                key={faq.question}
                open={index === 0}
                className="group rounded-2xl border border-slate-200 bg-white open:border-[#4F46E5]/40 open:shadow-xs transition-all overflow-hidden"
              >
                <summary className="px-6 py-5 cursor-pointer font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[#0A2540] text-base sm:text-lg list-none flex items-center justify-between gap-4">
                  <span>{faq.question}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-6 pb-6 text-sm sm:text-base text-slate-600 leading-relaxed border-t border-slate-100 pt-4">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Home Screen Web App Guide */}
      <section id="install" className="py-20 sm:py-28 px-4 sm:px-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <p className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
                Zero Phone Storage Needed
              </p>
              <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-5xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08]">
                Put PaperStack on your phone home screen in 3 taps.
              </h2>
            </div>

            <div className="inline-flex rounded-2xl border border-slate-200 bg-[#F8FAFC] p-1.5 self-start">
              <button
                type="button"
                onClick={() => setActiveInstallTab('ios')}
                className={`px-5 py-2.5 text-xs sm:text-sm font-extrabold rounded-xl transition-all ${activeInstallTab === 'ios'
                  ? 'bg-[#0A2540] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A2540]'
                  }`}
              >
                iPhone (Safari)
              </button>
              <button
                type="button"
                onClick={() => setActiveInstallTab('android')}
                className={`px-5 py-2.5 text-xs sm:text-sm font-extrabold rounded-xl transition-all ${activeInstallTab === 'android'
                  ? 'bg-[#0A2540] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0A2540]'
                  }`}
              >
                Android (Chrome)
              </button>
            </div>
          </div>

          <div className="rounded-[2.25rem] border border-slate-200 bg-[#F8FAFC] p-6 sm:p-10">
            {activeInstallTab === 'ios' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7 space-y-7">
                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      01
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Open Safari on your iPhone
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Visit <strong className="font-bold text-[#4F46E5]">paperstack.ng</strong> inside Safari so iOS enables full-screen web app installation and push alerts.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      02
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Tap the Share button
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed flex items-center flex-wrap gap-1.5">
                        Tap <Share className="w-4 h-4 text-[#4F46E5] inline" /> <strong>Share</strong> on the bottom Safari toolbar.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      03
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Select Add to Home Screen
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed flex items-center flex-wrap gap-1.5">
                        Scroll down and tap <PlusSquare className="w-4 h-4 text-[#4F46E5] inline" /> <strong>Add to Home Screen</strong>. PaperStack launches like a native iOS app.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 flex justify-center">
                  <div className="w-full max-w-[360px] rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
                    <img
                      src="/ios-guide.png"
                      alt="iPhone Add to Home Screen guide for PaperStack"
                      loading="lazy"
                      className="w-full h-auto rounded-2xl object-contain"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7 space-y-7">
                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      01
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Open Chrome on Android
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Open <strong className="font-bold text-[#4F46E5]">paperstack.ng</strong> in Google Chrome or Microsoft Edge.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      02
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Open the browser menu
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Tap the <strong>three-dot menu (⋮)</strong> in the top-right corner of Chrome.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold h-9 w-9 rounded-xl bg-[#0A2540] text-white flex items-center justify-center shrink-0 mt-0.5">
                      03
                    </span>
                    <div>
                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1">
                        Tap Install App
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> for instant offline library access.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 flex justify-center">
                  <div className="w-full max-w-[360px] rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
                    <img
                      src="/android-guide.png"
                      alt="Android Install App guide for PaperStack"
                      loading="lazy"
                      className="w-full h-auto rounded-2xl object-contain"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Organized Bento / Multi-Column Footer (Structured 2-Column Grid + Action Pills on Mobile, 12-Col on Desktop!) */}
      <footer className="bg-[#0A1628] text-white pt-14 sm:pt-16 pb-10 px-4 sm:px-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-12 gap-8 pb-10 border-b border-white/10">
            {/* Brand Card spans full width on mobile, 5 cols on desktop */}
            <div className="col-span-2 md:col-span-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <PaperStackLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
                  <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg sm:text-xl font-extrabold tracking-tight">
                    PaperStack Nigeria
                  </span>
                </div>
                <span className="rounded-full bg-[#4F46E5]/20 border border-[#818CF8]/30 px-2.5 py-0.5 font-['JetBrains_Mono',monospace] text-[10px] font-bold text-indigo-300">
                  WEB APP
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                Past examination questions, repeated-topic intelligence, 5.0 GPA planning, and Stacky study support for Nigerian undergraduates.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="/welcome"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-500 text-white px-4 py-2.5 text-xs font-extrabold transition-colors"
                >
                  <span>Open Free Account</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                </a>
                <a
                  href="/schools"
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white px-3.5 py-2.5 text-xs font-bold transition-colors"
                >
                  <span>Browse Schools</span>
                </a>
              </div>
            </div>

            {/* Column 1 on Mobile Left, 2 cols on Desktop */}
            <div className="col-span-1 md:col-span-2 pt-1">
              <div className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-3.5">
                Directory
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li>
                  <a href="/schools" className="hover:text-white transition-colors">
                    All Schools
                  </a>
                </li>
                <li>
                  <a href="/unn" className="hover:text-white transition-colors">
                    UNN Past Questions
                  </a>
                </li>
                <li>
                  <a href="#inside-app" className="hover:text-white transition-colors">
                    Inside PaperStack
                  </a>
                </li>
                <li>
                  <a href="#install" className="hover:text-white transition-colors">
                    Add to Home Screen
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 2 on Mobile Right, 2 cols on Desktop */}
            <div className="col-span-1 md:col-span-2 pt-1">
              <div className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-3.5">
                Platform
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li>
                  <a href="/signin" className="hover:text-white transition-colors">
                    Sign In
                  </a>
                </li>
                <li>
                  <a href="/signup" className="hover:text-white transition-colors">
                    Create Account
                  </a>
                </li>
                <li>
                  <a href="#compare" className="hover:text-white transition-colors">
                    Free vs Pro
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white transition-colors">
                    Student FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Support & Quick Action Pills spanning 2 cols on Mobile, 3 cols on Desktop */}
            <div className="col-span-2 md:col-span-3 pt-1">
              <div className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-3.5">
                Reach Us Directly
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-2.5">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">WhatsApp us</span>
                </a>
                <a
                  href={SUPPORT_MAILTO}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                  <span className="truncate">Email Support</span>
                </a>
                <a
                  href="https://x.com/obaibiolorun"
                  target="_blank"
                  rel="noreferrer"
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center md:justify-start gap-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <span className="font-['JetBrains_Mono',monospace] text-indigo-300">𝕏</span>
                  <span className="truncate">@obaibiolorun</span>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col gap-3 text-xs text-slate-400">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <p>&copy; {new Date().getFullYear()} PaperStack Nigeria. All rights reserved.</p>
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-semibold">
                <a href="/terms" className="hover:text-white transition-colors">
                  Terms
                </a>
                <a href="/privacy" className="hover:text-white transition-colors">
                  Privacy
                </a>
                <a href="/copyright" className="hover:text-white transition-colors">
                  Copyright
                </a>
              </div>
            </div>
            <p className="text-center sm:text-left text-[11px] text-slate-500">
              PaperStack isn&apos;t affiliated with any school. Papers are for study only.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
