import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Crown,
  ExternalLink,
  Filter,
  Home as HomeIcon,
  RotateCcw,
  Search,
  Send,
  Target,
  User,
} from 'lucide-react';

export type ShowcaseScreenId = 'explore' | 'repeated' | 'stacky' | 'calculator' | 'academic';

interface ScreenMeta {
  id: ShowcaseScreenId;
  step: string;
  label: string;
  headline: string;
  caption: string;
  tag: string;
}

export const SHOWCASE_SCREENS: ScreenMeta[] = [
  {
    id: 'explore',
    step: '01',
    label: 'Explore Hub',
    headline: 'Every study tool, organized under your department.',
    caption:
      'Switch between Past Questions, Repeated Questions, your filtered Exam Timetable, and the 5.0 CGPA Calculator in one tap.',
    tag: 'Department Hub',
  },
  {
    id: 'repeated',
    step: '02',
    label: 'Repeated Questions',
    headline: 'Spot the exact topics examiners bring back.',
    caption:
      'See word-for-word and near-repeat questions grouped across sessions, with direct links to open each original paper.',
    tag: 'High-Yield Revision',
  },
  {
    id: 'stacky',
    step: '03',
    label: 'Stacky AI',
    headline: 'Stuck on Question 1b? Ask Stacky or switch to Pidgin.',
    caption:
      'Tap Ask Stacky inside any past paper for step-by-step exam answers, key points to score full marks, or a plain Pidgin breakdown.',
    tag: 'AI Study Partner',
  },
  {
    id: 'calculator',
    step: '04',
    label: 'CGPA Calculator',
    headline: 'Your 5.0 CGPA calculated in seconds, saved safely.',
    caption:
      'Auto-load official department courses and credit units, type letter grades or semester GPAs, and see your standing right away.',
    tag: 'Free 5.0 Calculator',
  },
  {
    id: 'academic',
    step: '05',
    label: 'Academic Space',
    headline: 'Track saved results, target grades, and tomorrow’s paper.',
    caption:
      'Keep your cumulative GPA history, zero-carryover tracker, and 6:00 AM exam-morning reminders together in one place.',
    tag: 'Results & Timetable',
  },
];

export function LandingStackyMark({
  size = 28,
  mood = 'idle',
}: {
  size?: number;
  mood?: 'idle' | 'happy';
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
      }}
      aria-hidden="true"
    >
      <span
        style={{
          position: 'absolute',
          inset: '0% 20% 24% -4%',
          background: '#fbbf24',
          transform: 'rotate(-14deg)',
          borderRadius: '58% 42% 62% 38% / 46% 58% 42% 54%',
        }}
      />
      <span
        style={{
          position: 'absolute',
          inset: '18% -6% 16% 24%',
          background: '#c7d2fe',
          transform: 'rotate(11deg)',
          borderRadius: '58% 42% 62% 38% / 46% 58% 42% 54%',
        }}
      />
      <span
        style={{
          position: 'absolute',
          inset: '18%',
          borderRadius: '58% 42% 62% 38% / 46% 58% 42% 54%',
          background:
            'radial-gradient(circle at 32% 24%, #8b84ff 0%, transparent 36%), linear-gradient(165deg, #2451b5 0%, #0a2540 72%)',
          boxShadow: 'inset 0 -6px 10px rgba(0,0,0,0.28)',
        }}
      />
      <svg style={{ position: 'relative', zIndex: 3, width: '68%', height: '68%' }} viewBox="0 0 64 64">
        {mood === 'happy' ? (
          <g fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round">
            <path d="M18 30c2-4 6-4 8 0" />
            <path d="M38 30c2-4 6-4 8 0" />
          </g>
        ) : (
          <g fill="#fff">
            <ellipse cx="24" cy="30" rx="4.2" ry="5.2" />
            <ellipse cx="42" cy="30" rx="4.2" ry="5.2" />
            <circle cx="25" cy="31" r="2" fill="#0A2540" />
            <circle cx="43" cy="31" r="2" fill="#0A2540" />
          </g>
        )}
        <path d="M24 42c2.6 4 13.4 4 16 0" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function PhoneStatusBar() {
  return (
    <div className="flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[10px] font-semibold text-white/85 select-none">
      <span className="font-['JetBrains_Mono',monospace] tracking-tight">09:41</span>
      <div className="h-4 w-20 rounded-full bg-black border border-white/10" />
      <div className="flex items-center gap-1.5">
        <span className="text-[9px] font-bold tracking-wider text-white/70">5G</span>
        <div className="flex items-center rounded-[3px] border border-white/50 px-0.5 py-[1px]">
          <div className="h-1.5 w-3.5 rounded-[1px] bg-emerald-400" />
        </div>
      </div>
    </div>
  );
}

