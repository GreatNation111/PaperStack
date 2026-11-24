import { motion } from 'motion/react';
import {
  ChevronRight,
  Share,
  PlusSquare,
  Search,
  ShieldCheck,
  Calculator,
  Calendar,
  Target,
  CheckCircle2,
  Crown,
  BookOpen,
} from 'lucide-react';
import { useState } from 'react';
import { STUDENT_FAQS } from '@/public/faq';
import { BrowseCatalog } from '@/public/BrowseCatalog';
import { useLivePricing } from '@/lib/useLivePricing';
import { defaultPlan, formatNaira, planFallbackNote, planPeriodLabel, type ProPlan } from '@/lib/pricingPlans';
import { SUPPORT_MAILTO, WHATSAPP_URL } from '@/lib/siteConfig';

const CORE_PLATFORM_PILLARS = [
  {
    icon: BookOpen,
    badge: 'Free Forever',
    title: 'Find Past Questions for Your Exact Courses',
    description:
      'Search by course code or choose your level to read complete examination question papers from previous academic sessions. No missing pages, blurry photos, or dead links.',
    highlights: [
      'Search by the course code on your timetable',
      'Organised by academic session and semester',
      'Download or save papers to your offline library',
    ],
  },
  {
    icon: Calculator,
    badge: 'Free Calculator',
    title: 'Calculate Semester GPA and CGPA Easily',
    description:
      'Select your department, level, and semester, and PaperStack automatically fills in the courses and official credit units. Enter your grades to see your GPA instantly on the 5.0 scale.',
    highlights: [
      'Loads matching departmental courses and credit units',
      'Supports result PDF and grade photo import',
      'Safely keeps your entered numbers if the page reloads',
    ],
  },
  {
    icon: Target,
    badge: 'Academic Space',
    title: 'Know What Grades You Need for Your Target Degree',
    description:
      'Set your target CGPA (First Class, 2:1, or 2:2) to find out what GPA you must earn across your remaining semesters, and see recommended A/B/C combinations per course.',
    highlights: [
      'Calculates required GPA across remaining semesters',
      'Shows minimum exam scores needed after your CA score',
      '3 free target simulations every month',
    ],
  },
  {
    icon: Calendar,
    badge: 'Personalized Timetable',
    title: 'Track Only the Exams That Apply to You',
    description:
      'Official faculty timetables are crowded with every level and option. PaperStack filters out other departments and options so you only see your own examination dates, times, and venues.',
    highlights: [
      'Filters official schedule to your department, level, and option',
      'Shows live countdown to your next upcoming paper',
      'Daily 6:00 AM exam-day notifications on Pro',
    ],
  },
];

function freeFeatures(stackyDaily: number) {
  return [
    'Search and read all department past questions',
    'Save papers to your offline library for reading without data',
    'See questions that appear repeatedly across exam years',
    'Full Semester GPA & CGPA calculator (5.0 scale)',
    'Automatic course and credit unit loading for your department',
    'Import semester results from PDF or photo',
    'Unfinished calculations stay saved if your screen turns off or reloads',
    'Up to 3 Target GPA simulations per month',
    'Personal timetable preview with next-paper countdown',
    `${stackyDaily} Stacky explanations a day, back every morning`,
  ];
}

function proFeatures(stackyDaily: number) {
  return [
    'Everything included in Free',
    'Save permanent semester GPA records to your cloud profile',
    'Automatic carryover course tracking and alerts',
    'Unlimited Target GPA planning and CA/Exam score breakdowns',
    'Full interactive timetable filtered to your level and option',
    'Add personal revision blocks and study reminders',
    'Adjust exam venues or times locally when class reps announce venue changes',
    'Daily 6:00 AM morning exam reminders with one-tap link to past papers',
    `${stackyDaily} Stacky explanations a day`,
  ];
}

const PLAN_ORDER: ProPlan['id'][] = ['exam_week', 'semester', 'full_session'];

