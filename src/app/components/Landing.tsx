import { motion } from 'motion/react';
import {
  ChevronRight,
  Share,
  PlusSquare,
  LayoutDashboard,
  Search,
  Shield,
  Calculator,
  Calendar,
  Target,
  CheckCircle2,
  Crown,
  BookOpen,
  FileUp,
  BellRing,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';

const CORE_PLATFORM_PILLARS = [
  {
    icon: BookOpen,
    badge: '100% Free Access',
    title: 'Department Past Questions & Repeated Topics',
    description:
      'Every past question organized by department, course code, level (100L–400L), and semester — plus Repeated Questions tracking so you see what lecturers ask year after year.',
    highlights: [
      'Instant search by course code or title',
      'Clean, complete papers instead of blurry WhatsApp fragments',
      'Offline library access for saved study sessions',
    ],
  },
  {
    icon: Calculator,
    badge: 'Free Calculator + Auto-Save',
    title: 'CGPA & Semester GPA Calculator',
    description:
      'Auto-loads your department and option curriculum courses from 100L to 400L with official credit units, or lets you import a result PDF or screenshot in seconds.',
    highlights: [
      'Pre-loaded 100L foundational & 200L–400L option courses',
      'Import result PDFs or clear result photos directly',
      'Auto-saves your unfinished calculation across page refreshes',
    ],
  },
  {
    icon: Target,
    badge: 'Academic Space',
    title: 'Academic Space & Target GPA Planner',
    description:
      'Know the exact semester GPA, course grade combinations, and exam scores (30/70 or 40/60 CA/Exam split) required to cross into First Class or 2:1.',
    highlights: [
      'Calculates required GPA across remaining semesters',
      'Recommends realistic A/B/C grade combinations per course',
      'Shows exact exam score needed after your CA score',
    ],
  },
  {
    icon: Calendar,
    badge: 'Personalized Schedule',
    title: 'Personal Exam Timetable & 6:00 AM Reminders',
    description:
      'Automatically filters official exam schedules to your exact department, level, and specialization option — alongside your personal study blocks.',
    highlights: [
      'Excludes unrelated levels and other options automatically',
      'Live countdown to your next paper and same-day exam progression',
      '6:00 AM exam-day reminders & custom venue/time adjustments (Pro)',
    ],
  },
];

const FREE_FEATURES = [
  'Browse and read department past questions across 100L–400L',
  'See repeated exam questions and high-frequency course topics',
  'Full CGPA & Semester GPA calculator (5.0 scale)',
  'Auto-loaded departmental & option curriculum courses with credit units',
  'Import semester results from PDF or photo in the calculator',
  'Automatic draft saving so page refreshes never wipe your GPA inputs',
  'Up to 3 Target GPA & grade-combination simulations per month',
  'Personalized exam timetable preview with live next-paper summary',
];

const PRO_FEATURES = [
  'Everything in Free, plus full Academic Space & Timetable access',
  'Save permanent semester GPA records across 100L–400L in the cloud',
  'Automatic carryover (F grade) tracking &outstanding course alerts',
  'Unlimited Target GPA simulations & CA/Exam score breakdowns',
  'Full personalized live Exam Timetable filtered to your level & option',
  'Add personal study blocks, revision sessions, and custom reminders',
  'Adjust exam time or venue locally when lecturers announce quick changes',
  'Daily 6:00 AM exam-day push & in-app notifications with direct past-paper links',
];

const STUDENT_FAQS = [
  {
    question: 'Do I have to type all my courses and credit units manually in the GPA calculator?',
    answer:
      'No. Once you select your department, programme, option, level, and semester, PaperStack automatically loads the matching curriculum courses and credit units (including shared 100L foundational courses and 200L–400L option courses). You can also add custom electives, edit credit units, or import a result PDF/screenshot.',
  },
  {
    question: 'Will I lose my GPA calculation if my browser refreshes or my phone sleeps?',
    answer:
      'No. PaperStack automatically saves your in-progress CGPA rows, selected semester, course grades, and target planner inputs to your device as you type. When you reload the page, your unfinished calculation is restored automatically until you choose to reset it.',
  },
  {
    question: 'What is free on PaperStack, and what requires PaperStack Pro?',
    answer:
      'Reading past questions, checking repeated questions, calculating your Semester GPA & CGPA, auto-loading departmental courses, importing result PDFs/photos in the calculator, and running up to 3 Target GPA plans per month are 100% free. PaperStack Pro unlocks permanent cloud academic record storage, carryover tracking, unlimited Target GPA planning, and the full interactive Exam Timetable with 6:00 AM exam-day reminders.',
  },
  {
    question: 'Why does the Exam Timetable ask for my level and option?',
    answer:
      'Official faculty and departmental timetables often pack 100L–400L and multiple specialization options into one crowded document. PaperStack uses your saved department, level, and option to filter out unrelated exams so you only see the papers that actually apply to you.',
  },
  {
    question: 'How do I install PaperStack on my iPhone or Android home screen?',
    answer:
      'PaperStack is a Progressive Web App (PWA). You can use it directly in Safari or Chrome with zero storage overhead, or add it to your home screen in three taps using the iOS and Android guide below.',
  },
];

export function Landing() {
  const navigate = useNavigate();
  const [activeInstallTab, setActiveInstallTab] = useState<'ios' | 'android'>('ios');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-white selection:bg-[#4F46E5] selection:text-white overflow-x-hidden font-[Inter,system-ui,sans-serif]">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/85 backdrop-blur-md border-b border-gray-200/60">
        <div className="w-full max-w-[1400px] mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/pwa-192x192.png" alt="PaperStack Logo" className="w-9 h-9 object-contain" />
            <span className="text-xl font-bold text-[#0A2540] tracking-tight">PaperStack</span>
          </div>
          <div className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#0A2540]/80">
            <a href="#features" className="hover:text-[#4F46E5] transition-colors">Features</a>
            <a href="#compare" className="hover:text-[#4F46E5] transition-colors">Free vs Pro</a>
            <a href="#faq" className="hover:text-[#4F46E5] transition-colors">Student FAQ</a>
            <a href="#install" className="hover:text-[#4F46E5] transition-colors">Install App</a>
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              onClick={() => navigate('/signin')}
              className="text-[#0A2540] font-semibold hover:text-[#4F46E5] transition-colors hidden sm:block"
            >
              Sign In
            </button>
            <button
              onClick={() => navigate('/welcome')}
              className="bg-[#0A2540] text-white px-5 py-2.5 rounded-full font-semibold hover:bg-[#4F46E5] transition-all shadow-md active:scale-95 flex items-center gap-1"
            >
              Get Started <ChevronRight className="w-4 h-4 hidden sm:block" strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-44 lg:pb-28 px-6 flex flex-col items-center text-center">
        {/* Background Image with Frosted Glass */}
        <div
          className="absolute inset-0 z-0 bg-cover bg-[center_top_20%] bg-no-repeat before:content-[''] before:absolute before:inset-0 before:bg-[rgba(255,255,255,0.72)] before:backdrop-blur-[2px] before:brightness-105"
          style={{ backgroundImage: 'url(https://res.cloudinary.com/dpwx4djzx/image/upload/v1772657123/background-image_yiva8m.jpg)' }}
        />

        <div className="relative z-10 max-w-4xl mx-auto flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 backdrop-blur-md border border-indigo-100 text-[#4F46E5] font-semibold text-sm mb-8 shadow-sm"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4F46E5] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#4F46E5]"></span>
            </span>
            Past Questions · Auto-Loaded CGPA Calculator · Personal Exam Timetable
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-5xl lg:text-7xl font-black text-[#0A2540] tracking-tight leading-[1.1] mb-6 drop-shadow-sm"
          >
            Your next exam is closer than you think.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#4F46E5] to-[#F59E0B]">
              Study smarter from 100L to 400L.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg lg:text-xl text-[#0A2540]/85 max-w-3xl leading-relaxed mb-10 font-medium bg-white/60 rounded-2xl p-4 sm:p-5 backdrop-blur-sm border border-white/60"
          >
            Every past question your department has — organized by course code, level, and semester — plus a free CGPA calculator pre-loaded with your departmental curriculum, result PDF/photo import, and a personalized exam timetable.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center gap-4 w-full justify-center"
          >
            <button
              onClick={() => navigate('/welcome')}
              className="w-full sm:w-auto px-8 py-4 bg-[#0A2540] text-white rounded-2xl font-bold text-lg hover:bg-[#4F46E5] transition-all shadow-xl hover:shadow-[#4F46E5]/20 active:scale-95 flex items-center justify-center gap-2"
            >
              Start Reading Past Questions <ChevronRight className="w-5 h-5" />
            </button>
            <a
              href="#features"
              className="w-full sm:w-auto px-7 py-4 bg-white/90 text-[#0A2540] border border-[#0A2540]/15 rounded-2xl font-bold text-base hover:border-[#4F46E5] hover:text-[#4F46E5] transition-all shadow-sm flex items-center justify-center gap-2"
            >
              Explore Calculator & Timetable
            </a>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="text-sm text-[#0A2540]/60 mt-4 font-medium"
          >
            Opens immediately in your browser — no app store download or extra storage required.
          </motion.p>
          <motion.a
            href="#install"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-full bg-[#4F46E5]/10 text-[#4F46E5] text-sm font-semibold hover:bg-[#4F46E5]/20 transition-colors"
          >
            Want it on your phone home screen? See 3-step install ↓
          </motion.a>
        </div>
      </section>

      {/* Complete Feature Grid */}
      <section id="features" className="py-24 px-6 bg-white border-t border-slate-100">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-extrabold uppercase tracking-wider mb-4">
              <Sparkles className="w-3.5 h-3.5" /> Built for Nigerian University & Polytechnic Students
            </span>
            <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-5">
              One academic workspace for past papers, GPA tracking, and exams.
            </h2>
            <p className="text-lg text-[#64748B] leading-relaxed">
              PaperStack combines verified departmental curriculum data with past question archives so you spend less time setting up forms and more time preparing for exams.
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
                <FileUp className="w-4 h-4" /> Zero-Friction GPA & Result Workflow
              </div>
              <h3 className="text-2xl font-bold">
                Auto-load your department courses or import your result PDF/screenshot.
              </h3>
              <p className="text-white/75 text-sm sm:text-base leading-relaxed">
                Whether you are in 100L taking shared foundational courses or 300L/400L taking option-specific courses, the calculator loads the right curriculum for your level and semester — and keeps your draft safe even if you refresh the page.
              </p>
            </div>
            <button
              onClick={() => navigate('/welcome')}
              className="shrink-0 px-6 py-3.5 rounded-2xl bg-[#4F46E5] hover:bg-indigo-500 text-white font-bold text-sm sm:text-base transition-all shadow-lg flex items-center gap-2"
            >
              Open Free Calculator <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Why PaperStack Exists Section */}
      <section className="py-24 px-6 bg-[#0A2540] text-white relative overflow-hidden">
        {/* Decorative Blobs */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-[#4F46E5] rounded-full mix-blend-multiply filter blur-[128px] opacity-40 translate-x-[-50%] translate-y-[-50%] pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#F59E0B] rounded-full mix-blend-multiply filter blur-[128px] opacity-20 translate-x-[50%] translate-y-[50%] pointer-events-none" />

        <div className="max-w-7xl mx-auto relative z-10 text-center mb-16">
          <h2 className="text-3xl lg:text-5xl font-bold mb-6">You know the struggle.</h2>
          <p className="text-lg text-white/70 max-w-3xl mx-auto leading-relaxed">
            Exam is next week and you're still hunting for past questions on WhatsApp, guessing which venue your option is using, or calculating your CGPA on paper. PaperStack puts your past papers, curriculum courses, and exam schedule in one reliable place.
          </p>
        </div>

        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 relative z-10">
          {[
            {
              icon: Search,
              title: 'Find papers in seconds',
              desc: "Type your course code or pick your level. No scrolling through hundreds of messages in a crowded class WhatsApp group.",
            },
            {
              icon: Shield,
              title: 'Complete papers, not fragments',
              desc: "Read full, legible question papers organized by academic session — not a blurry photo of page 2 with missing questions.",
            },
            {
              icon: LayoutDashboard,
              title: 'Personalized to your option',
              desc: 'From repeated questions to GPA course loading and exam timetables, PaperStack filters out noise from unrelated options and levels.',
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
              <Crown className="w-3.5 h-3.5" /> Honest, Transparent Access
            </span>
            <h2 className="text-3xl lg:text-5xl font-black text-[#0A2540] tracking-tight mb-4">
              Start 100% Free. Upgrade to Pro when you want cloud records & live exam alerts.
            </h2>
            <p className="text-lg text-[#64748B]">
              Past questions and the full CGPA & Semester GPA calculator are free for every student. PaperStack Pro unlocks permanent multi-semester academic tracking and your personalized live exam timetable.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {/* Free Plan Card */}
            <div className="rounded-3xl bg-white border border-slate-200 p-8 sm:p-10 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="text-2xl font-black text-[#0A2540]">PaperStack Free</h3>
                    <p className="text-sm text-[#64748B] font-medium">Essential exam prep & GPA calculation</p>
                  </div>
                  <span className="px-4 py-1.5 rounded-full bg-slate-100 text-[#0A2540] text-sm font-extrabold">
                    ₦0 Forever
                  </span>
                </div>

                <ul className="space-y-3.5 my-8">
                  {FREE_FEATURES.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-[#334155]">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => navigate('/welcome')}
                className="w-full py-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#0A2540] font-bold text-base transition-colors"
              >
                Create Free Account
              </button>
            </div>

            {/* Pro Plan Card */}
            <div className="rounded-3xl bg-[#0A2540] text-white border-2 border-[#4F46E5] p-8 sm:p-10 shadow-xl flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-[#4F46E5] rounded-full filter blur-[100px] opacity-30 pointer-events-none" />
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider mb-1">
                      <Crown className="w-4 h-4" /> Full Academic Companion
                    </div>
                    <h3 className="text-2xl font-black text-white">PaperStack Pro</h3>
                    <p className="text-sm text-white/70 font-medium">Saved academic records, target planner & live exam timetable</p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-extrabold uppercase tracking-wider shrink-0">
                    Flexible Plans
                  </span>
                </div>

                <ul className="space-y-3.5 my-8">
                  {PRO_FEATURES.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-white/90">
                      <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => navigate('/welcome')}
                className="relative z-10 w-full py-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-500 text-white font-bold text-base transition-all shadow-lg flex items-center justify-center gap-2"
              >
                <BellRing className="w-4 h-4" /> Get Started & Unlock Pro
              </button>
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
              Straight answers on how curriculum course loading, draft saving, and personalized exam schedules work.
            </p>
          </div>

          <div className="space-y-4">
            {STUDENT_FAQS.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div
                  key={index}
                  className="rounded-2xl border border-slate-200 bg-[#F8FAFC] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 font-bold text-[#0A2540] hover:text-[#4F46E5] transition-colors"
                  >
                    <span className="text-base sm:text-lg">{faq.question}</span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#64748B] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#4F46E5]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-6 text-sm sm:text-base text-[#475569] leading-relaxed border-t border-slate-200/60 pt-4">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PWA Installation Guide Section */}
      <section id="install" className="py-24 px-6 bg-[#F8FAFC]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-5xl font-bold text-[#0A2540] mb-6">Want faster access?</h2>
            <p className="text-lg text-[#64748B] max-w-2xl mx-auto">
              You don't <em>need</em> to do this — PaperStack already works in your browser. But if you want it to feel like a real app on your phone (with its own icon and everything), here's how:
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
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col lg:flex-row gap-12 items-center">
                <div className="flex-1 space-y-8 w-full">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">1</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Open Safari</h4>
                      <p className="text-[#64748B] leading-relaxed">Open <span className="text-[#4F46E5] font-semibold">papers-stack.vercel.app</span> in your Safari browser.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">2</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Tap Share</h4>
                      <p className="text-[#64748B] leading-relaxed flex items-center flex-wrap gap-1">Tap the <Share className="w-4 h-4 text-[#4F46E5]" /> <strong>Share</strong> button at the bottom of the screen.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">3</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Add to Home Screen</h4>
                      <p className="text-[#64748B] leading-relaxed flex items-center flex-wrap gap-1">Scroll down the menu and tap <PlusSquare className="w-4 h-4 rounded-sm border-2 border-current text-[#4F46E5]" /> <strong>Add to Home Screen</strong>.</p>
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
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col lg:flex-row gap-12 items-center">
                <div className="flex-1 space-y-8 w-full">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#0A2540] text-white font-bold flex items-center justify-center flex-shrink-0 mt-1">1</div>
                    <div>
                      <h4 className="text-xl font-bold text-[#0A2540] mb-2">Open Chrome</h4>
                      <p className="text-[#64748B] leading-relaxed">Open <span className="text-[#4F46E5] font-semibold">papers-stack.vercel.app</span> in Chrome or Edge.</p>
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
      <footer className="bg-[#0A2540] text-white py-12 px-6 border-t border-white/10">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/pwa-192x192.png" alt="PaperStack Logo" className="w-7 h-7 object-contain rounded-md" />
            <span className="text-xl font-bold tracking-tight">PaperStack</span>
          </div>

          <div className="flex flex-wrap justify-center gap-8 text-sm font-medium text-white/70">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#compare" className="hover:text-white transition-colors">Free vs Pro</a>
            <a href="#faq" className="hover:text-white transition-colors">FAQ</a>
            <a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="/tos" className="hover:text-white transition-colors">Terms of Service</a>
            <a href="mailto:babalolagreatnation@gmail.com" className="hover:text-white transition-colors">Email Support</a>
            <a href="https://wa.me/2349151782993" target="_blank" rel="noreferrer" className="hover:text-amber-400 transition-colors">WhatsApp Us</a>
          </div>

          <div className="text-sm text-white/40">
            &copy; {new Date().getFullYear()} PaperStack. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