function PhoneBottomDock({
  active,
  onSelectScreen,
}: {
  active: 'home' | 'explore' | 'stacky';
  onSelectScreen?: (id: ShowcaseScreenId) => void;
}) {
  return (
    <div className="relative mt-auto border-t border-white/10 bg-[#12151C]/95 px-3 pt-2 pb-3">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectScreen?.('stacky');
        }}
        className="absolute -top-5 left-1/2 -translate-x-1/2 flex flex-col items-center group"
        aria-label="Preview Stacky AI screen"
      >
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full border transition-transform group-hover:scale-105 ${active === 'stacky'
            ? 'border-[#4F46E5] bg-[#1D2856] ring-2 ring-[#4F46E5]/50'
            : 'border-white/15 bg-[#1B2340]'
            } shadow-lg`}
        >
          <LandingStackyMark size={28} mood={active === 'stacky' ? 'happy' : 'idle'} />
        </div>
        <span className={`mt-0.5 text-[9px] font-bold ${active === 'stacky' ? 'text-[#818CF8]' : 'text-white/75'}`}>
          Stacky
        </span>
      </button>

      <div className="grid grid-cols-5 items-center text-white/55">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScreen?.('academic');
          }}
          className={`flex items-center justify-center gap-1 rounded-full py-1.5 px-2 text-[10px] font-bold transition-colors ${active === 'home' ? 'bg-[#1D3B8B] text-white' : 'hover:text-white'
            }`}
        >
          <HomeIcon className="h-3.5 w-3.5 shrink-0" />
          {active === 'home' && <span>Home</span>}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScreen?.('explore');
          }}
          className={`flex items-center justify-center gap-1 rounded-full py-1.5 px-2 text-[10px] font-bold transition-colors ${active === 'explore' ? 'bg-[#1D3B8B] text-white' : 'hover:text-white'
            }`}
        >
          <Compass className="h-3.5 w-3.5 shrink-0" />
          {active === 'explore' && <span>Explore</span>}
        </button>

        <div aria-hidden="true" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScreen?.('repeated');
          }}
          className="flex items-center justify-center py-1.5 hover:text-white transition-colors"
          aria-label="Preview Repeated Questions"
        >
          <Bookmark className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScreen?.('calculator');
          }}
          className="flex items-center justify-center py-1.5 hover:text-white transition-colors"
          aria-label="Preview CGPA Calculator"
        >
          <User className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function ExploreScreenMock({ onSelectScreen }: { onSelectScreen?: (id: ShowcaseScreenId) => void }) {
  const tiles: Array<{
    target: ShowcaseScreenId;
    title: string;
    subtitle: string;
    bg: string;
    icon: string;
    cardBg: string;
    border: string;
  }> = [
      {
        target: 'academic',
        title: 'Timetable',
        subtitle: 'Exam schedule',
        bg: '/feature-art/timetable-bg.svg',
        icon: '/feature-art/timetable-icon.svg',
        cardBg: 'bg-[#131F36]',
        border: 'border-white/12',
      },
      {
        target: 'repeated',
        title: 'Repeated',
        subtitle: 'High-yield questions',
        bg: '/feature-art/repeated-bg.svg',
        icon: '/feature-art/repeated-icon.svg',
        cardBg: 'bg-[#0C352B]',
        border: 'border-emerald-400/25',
      },
      {
        target: 'stacky',
        title: 'Past Questions',
        subtitle: 'Find papers by course',
        bg: '/feature-art/pastquestions-bg.svg',
        icon: '/feature-art/pastquestions-icon.svg',
        cardBg: 'bg-[#262063]',
        border: 'border-indigo-400/30',
      },
      {
        target: 'calculator',
        title: 'CGPA Calculator',
        subtitle: '5.0 GPA & Target',
        bg: '/feature-art/calculator-bg.svg',
        icon: '/feature-art/calculator-icon.svg',
        cardBg: 'bg-[#0D4A41]',
        border: 'border-teal-400/25',
      },
    ];

  return (
    <div className="flex h-full flex-col bg-[#0E1015] text-white">
      <PhoneStatusBar />
      <div className="px-4 pt-2 pb-3 flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xl font-extrabold tracking-tight">Explore</h4>
          <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[10px] font-semibold text-white/70 font-['JetBrains_Mono',monospace]">
            UNN (Epe Campus) · 400L
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-white/12 bg-[#151821] px-3 py-2.5 text-[11px] text-white/55 mb-2">
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 text-white/45 shrink-0" />
            <span className="truncate">Search course code (e.g. MCB 201, ITE 403)</span>
          </span>
          <Filter className="h-3.5 w-3.5 text-white/50 shrink-0" />
        </div>

        <div className="text-[10px] font-medium text-white/45 mb-1.5 mt-1">Your department</div>
        <div className="flex items-center justify-between rounded-xl border border-white/12 bg-[#151821] px-3 py-2 mb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/department-art/industrial-icon.svg"
              alt=""
              className="h-6 w-6 rounded-full object-cover shrink-0"
            />
            <span className="text-xs font-bold text-white truncate">Industrial Tech Education</span>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-white/50 shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-2.5 my-auto">
          {tiles.map((tile) => (
            <button
              key={tile.title}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectScreen?.(tile.target);
              }}
              className={`group relative h-[116px] overflow-hidden rounded-2xl border ${tile.border} ${tile.cardBg} p-3 text-left transition-transform hover:-translate-y-0.5`}
            >
              <img
                src={tile.bg}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-55"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10"
              />
              <div className="relative z-10 flex h-full flex-col items-center justify-end pb-1 text-center">
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1020]/90 border border-white/20 shadow-md">
                  <img src={tile.icon} alt="" className="h-5 w-5" />
                </div>
                <div className="text-xs font-extrabold text-white leading-tight">{tile.title}</div>
                <div className="text-[10px] font-medium text-white/85 mt-0.5">{tile.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <PhoneBottomDock active="explore" onSelectScreen={onSelectScreen} />
    </div>
  );
}

function RepeatedScreenMock({ onSelectScreen }: { onSelectScreen?: (id: ShowcaseScreenId) => void }) {
  return (
    <div className="flex h-full flex-col bg-[#0B0E14] text-white">
      <div className="bg-gradient-to-b from-[#0F765E] to-[#0B5041] pb-3.5">
        <PhoneStatusBar />
        <div className="px-4 pt-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15">
              <ArrowLeft className="h-3.5 w-3.5 text-white" />
            </span>
            <div className="min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-200">
                High-Yield Revision
              </div>
              <div className="text-[10px] text-white/80 truncate">
                Industrial Tech Education · 400L
              </div>
            </div>
          </div>
          <div className="font-['JetBrains_Mono',monospace] text-lg font-extrabold tracking-tight">ITE 403</div>
          <div className="text-[11px] text-emerald-100/90">
            Management of Industrial Laboratory · 4 verified groups
          </div>
        </div>
      </div>

      <div className="px-3.5 pt-3 pb-2 flex-1 overflow-hidden flex flex-col gap-2.5">
        <div className="flex items-center gap-1.5 overflow-hidden text-[10px] font-bold">
          <span className="rounded-full bg-[#109878] px-2.5 py-1 text-white">All</span>
          <span className="rounded-full border border-white/10 bg-[#141923] px-2.5 py-1 text-white/65">Exact (2)</span>
          <span className="rounded-full border border-white/10 bg-[#141923] px-2.5 py-1 text-white/65">Near (2)</span>
          <span className="rounded-full border border-white/10 bg-[#141923] px-2.5 py-1 text-white/65 font-['JetBrains_Mono',monospace]">
            2025/2026
          </span>
        </div>

        <div className="rounded-2xl border border-amber-500/30 border-l-4 border-l-amber-400 bg-[#191410] p-3 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                Near Repeat
              </span>
              <span className="text-[10px] font-semibold text-white/60 font-['JetBrains_Mono',monospace]">
                3 appearances
              </span>
            </div>

            <p className="text-xs font-bold leading-snug text-white mb-2">
              What is maintenance in the workshop? State and explain types of maintenance.
            </p>
            <div className="text-[10px] font-semibold text-emerald-400 mb-2">
              ▾ Verified exam appearances
            </div>
          </div>

          <div className="space-y-2">
            <div className="rounded-xl border border-white/10 bg-black/35 p-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                <span className="text-white font-['JetBrains_Mono',monospace]">2024/2025 · First · Q7</span>
                <span className="inline-flex items-center gap-0.5 text-emerald-400">
                  Open <ExternalLink className="h-2.5 w-2.5" />
                </span>
              </div>
              <p className="text-[10px] leading-relaxed text-white/65">
                (i) What is maintenance in the workshop? (ii) State and explain FIVE (5) types of maintenance (10 marks)
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/35 p-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                <span className="text-white font-['JetBrains_Mono',monospace]">2025/2026 · First · Q3</span>
                <span className="inline-flex items-center gap-0.5 text-emerald-400">
                  Open <ExternalLink className="h-2.5 w-2.5" />
                </span>
              </div>
              <p className="text-[10px] leading-relaxed text-white/65">
                (i) Define workshop maintenance. (ii) Explain three (3) types of maintenance and responsibilities...
              </p>
            </div>
          </div>
        </div>
      </div>

      <PhoneBottomDock active="explore" onSelectScreen={onSelectScreen} />
    </div>
  );
}

function StackyScreenMock({ onSelectScreen }: { onSelectScreen?: (id: ShowcaseScreenId) => void }) {
  const [pidgin, setPidgin] = useState(false);

  return (
    <div className="flex h-full flex-col bg-[#0D1017] text-white">
      <PhoneStatusBar />
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <div className="flex items-center gap-2.5">
          <LandingStackyMark size={30} mood="happy" />
          <div>
            <div className="text-xs font-extrabold text-white">Hi Great</div>
            <div className="text-[10px] text-white/55 font-['JetBrains_Mono',monospace]">28 left today · Pro</div>
          </div>
        </div>
        <span className="rounded-full bg-[#4F46E5]/20 border border-[#4F46E5]/40 px-2 py-0.5 text-[9px] font-bold text-indigo-300 font-['JetBrains_Mono',monospace]">
          ITE 403 · Q7
        </span>
      </div>

      <div className="flex-1 px-3.5 py-3 flex flex-col gap-2.5 overflow-hidden">
        <div className="ml-auto max-w-[82%] rounded-2xl rounded-br-sm bg-[#1E3A8A] px-3 py-2 text-[11px] font-medium text-white">
          Break down Q7: workshop maintenance &amp; types for a 10-mark answer.
        </div>

        <div className="flex items-start gap-2">
          <div className="mt-0.5 shrink-0">
            <LandingStackyMark size={22} mood="idle" />
          </div>
          <div className="rounded-2xl rounded-tl-sm border border-white/12 bg-[#161B26] p-3 text-[11px] leading-relaxed text-white/90">
            {pidgin ? (
              <div className="space-y-1.5">
                <p className="font-bold text-amber-300">Pidgin breakdown (10 marks):</p>
                <p>
                  <strong className="text-white">Maintenance</strong> na all the care, servicing, and repair wey you dey do for workshop machines make dem no spoil and make dem work sharp.
                </p>
                <p className="text-[10px] text-white/80">
                  • <strong className="text-white">Preventive:</strong> Servicing machine before e spoil (oiling, tightening bolts).
                  <br />• <strong className="text-white">Corrective:</strong> Fixing part after fault don show.
                  <br />• <strong className="text-white">Predictive:</strong> Checking heat/vibration early to catch wahala.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="font-bold text-emerald-300">Exam-ready structure (10 marks):</p>
                <p>
                  <strong className="text-white">1. Definition (2 marks):</strong> Workshop maintenance is the planned inspection, servicing, and repair of tools and machines to keep them safe and operational.
                </p>
                <p className="text-[10px] text-white/80">
                  • <strong className="text-white">Preventive:</strong> Routine servicing before breakdown (lubrication, calibration).
                  <br />• <strong className="text-white">Corrective:</strong> Repairing equipment after a fault occurs.
                  <br />• <strong className="text-white">Predictive:</strong> Monitoring wear &amp; vibration to fix parts right on time.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-auto pt-1">
          <div className="flex flex-wrap gap-1.5 mb-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPidgin((prev) => !prev);
              }}
              className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition-all ${pidgin
                ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                : 'border-white/20 bg-white/8 text-white hover:border-amber-300'
                }`}
            >
              {pidgin ? '✓ Showing Pidgin (Tap for Standard)' : 'Tap: Explain it in Pidgin'}
            </button>
            <span className="rounded-full border border-white/12 bg-[#151924] px-2.5 py-1 text-[10px] font-semibold text-white/70">
              Test me on this
            </span>
          </div>

          <div className="flex items-center justify-between rounded-full border border-white/12 bg-[#161A24] pl-3.5 pr-1.5 py-1">
            <span className="text-[11px] text-white/45">Ask Stacky any question...</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-white">
              <Send className="h-3 w-3" />
            </span>
          </div>
        </div>
      </div>

      <PhoneBottomDock active="stacky" onSelectScreen={onSelectScreen} />
    </div>
  );
}