export function Landing() {
  const [activeInstallTab, setActiveInstallTab] = useState<'ios' | 'android'>('ios');
  const pricing = useLivePricing();
  const semesterPlan = defaultPlan(pricing);
  const planCards = PLAN_ORDER.map((id) => pricing.plans.find((plan) => plan.id === id)).filter((plan): plan is ProPlan => Boolean(plan));

  return (
    <div className="min-h-screen bg-white selection:bg-[#4F46E5] selection:text-white overflow-x-hidden font-[Inter,system-ui,sans-serif]">
      {/* Navigation */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 bg-white/85 backdrop-blur-md border-b border-gray-200/60"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img src="/pwa-192x192.png" alt="PaperStack Logo" className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0" />
            <span className="text-base sm:text-xl font-bold text-[#0A2540] tracking-tight truncate">PaperStack Nigeria</span>
          </div>
          <div className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#0A2540]/80">
            <a href="/schools" className="hover:text-[#4F46E5] transition-colors">Past Questions</a>
            <a href="#features" className="hover:text-[#4F46E5] transition-colors">Features</a>
            <a href="#compare" className="hover:text-[#4F46E5] transition-colors">Free vs Pro</a>
            <a href="#faq" className="hover:text-[#4F46E5] transition-colors">Student FAQ</a>
            <a href="#install" className="hover:text-[#4F46E5] transition-colors">Install App</a>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <a
              href="/signin"
              className="text-[#0A2540] font-semibold hover:text-[#4F46E5] transition-colors hidden sm:block"
            >
              Sign In
            </a>
            <a
              href="/welcome"
              className="bg-[#0A2540] text-white px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full font-semibold hover:bg-[#4F46E5] transition-all shadow-md active:scale-95 flex items-center gap-1 text-sm sm:text-base"
            >
              Get Started <ChevronRight className="w-4 h-4 hidden sm:block" strokeWidth={2.5} />
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-44 lg:pb-28 px-4 sm:px-6 flex flex-col items-center text-center">
        {/* Background Image with Frosted Glass */}
        <div
          className="absolute inset-0 z-0 bg-cover bg-[center_top_20%] bg-no-repeat before:content-[''] before:absolute before:inset-0 before:bg-[rgba(255,255,255,0.72)] before:backdrop-blur-[2px] before:brightness-105"
          style={{ backgroundImage: 'url(https://res.cloudinary.com/dpwx4djzx/image/upload/v1772657123/background-image_yiva8m.jpg)' }}
        />

        <div className="relative z-10 max-w-4xl mx-auto flex flex-col items-center">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 py-2 rounded-full bg-white/80 backdrop-blur-md border border-indigo-100 text-[#4F46E5] font-semibold text-sm mb-8 shadow-sm max-w-full text-center"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4F46E5] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#4F46E5]"></span>
            </span>
            Past Questions · Semester GPA Calculator · Exam Timetable
          </motion.div>

          <motion.h1
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-black text-[#0A2540] tracking-tight leading-[1.05] mb-6 drop-shadow-sm break-words"
          >
            PaperStack Nigeria
            <span className="block mt-3 text-3xl sm:text-4xl lg:text-5xl text-transparent bg-clip-text bg-gradient-to-r from-[#4F46E5] to-[#F59E0B]">
              Walk in prepared.
            </span>
          </motion.h1>

          <motion.p
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg lg:text-xl text-[#0A2540]/85 max-w-3xl leading-relaxed mb-10 font-medium bg-white/60 rounded-2xl p-4 sm:p-5 backdrop-blur-sm border border-white/60"
          >
            Past questions for students across Nigeria. Revise with real papers, calculate your GPA, and walk into every exam prepared.
          </motion.p>

          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center gap-4 w-full justify-center"
          >
            <a
              href="/welcome"
              className="w-full sm:w-auto px-8 py-4 bg-[#0A2540] text-white rounded-2xl font-bold text-lg hover:bg-[#4F46E5] transition-all shadow-xl hover:shadow-[#4F46E5]/20 active:scale-95 flex items-center justify-center gap-2"
            >
              Start Reading Past Questions <ChevronRight className="w-5 h-5" />
            </a>
            <a
              href="#features"
              className="w-full sm:w-auto px-7 py-4 bg-white/90 text-[#0A2540] border border-[#0A2540]/15 rounded-2xl font-bold text-base hover:border-[#4F46E5] hover:text-[#4F46E5] transition-all shadow-sm flex items-center justify-center gap-2"
            >
              Explore Calculator & Timetable
            </a>
          </motion.div>

          <motion.p
                        initial={false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="text-sm text-[#0A2540]/60 mt-4 font-medium"
          >
            Works directly in your phone or laptop browser. No download required.
          </motion.p>
          <motion.a
            href="#install"
                        initial={false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-full bg-[#4F46E5]/10 text-[#4F46E5] text-sm font-semibold hover:bg-[#4F46E5]/20 transition-colors"
          >
            Add to your home screen in 3 taps ↓
          </motion.a>
        </div>
      </section>

      <BrowseCatalog />

      {/* Complete Feature Grid */}
      <section id="features" className="py-24 px-6 bg-white border-t border-slate-100">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-extrabold uppercase tracking-wider mb-4">
              Everything in One Place
            </span>
            <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-5">
              Past questions, GPA calculation, and your exam dates.
            </h2>
            <p className="text-lg text-[#64748B] leading-relaxed">
              PaperStack is built to save you time. Pick your department and find what you need without asking in ten different class chats.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {CORE_PLATFORM_PILLARS.map((pillar, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-slate-200/90 bg-[#F8FAFC] p-7 sm:p-9 flex flex-col justify-between hover:border-[#4F46E5]/40 hover:shadow-lg transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-[#0A2540] text-white flex items-center justify-center shadow-md">
                      <pillar.icon className="w-7 h-7" />
                    </div>
                    <span className="px-3.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-bold border border-indigo-100">
                      {pillar.badge}
                    </span>
                  </div>
                  <h3 className="text-2xl font-extrabold text-[#0A2540] mb-3">{pillar.title}</h3>
                  <p className="text-[#475569] leading-relaxed mb-6">{pillar.description}</p>
                </div>

                <ul className="space-y-2.5 pt-5 border-t border-slate-200/80">
                  {pillar.highlights.map((item, itemIdx) => (
                    <li key={itemIdx} className="flex items-start gap-2.5 text-sm font-medium text-[#0A2540]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Workflow Callout Strip */}
          <div className="mt-12 rounded-3xl bg-gradient-to-r from-[#0A2540] to-[#1E293B] text-white p-7 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
                Fast & Accurate Calculation
              </div>
              <h3 className="text-2xl font-bold">
                Never calculate credit units by hand again.
              </h3>
              <p className="text-white/75 text-sm sm:text-base leading-relaxed">
                Choose your department and level to get your exact list of registered courses with official credit units. Just type in your letter grades (A–F) or import your result PDF to see your semester GPA and CGPA.
              </p>
            </div>
            <a
              href="/welcome"
              className="shrink-0 px-6 py-3.5 rounded-2xl bg-[#4F46E5] hover:bg-indigo-500 text-white font-bold text-sm sm:text-base transition-all shadow-lg flex items-center gap-2"
            >
              Try Free Calculator <ChevronRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Why PaperStack Exists Section */}
      <section className="py-24 px-6 bg-[#0A2540] text-white relative overflow-hidden">
        {/* Decorative Blobs */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-[#4F46E5] rounded-full mix-blend-multiply filter blur-[128px] opacity-40 translate-x-[-50%] translate-y-[-50%] pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#F59E0B] rounded-full mix-blend-multiply filter blur-[128px] opacity-20 translate-x-[50%] translate-y-[50%] pointer-events-none" />

        <div className="max-w-7xl mx-auto relative z-10 text-center mb-16">
          <h2 className="text-3xl lg:text-5xl font-bold mb-6">No more hunting through WhatsApp chats.</h2>
          <p className="text-lg text-white/70 max-w-3xl mx-auto leading-relaxed">
            Exam is next week and you are scrolling through 500 unread messages looking for a past paper someone sent three months ago. PaperStack organizes everything cleanly so you can focus on studying.
          </p>
        </div>

        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 relative z-10">
          {[
            {
              icon: Search,
              title: 'Find papers in seconds',
              desc: 'Type your course code or pick your level. Open and read full question papers without begging classmates for photos.',
            },
            {
              icon: ShieldCheck,
              title: 'Complete, legible papers',
              desc: 'Readable questions organized by academic year. No blurry camera shots with missing pages or cropped-out questions.',
            },
            {
              icon: Calendar,
              title: 'Only your exam dates',
              desc: 'See your specific exam venues and times without deciphering huge, confusing faculty spreadsheets.',
            },
          ].map((feature, i) => (
            <div key={i} className="bg-white/5 border border-white/10 rounded-3xl p-8 hover:bg-white/10 transition-colors">
              <div className="w-14 h-14 bg-[#4F46E5] rounded-2xl flex items-center justify-center mb-6 shadow-lg shadow-[#4F46E5]/20">
                <feature.icon className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-xl font-bold mb-3">{feature.title}</h3>
              <p className="text-white/60 leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Free vs Pro Comparison Section */}
      <section id="compare" className="py-24 px-6 bg-[#F8FAFC] border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-700 text-xs font-extrabold uppercase tracking-wider mb-4">
              <Crown className="w-3.5 h-3.5" /> Honest Access
            </span>
            <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-4">
              Past questions stay free. Pro is for your exams.
            </h2>
            <p className="text-lg text-[#64748B]">
              Read papers and calculate your GPA without paying. Pro adds your timetable, morning reminders, and more Stacky help.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {/* Free Plan Card */}
            <div className="rounded-3xl bg-white border border-slate-200 p-8 sm:p-10 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex flex-col items-start gap-3 mb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0 w-full sm:flex-1">
                    <h3 className="text-2xl font-black text-[#0A2540]">PaperStack Free</h3>
                    <p className="text-sm text-[#64748B] font-medium">For daily studying and GPA calculations</p>
                  </div>
                  <span className="max-w-full whitespace-normal px-4 py-1.5 rounded-full bg-slate-100 text-[#0A2540] text-sm font-extrabold sm:shrink-0">
                    ₦0 Forever
                  </span>
                </div>

                <ul className="space-y-3.5 my-8">
                  {freeFeatures(pricing.stacky.freeDailyLimit).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-[#334155]">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/welcome"
                className="w-full py-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#0A2540] font-bold text-base transition-colors text-center"
              >
                Start for Free
              </a>
            </div>

            {/* Pro Plan Card */}
            <div className="rounded-3xl bg-[#0A2540] text-white border-2 border-[#4F46E5] p-8 sm:p-10 shadow-xl flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-[#4F46E5] rounded-full filter blur-[100px] opacity-30 pointer-events-none" />
              <div className="relative z-10">
                <div className="flex flex-col items-start gap-3 mb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0 w-full sm:flex-1">
                    <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider mb-1">
                      <Crown className="w-4 h-4" /> {semesterPlan.name}
                    </div>
                    <h3 className="text-2xl font-black text-white">PaperStack Pro</h3>
                    <p className="text-sm text-white/70 font-medium">Timetable, reminders, and more Stacky help</p>
                  </div>
                  <div className="max-w-full sm:text-right sm:shrink-0">
                    <div className="text-3xl font-black text-white tracking-tight">{formatNaira(semesterPlan.amount)}</div>
                    <div className="text-xs font-bold text-amber-300 mt-1">a semester</div>
                  </div>
                </div>

                <ul className="space-y-3.5 my-8">
                  {proFeatures(pricing.stacky.proDailyLimit).map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-white/90">
                      <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/welcome"
                className="relative z-10 w-full py-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-500 text-white font-bold text-base transition-all shadow-lg flex items-center justify-center gap-2"
              >
                Get Started with Pro
              </a>
            </div>
          </div>

          <div className="mt-10">
            <h3 className="text-xl sm:text-2xl font-black text-[#0A2540] tracking-tight mb-2">Pick how long you need Pro</h3>
            <p className="text-sm sm:text-base text-[#64748B] mb-6 max-w-2xl">
              Semester is the one most students pick — it covers your CA tests, daily Stacky study, and your full exam timetable even if dates shift. Exam Week is a 7-day cram pass, and Full Session covers both 1st and 2nd semester.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              {planCards.map((plan) => {
                const highlighted = plan.id === semesterPlan.id;
                const orderClass = plan.id === 'semester' ? 'order-1 sm:order-2' : plan.id === 'exam_week' ? 'order-2 sm:order-1' : 'order-3';
                const note = planFallbackNote(plan);
                return (
                  <a
                    key={plan.id}
                    href="/welcome"
                    className={`rounded-3xl p-5 sm:p-6 flex flex-col justify-between min-w-0 ${orderClass} ${highlighted ? 'bg-[#0A2540] text-white border-2 border-[#4F46E5] shadow-xl' : 'bg-white text-[#0A2540] border border-slate-200 shadow-sm'}`}
                  >
                    <div>
                      <div className="mb-4">
                        <div className={`text-xs font-extrabold uppercase tracking-wider ${highlighted ? 'text-amber-300' : 'text-[#64748B]'}`}>
                          {plan.tagline}
                        </div>
                        <h4 className="text-xl font-black mt-1">{plan.name}</h4>
                      </div>
                      <div className="text-3xl font-black tracking-tight">{formatNaira(plan.amount)}</div>
                      <p className={`text-sm font-semibold mt-1 ${highlighted ? 'text-white/80' : 'text-[#64748B]'}`}>{planPeriodLabel(plan)}</p>
                      <p className={`text-sm mt-4 leading-relaxed ${highlighted ? 'text-white/85' : 'text-[#475569]'}`}>{plan.detail}</p>
                      {note && (
                        <p className={`text-xs mt-3 leading-relaxed ${highlighted ? 'text-white/65' : 'text-[#64748B]'}`}>{note}</p>
                      )}
                    </div>
                    <span className={`mt-6 inline-flex items-center justify-center w-full py-3 rounded-2xl text-sm font-bold ${highlighted ? 'bg-[#4F46E5] text-white' : 'bg-slate-100 text-[#0A2540]'}`}>
                      Get {plan.name}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Student FAQ Section */}
      <section id="faq" className="py-24 px-6 bg-white">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-4">
              Frequently Asked Questions
            </h2>
            <p className="text-lg text-[#64748B]">
              Quick answers about how past questions, GPA calculation, and timetables work.
            </p>
          </div>

          <div className="space-y-4">
            {STUDENT_FAQS.map((faq, index) => (
              <details
                key={faq.question}
                open={index === 0}
                className="rounded-2xl border border-slate-200 bg-[#F8FAFC] overflow-hidden"
              >
                <summary className="px-6 py-5 cursor-pointer font-bold text-[#0A2540] text-base sm:text-lg list-none">
                  {faq.question}
                </summary>
                <p className="px-6 pb-6 text-sm sm:text-base text-[#475569] leading-relaxed border-t border-slate-200/60 pt-4">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* PWA Installation Guide Section */}
      <section id="install" className="py-24 px-6 bg-[#F8FAFC]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-5xl font-bold text-[#0A2540] mb-6">Install PaperStack on your phone</h2>
            <p className="text-lg text-[#64748B] max-w-2xl mx-auto">
              PaperStack runs immediately in your browser, but you can add it to your home screen so it opens in full screen just like a regular mobile app:
            </p>
          </div>

          <div className="bg-white rounded-[2.5rem] p-4 lg:p-8 shadow-xl border border-gray-100 flex flex-col">
            {/* Custom Tab Switcher */}
            <div className="flex bg-gray-100 p-1.5 rounded-2xl w-full max-w-md mx-auto mb-10">
              <button
                onClick={() => setActiveInstallTab('ios')}
                className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${
                  activeInstallTab === 'ios' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                iOS (iPhone)
              </button>
              <button
                onClick={() => setActiveInstallTab('android')}
                className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${
                  activeInstallTab === 'android' ? 'bg-white text-[#0A2540] shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                Android
              </button>
            </div>

            {/* iOS Guide */}
            {activeInstallTab === 'ios' && (
              <motion.div initial={false} animate={{ opacity: 1, scale: 1 }} className="flex flex-col lg:flex-row gap-12 items-center">
                <div className="flex-1 space-y-8 w-full">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">1</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Open Safari</h4>
                      <p className="text-[#64748B] leading-relaxed">Open <span className="text-[#4F46E5] font-semibold">paperstack.ng</span> in your Safari browser.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">2</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Tap Share</h4>
                      <p className="text-[#64748B] leading-relaxed flex items-center flex-wrap gap-1">Tap the <Share className="w-4 h-4 text-[#4F46E5]" /> <strong>Share</strong> icon at the bottom of Safari.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">3</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Add to Home Screen</h4>
                      <p className="text-[#64748B] leading-relaxed flex items-center flex-wrap gap-1">Scroll down and tap <PlusSquare className="w-4 h-4 rounded-sm border-2 border-current text-[#4F46E5]" /> <strong>Add to Home Screen</strong>.</p>
                    </div>
                  </div>
                </div>
                {/* Image Placeholder */}
                <div className="flex-1 w-full flex justify-center">
                  <div className="w-full max-w-[400px] bg-white border border-gray-100 rounded-[2rem] p-4 relative overflow-hidden flex items-center justify-center shadow-lg">
                    <img src="/ios-guide.png" alt="iOS Installation Guide" className="w-full h-auto rounded-xl object-contain shadow-sm border border-gray-100/50" />
                  </div>
                </div>
              </motion.div>
            )}

            {/* Android Guide */}
            {activeInstallTab === 'android' && (
              <motion.div initial={false} animate={{ opacity: 1, scale: 1 }} className="flex flex-col lg:flex-row gap-12 items-center">
                <div className="flex-1 space-y-8 w-full">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">1</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Open Chrome</h4>
                      <p className="text-[#64748B] leading-relaxed">Open <span className="text-[#4F46E5] font-semibold">paperstack.ng</span> in Chrome or Edge.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">2</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Open Menu</h4>
                      <p className="text-[#64748B] leading-relaxed flex items-center flex-wrap gap-1">Tap the <strong>Three Dots ⋮</strong> menu at the top right.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">3</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Install App</h4>
                      <p className="text-[#64748B] leading-relaxed">Tap <strong>Install App</strong> or <strong>Add to Home screen</strong>.</p>
                    </div>
                  </div>
                </div>
                {/* Image Placeholder */}
                <div className="flex-1 w-full flex justify-center">
                  <div className="w-full max-w-[400px] bg-white border border-gray-100 rounded-[2rem] p-4 relative overflow-hidden flex items-center justify-center shadow-lg">
                    <img src="/android-guide.png" alt="Android Installation Guide" className="w-full h-auto rounded-xl object-contain shadow-sm border border-gray-100/50" />
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0A2540] text-white py-12 px-4 sm:px-6 border-t border-white/10">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/pwa-192x192.png" alt="PaperStack Logo" className="w-7 h-7 object-contain rounded-md" />
            <span className="text-xl font-bold tracking-tight">PaperStack</span>
          </div>

          <div className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-sm font-medium text-white/70 max-w-full">
            <a href="/schools" className="hover:text-white transition-colors">Past Questions</a>
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#compare" className="hover:text-white transition-colors">Free vs Pro</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="/tos" className="hover:text-white transition-colors">Terms of Service</a>
            <a href={SUPPORT_MAILTO} className="hover:text-white transition-colors">Email Support</a>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="hover:text-amber-400 transition-colors">WhatsApp us</a>
            <a href="https://x.com/obaibiolorun" className="hover:text-white transition-colors">X</a>
          </div>

          <div className="text-sm text-white/40">
            &copy; {new Date().getFullYear()} PaperStack Nigeria. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