function CalculatorScreenMock({ onSelectScreen }: { onSelectScreen?: (id: ShowcaseScreenId) => void }) {
  return (
    <div className="flex h-full flex-col bg-[#0E1015] text-white">
      <PhoneStatusBar />
      <div className="px-4 pt-1 pb-2 flex items-center justify-between border-b border-white/8">
        <div className="flex items-center gap-2">
          <ArrowLeft className="h-4 w-4 text-white/75" />
          <div>
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-indigo-400">
              CGPA Calculator · 5.0 Scale
            </div>
            <div className="text-sm font-extrabold text-white">Calculate your CGPA</div>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectScreen?.('academic');
          }}
          className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/90 hover:bg-white/10"
        >
          Saved results
        </button>
      </div>

      <div className="p-3.5 flex-1 flex flex-col gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-[#151821] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-white/85">Entered semester GPAs</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/50">
              <RotateCcw className="h-2.5 w-2.5" /> Auto-saved
            </span>
          </div>

          {[
            { sem: '100L · First semester', units: '21 Units', gpa: '4.48' },
            { sem: '100L · Second semester', units: '20 Units', gpa: '4.60' },
            { sem: '200L · First semester', units: '22 Units', gpa: '4.66' },
          ].map((row) => (
            <div
              key={row.sem}
              className="flex items-center justify-between rounded-xl border border-white/8 bg-[#0E1015] px-3 py-2"
            >
              <div>
                <div className="text-[11px] font-bold text-white">{row.sem}</div>
                <div className="text-[9px] text-white/45 font-['JetBrains_Mono',monospace]">{row.units}</div>
              </div>
              <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 font-['JetBrains_Mono',monospace] text-xs font-extrabold text-emerald-300">
                {row.gpa}
              </div>
            </div>
          ))}
        </div>

        <div className="relative mt-auto overflow-hidden rounded-2xl border border-emerald-400/30 bg-[#0B4A3E] p-3.5">
          <img
            src="/feature-art/cgpa-result-bg.svg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold text-emerald-100">Calculated CGPA</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-300">
                First Class Standing
              </span>
            </div>
            <div className="flex items-baseline gap-2 mb-3">
              <span className="font-['JetBrains_Mono',monospace] text-3xl font-extrabold tracking-tight text-white">
                4.58
              </span>
              <span className="text-xs font-semibold text-emerald-200">/ 5.00 · 63 Credit Units</span>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectScreen?.('academic');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-[11px] font-extrabold text-[#0A2540] shadow-sm"
              >
                <Crown className="h-3.5 w-3.5 text-[#4F46E5]" /> Save results to Academic Space
              </button>
              <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-black/20 py-1.5 text-[10px] font-bold text-white">
                <Target className="h-3 w-3 text-emerald-300" /> Plan your target GPA
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AcademicSpaceScreenMock({ onSelectScreen }: { onSelectScreen?: (id: ShowcaseScreenId) => void }) {
  return (
    <div className="flex h-full flex-col bg-[#0E1015] text-white">
      <PhoneStatusBar />
      <div className="px-4 pt-1 pb-2 flex items-center justify-between">
        <div>
          <div className="text-[9px] font-extrabold uppercase tracking-wider text-indigo-400">
            Academic Space &amp; Planner
          </div>
          <div className="text-base font-extrabold text-white">Hello, Great Nation</div>
        </div>
        <div className="relative flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/5">
          <Bell className="h-4 w-4 text-white/80" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400" />
        </div>
      </div>

      <div className="px-3.5 pb-2 flex-1 flex flex-col gap-2.5">
        <div className="relative overflow-hidden rounded-2xl border border-blue-400/30 bg-[#1B3A8A] p-3.5">
          <img
            src="/feature-art/academic-dashboard-bg.svg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-85"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-blue-100">Academic Summary</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white">
                Saved Record
              </span>
            </div>
            <div className="flex items-baseline justify-between mb-2">
              <div className="font-['JetBrains_Mono',monospace] text-3xl font-extrabold text-white">4.58</div>
              <div className="text-right">
                <div className="text-[10px] font-extrabold text-amber-300">FIRST CLASS</div>
                <div className="text-[9px] text-blue-100/80">0 Carryovers · 6 Semesters</div>
              </div>
            </div>
            <div className="rounded-xl bg-black/25 px-2.5 py-1.5 text-[10px] text-blue-100 flex items-center justify-between">
              <span>Target CGPA: 4.65</span>
              <span className="font-bold text-emerald-300">Need 4.78 this sem</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/12 bg-[#151924] p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-extrabold text-white">Next Paper Countdown</span>
            </div>
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[9px] font-extrabold text-amber-300 font-['JetBrains_Mono',monospace]">
              TOMORROW · 9:00 AM
            </span>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#0E1015] p-2.5 mb-2">
            <div className="flex items-center justify-between">
              <span className="font-['JetBrains_Mono',monospace] text-xs font-extrabold text-white">ITE 403</span>
              <span className="text-[10px] font-semibold text-white/60">ETF Hall B</span>
            </div>
            <div className="text-[11px] text-white/80 mt-0.5">Management of Industrial Lab</div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-emerald-400 font-semibold">
              <Check className="h-3 w-3" /> 6:00 AM morning push reminder active
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectScreen?.('repeated');
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-[10px] font-extrabold uppercase tracking-wider text-[#0A2540]"
          >
            <BookOpen className="h-3 w-3" /> Revise ITE 403 Repeated Questions
          </button>
        </div>
      </div>

      <PhoneBottomDock active="home" onSelectScreen={onSelectScreen} />
    </div>
  );
}

export function PhoneHardwareFrame({
  screenId,
  onSelectScreen,
  compact = false,
}: {
  screenId: ShowcaseScreenId;
  onSelectScreen?: (id: ShowcaseScreenId) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`relative mx-auto rounded-[2.6rem] bg-[#1A1F2C] p-[9px] shadow-[0_28px_70px_-18px_rgba(6,24,44,0.45)] ring-1 ring-white/15 ${compact ? 'w-[272px] h-[556px]' : 'w-[296px] sm:w-[316px] h-[596px] sm:h-[620px]'
        }`}
    >
      <span className="absolute -left-[3px] top-24 h-8 w-[3px] rounded-l-sm bg-[#2D3548]" aria-hidden="true" />
      <span className="absolute -left-[3px] top-36 h-12 w-[3px] rounded-l-sm bg-[#2D3548]" aria-hidden="true" />
      <span className="absolute -right-[3px] top-32 h-14 w-[3px] rounded-r-sm bg-[#2D3548]" aria-hidden="true" />

      <div className="relative h-full w-full overflow-hidden rounded-[2.15rem] bg-[#0E1015] ring-1 ring-white/10">
        {screenId === 'explore' && <ExploreScreenMock onSelectScreen={onSelectScreen} />}
        {screenId === 'repeated' && <RepeatedScreenMock onSelectScreen={onSelectScreen} />}
        {screenId === 'stacky' && <StackyScreenMock onSelectScreen={onSelectScreen} />}
        {screenId === 'calculator' && <CalculatorScreenMock onSelectScreen={onSelectScreen} />}
        {screenId === 'academic' && <AcademicSpaceScreenMock onSelectScreen={onSelectScreen} />}
      </div>
    </div>
  );
}

function circularDelta(index: number, activeIndex: number, length: number): number {
  let diff = index - activeIndex;
  if (diff > length / 2) diff -= length;
  if (diff < -length / 2) diff += length;
  return diff;
}

export function LandingAppShowcase() {
  const [activeId, setActiveId] = useState<ShowcaseScreenId>('explore');
  const activeIndex = Math.max(
    0,
    SHOWCASE_SCREENS.findIndex((item) => item.id === activeId)
  );
  const activeMeta = SHOWCASE_SCREENS[activeIndex] || SHOWCASE_SCREENS[0];

  return (
    <section id="inside-app" className="py-20 sm:py-28 px-4 sm:px-6 bg-[#F8FAFC] border-b border-slate-200/80 overflow-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Original Header Layout (with "App Store Preview" removed) */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-2xl">
            <div className="font-['JetBrains_Mono',monospace] text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              Inside PaperStack
            </div>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-5xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08]">
              Designed like a serious study tool,{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                not a chaotic file dump.
              </span>
            </h2>
          </div>
          <p className="text-base sm:text-lg text-slate-600 max-w-md leading-relaxed">
            Tap through the live screens below, or try Stacky’s{' '}
            <strong className="font-semibold text-[#0A2540]">Explain it in Pidgin</strong> button right inside the preview.
          </p>
        </div>

        {/* Original Left-Aligned Pill Selector Strip */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-10 no-scrollbar">
          {SHOWCASE_SCREENS.map((screen) => {
            const selected = screen.id === activeId;
            return (
              <button
                key={screen.id}
                type="button"
                onClick={() => setActiveId(screen.id)}
                className={`group flex items-center gap-2.5 rounded-full px-4 sm:px-5 py-2.5 text-sm font-bold whitespace-nowrap transition-all shrink-0 border ${selected
                  ? 'bg-[#0A2540] text-white border-[#0A2540] shadow-md'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#0A2540]/40 hover:text-[#0A2540]'
                  }`}
              >
                <span
                  className={`font-['JetBrains_Mono',monospace] text-xs ${selected ? 'text-[#FBBF24]' : 'text-slate-400'
                    }`}
                >
                  {screen.step}
                </span>
                <span>{screen.label}</span>
              </button>
            );
          })}
        </div>

        {/* Original 12-Column Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Editorial Context Card (Exact Original Design) */}
          <div className="lg:col-span-5 order-2 lg:order-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeMeta.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="rounded-[2rem] border border-slate-200 bg-white p-7 sm:p-9 shadow-[0_18px_45px_-24px_rgba(10,37,64,0.16)]"
              >
                <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 text-xs font-bold text-[#4F46E5] mb-5">
                  <span className="font-['JetBrains_Mono',monospace]">{activeMeta.step}</span>
                  <span>·</span>
                  <span>{activeMeta.tag}</span>
                </div>

                <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-2xl sm:text-3xl font-extrabold text-[#0A2540] tracking-[-0.02em] leading-snug mb-4">
                  {activeMeta.headline}
                </h3>

                <p className="text-base text-slate-600 leading-relaxed mb-7">{activeMeta.caption}</p>

                <div className="border-t border-slate-100 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <a
                    href="/welcome"
                    className="inline-flex items-center justify-center rounded-xl bg-[#0A2540] hover:bg-[#4F46E5] px-5 py-3 text-sm font-bold text-white transition-colors"
                  >
                    Try {activeMeta.label} Free
                  </a>
                  <span className="text-xs font-medium text-slate-500">
                    Interactive mockup · Tap icons inside the phone
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Phone Stage */}
          <div className="lg:col-span-7 order-1 lg:order-2">
            {/* 1. MOBILE (< sm) & DESKTOP (lg+) — Exact Original Design! */}
            <div className="relative flex sm:hidden lg:flex items-center justify-center py-4">
              <div
                className="absolute inset-x-2 sm:inset-x-8 inset-y-8 rounded-[2.75rem] bg-[#06182C] overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className="absolute inset-0 opacity-[0.09]"
                  style={{
                    backgroundImage: 'radial-gradient(#FBBF24 1.25px, transparent 1.25px)',
                    backgroundSize: '20px 20px',
                  }}
                />
              </div>

              <div className="relative z-10 flex items-center justify-center gap-5 sm:gap-7 px-2">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeId}
                    initial={{ opacity: 0, y: 16, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.98 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <PhoneHardwareFrame screenId={activeId} onSelectScreen={setActiveId} />
                  </motion.div>
                </AnimatePresence>

                <div className="hidden lg:block opacity-90 scale-[0.92] translate-y-4 transition-all">
                  <PhoneHardwareFrame
                    compact
                    screenId={SHOWCASE_SCREENS[(activeIndex + 1) % SHOWCASE_SCREENS.length].id}
                    onSelectScreen={setActiveId}
                  />
                </div>
              </div>
            </div>

            {/* 2. iPAD / TABLET ONLY (sm to lg: 640px–1023px) — Solid 3-Phone Stage Tucked Inside Container Behind Center */}
            <div className="hidden sm:flex lg:hidden relative h-[630px] rounded-[2.75rem] bg-[#06182C] overflow-hidden items-center justify-center px-4 py-6">
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.09]"
                aria-hidden="true"
                style={{
                  backgroundImage: 'radial-gradient(#FBBF24 1.25px, transparent 1.25px)',
                  backgroundSize: '20px 20px',
                }}
              />

              {SHOWCASE_SCREENS.map((screen, idx) => {
                const delta = circularDelta(idx, activeIndex, SHOWCASE_SCREENS.length);
                const isVisible = Math.abs(delta) <= 1;
                const isCenter = delta === 0;

                return (
                  <motion.div
                    key={screen.id}
                    initial={false}
                    animate={{
                      x: delta === 0 ? 0 : delta < 0 ? -168 : 168,
                      scale: isCenter ? 0.94 : 0.77,
                      opacity: isVisible ? 1 : 0,
                      zIndex: isCenter ? 30 : isVisible ? 20 : 5,
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 240,
                      damping: 28,
                      mass: 0.8,
                    }}
                    onClick={() => {
                      if (!isCenter && isVisible) setActiveId(screen.id);
                    }}
                    style={{
                      pointerEvents: isVisible ? 'auto' : 'none',
                    }}
                    className={`absolute top-1/2 -translate-y-1/2 ${
                      isCenter
                        ? 'rounded-[2.6rem] shadow-[0_32px_85px_rgba(0,0,0,0.88)]'
                        : isVisible
                          ? 'cursor-pointer brightness-[0.82] hover:brightness-95 transition-[filter]'
                          : ''
                    }`}
                  >
                    <div className={!isCenter ? 'pointer-events-none' : ''}>
                      <PhoneHardwareFrame screenId={screen.id} onSelectScreen={setActiveId} />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
