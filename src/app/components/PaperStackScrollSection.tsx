import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, FileCheck2, Pin } from 'lucide-react';

interface StackItem {
  number: string;
  stamp: string;
  courseRef: string;
  kicker: string;
  title: string;
  body: string;
  meta: string;
  activeRotate: number;
  buriedRotate: number;
  buriedX: number;
  accentColor: string;
  badgeBg: string;
}

const STACK_CARDS: StackItem[] = [
  {
    number: '01',
    stamp: 'UNN (Epe Campus) · PAST SCRIPT',
    courseRef: 'MCB 201 · 2024/2025',
    kicker: 'Free Past Question Archive',
    title: 'Complete, legible question papers sorted by course code and session.',
    body: 'Type the course code on your timetable and open full past examination papers from previous academic sessions. No missing page two, no rotated WhatsApp camera shots, and you can save papers to read offline when campus network drops.',
    meta: 'Department · Level · Semester · Academic Session',
    activeRotate: -2.2,
    buriedRotate: -4.4,
    buriedX: -10,
    accentColor: '#4F46E5',
    badgeBg: 'bg-indigo-50 text-[#4F46E5] border-indigo-200/80',
  },
  {
    number: '02',
    stamp: '3× VERIFIED REPEAT',
    courseRef: 'ITE 403 · Q7 & Q3',
    kicker: 'High-Yield Revision',
    title: 'See the exact questions examiners keep bringing back.',
    body: 'Lecturers recycle core concepts across sessions. PaperStack links word-for-word and reworded repeat questions across multiple years so you know which topics deserve your energy first.',
    meta: 'Exact & near-repeat grouping · Direct link to each paper',
    activeRotate: 2.1,
    buriedRotate: 4.1,
    buriedX: 11,
    accentColor: '#0D9488',
    badgeBg: 'bg-teal-50 text-teal-700 border-teal-200/80',
  },
  {
    number: '03',
    stamp: 'MARKING GUIDE + PIDGIN',
    courseRef: 'STACKY AI · 10 MARKS',
    kicker: 'Stacky AI Inside Every Paper',
    title: 'Get tough questions broken down for full marks, or explained in Pidgin.',
    body: 'Reading a past paper without a marking guide can still leave you stuck. Open Stacky right beside any question to see how to structure a 10-mark answer, test yourself, or switch the explanation into plain Pidgin.',
    meta: 'Free daily explanations · Refilled every morning',
    activeRotate: -1.7,
    buriedRotate: -3.2,
    buriedX: -8,
    accentColor: '#4338CA',
    badgeBg: 'bg-violet-50 text-violet-700 border-violet-200/80',
  },
  {
    number: '04',
    stamp: '5.0 SCALE · 6:00 AM ALERT',
    courseRef: 'CGPA 4.58 · FIRST CLASS',
    kicker: '5.0 Scale GPA & Filtered Timetable',
    title: 'Know the grades you need, and only see the exam dates you actually sit for.',
    body: 'Select your department and level to load official courses and credit units automatically, or import your result sheet PDF. During exams, your timetable filters out other levels and options and sends a 6:00 AM reminder on paper mornings.',
    meta: 'Auto-saved drafts · Target CGPA simulator · Venue overrides',
    activeRotate: 1.8,
    buriedRotate: 2.5,
    buriedX: 6,
    accentColor: '#0A2540',
    badgeBg: 'bg-slate-100 text-[#0A2540] border-slate-300/80',
  },
];

export function PaperStackScrollSection() {
  // Attach scroll-lock directly to the card stack stage (NOT the outer <section>),
  // so on mobile & iPad you scroll freely past the intro copy until Card 01 itself is centered & 100% visible!
  const stackStageRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeRef = useRef(0);
  const cooldownUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);

  activeRef.current = activeIndex;

  useEffect(() => {
    const stageEl = stackStageRef.current;
    if (!stageEl || typeof window === 'undefined') return;

    const MAX_IDX = STACK_CARDS.length - 1;
    const STEP_COOLDOWN_MS = 450;

    const getIdealTop = (stageHeight: number) => {
      const navHeight = window.innerWidth >= 640 ? 80 : 64;
      const availHeight = Math.max(320, window.innerHeight - navHeight);
      // Center the card stage inside the visible viewport below the sticky header
      return navHeight + Math.max(14, Math.min(185, (availHeight - stageHeight) * 0.48));
    };

    const alignStageSmoothly = () => {
      const rect = stageEl.getBoundingClientRect();
      const idealTop = getIdealTop(rect.height);
      const drift = rect.top - idealTop;
      if (Math.abs(drift) > 12 && Math.abs(drift) < 220) {
        window.scrollBy({ top: drift, behavior: 'auto' });
      }
    };

    const isStageInLockZone = (direction: 'down' | 'up') => {
      const rect = stageEl.getBoundingClientRect();
      const navHeight = window.innerWidth >= 640 ? 80 : 64;
      const idealTop = getIdealTop(rect.height);

      if (direction === 'down') {
        // Engage only once the card stack itself has scrolled into centered view
        // (and before it scrolls off the top).
        return (
          rect.top <= idealTop + 42 &&
          rect.top >= navHeight - 85 &&
          rect.bottom >= navHeight + Math.min(rect.height * 0.65, 250)
        );
      }

      // Scrolling back up into the card stack from below
      return rect.top >= navHeight - 110 && rect.top <= idealTop + 85;
    };

    const onWheel = (event: WheelEvent) => {
      const dy = event.deltaY;
      if (Math.abs(dy) < 2) return;

      const direction: 'down' | 'up' = dy > 0 ? 'down' : 'up';
      const current = activeRef.current;
      const now = performance.now();

      const needsStepDown = direction === 'down' && current < MAX_IDX;
      const needsStepUp = direction === 'up' && current > 0;
      const settlingBoundary = now < cooldownUntilRef.current;

      if (!isStageInLockZone(direction)) {
        wheelAccumRef.current = 0;
        return;
      }

      if (!needsStepDown && !needsStepUp) {
        if (settlingBoundary) {
          event.preventDefault();
        }
        wheelAccumRef.current = 0;
        return;
      }

      // Lock page scroll directly on the centered card stack while flipping 01 -> 02 -> 03 -> 04
      event.preventDefault();
      alignStageSmoothly();

      if (settlingBoundary) return;

      wheelAccumRef.current += dy;
      if (Math.abs(wheelAccumRef.current) < 46) return;

      wheelAccumRef.current = 0;
      cooldownUntilRef.current = now + STEP_COOLDOWN_MS;

      if (direction === 'down') {
        const next = Math.min(MAX_IDX, current + 1);
        activeRef.current = next;
        setActiveIndex(next);
      } else {
        const prev = Math.max(0, current - 1);
        activeRef.current = prev;
        setActiveIndex(prev);
      }
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      touchStartYRef.current = event.touches[0].clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (touchStartYRef.current === null || event.touches.length !== 1) return;
      const currentY = event.touches[0].clientY;
      const dy = touchStartYRef.current - currentY; // > 0 means swiping up (scrolling down)
      if (Math.abs(dy) < 10) return;

      const direction: 'down' | 'up' = dy > 0 ? 'down' : 'up';
      const current = activeRef.current;
      const now = performance.now();

      const needsStepDown = direction === 'down' && current < MAX_IDX;
      const needsStepUp = direction === 'up' && current > 0;
      const settlingBoundary = now < cooldownUntilRef.current;

      if (!isStageInLockZone(direction)) return;

      if (!needsStepDown && !needsStepUp) {
        if (settlingBoundary) event.preventDefault();
        return;
      }

      // Lock native page scroll right on the centered card stack so 100% of the card stays readable
      event.preventDefault();
      alignStageSmoothly();

      if (settlingBoundary || Math.abs(dy) < 38) return;

      touchStartYRef.current = currentY;
      cooldownUntilRef.current = now + STEP_COOLDOWN_MS;

      if (direction === 'down') {
        const next = Math.min(MAX_IDX, current + 1);
        activeRef.current = next;
        setActiveIndex(next);
      } else {
        const prev = Math.max(0, current - 1);
        activeRef.current = prev;
        setActiveIndex(prev);
      }
    };

    const onTouchEnd = () => {
      touchStartYRef.current = null;
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return (
    <section
      id="features"
      className="py-16 sm:py-24 px-4 sm:px-6 bg-white border-b border-slate-200/80 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Balanced Column: Copy + Nigerian Campus Student Card */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-indigo-50 border border-indigo-100 px-3 py-1 font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider text-[#4F46E5] mb-3.5">
            <span>Built for Nigerian Campuses</span>
          </div>

          <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-4xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.1] mb-4">
            No more scrolling 400 unread class messages the night before an exam.
          </h2>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
            Scroll through the stack to see how PaperStack keeps your past papers, repeated questions, Stacky explanations, and 5.0 CGPA working together.
          </p>

          {/* Framed Nigerian Campus Student Card */}
          <div className="relative max-w-md">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-3xl border-2 border-[#4F46E5]/20 rotate-2 translate-x-2 translate-y-2 pointer-events-none"
            />
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-[#0A2540] shadow-lg flex items-center gap-4 p-3.5 sm:p-4 text-white">
              <img
                src="/landing/campus-student.jpg"
                alt="Nigerian university student walking on campus with notebooks and phone"
                width={320}
                height={400}
                loading="lazy"
                className="h-24 w-20 sm:h-28 sm:w-24 rounded-2xl object-cover object-top shrink-0"
              />
              <div className="min-w-0 pr-1">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-wider text-indigo-300 mb-1">
                  Zero Manual Unit Counting
                </div>
                <div className="text-sm font-extrabold leading-snug mb-1.5">
                  Official courses &amp; credit units load automatically.
                </div>
                <a
                  href="/welcome"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#FBBF24] hover:underline"
                >
                  <span>Open free calculator</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Scroll-Lock Target Directly on the Card Stack */}
        <div ref={stackStageRef} className="lg:col-span-7 flex flex-col items-center scroll-mt-20">
          {/* Interactive Stack Progress Pills */}
          <div className="flex items-center justify-between w-full max-w-xl mb-4 sm:mb-5 px-1 gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              {STACK_CARDS.map((card, idx) => {
                const isCurrent = idx === activeIndex;
                const isStacked = idx < activeIndex;
                return (
                  <button
                    key={card.number}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-full px-3 py-1 font-['JetBrains_Mono',monospace] text-xs font-extrabold transition-all ${
                      isCurrent
                        ? 'bg-[#4F46E5] text-white shadow-xs scale-105'
                        : isStacked
                          ? 'bg-[#0A2540] text-white/90'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                  >
                    {card.number}
                  </button>
                );
              })}
            </div>
            <span className="font-['JetBrains_Mono',monospace] text-[10px] sm:text-[11px] font-semibold text-slate-400 text-right">
              {activeIndex < STACK_CARDS.length - 1
                ? `Scroll to pull sheet (${activeIndex + 1}/${STACK_CARDS.length})`
                : `Stack complete (${STACK_CARDS.length}/${STACK_CARDS.length}) · Scroll ↓`}
            </span>
          </div>

          {/* Fanned Paper Stack Stage */}
          <div className="relative w-full max-w-xl py-3 sm:py-4 px-2 sm:px-4">
            {/* Subtle Desk Under-Sheet */}
            <div
              aria-hidden="true"
              className="absolute inset-x-5 top-6 bottom-2 rounded-[1.75rem] border border-slate-200/80 bg-slate-100/90 rotate-[3.2deg] pointer-events-none"
            />

            <div className="relative grid grid-cols-1 items-center min-h-[330px] sm:min-h-[355px]">
              {STACK_CARDS.map((item, idx) => {
                const isStackedOrActive = idx <= activeIndex;
                const isCurrent = idx === activeIndex;
                const depthBehind = Math.max(0, activeIndex - idx);

                return (
                  <motion.article
                    key={item.number}
                    initial={false}
                    animate={{
                      y: isStackedOrActive ? -depthBehind * 11 : 340,
                      x: isCurrent ? 0 : isStackedOrActive ? item.buriedX : 0,
                      scale: isCurrent ? 1 : isStackedOrActive ? 1 - depthBehind * 0.025 : 0.94,
                      rotate: isCurrent
                        ? item.activeRotate
                        : isStackedOrActive
                          ? item.buriedRotate
                          : item.activeRotate * 2.5,
                      opacity: isStackedOrActive ? 1 : 0,
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 235,
                      damping: 25,
                      mass: 0.75,
                    }}
                    onClick={() => {
                      if (idx < activeIndex) setActiveIndex(idx);
                    }}
                    style={{
                      zIndex: 10 + idx,
                      pointerEvents: isStackedOrActive ? 'auto' : 'none',
                    }}
                    className={`col-start-1 row-start-1 w-full rounded-[1.75rem] border bg-white p-6 sm:p-8 lg:p-9 relative overflow-hidden will-change-transform ${
                      isCurrent
                        ? 'border-slate-300 shadow-[0_26px_65px_-20px_rgba(10,37,64,0.24),0_2px_10px_rgba(10,37,64,0.06)]'
                        : 'border-slate-200/95 shadow-md cursor-pointer'
                    }`}
                  >
                    {/* Colored Top Exam Sheet Margin */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-2"
                      style={{ backgroundColor: item.accentColor }}
                    />
                    {/* Ruled Paper Lines */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-12 bottom-0 opacity-[0.35]"
                      style={{
                        backgroundImage: 'linear-gradient(to bottom, transparent 31px, #F1F5F9 32px)',
                        backgroundSize: '100% 32px',
                      }}
                    />

                    {/* Corner Pin Accent */}
                    <div
                      aria-hidden="true"
                      className="absolute top-5 right-5 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400 shadow-2xs"
                    >
                      <Pin className="h-3.5 w-3.5 rotate-12" />
                    </div>

                    <div className="relative z-10">
                      <div className="flex flex-wrap items-center gap-2.5 pr-10 mb-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-['JetBrains_Mono',monospace] text-xs font-extrabold ${item.badgeBg}`}
                        >
                          <span>SHEET {item.number}</span>
                        </span>
                        <span className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          {item.stamp}
                        </span>
                      </div>

                      <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5] mb-2">
                        {item.kicker}
                      </p>

                      <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl sm:text-2xl lg:text-[1.65rem] font-extrabold text-[#0A2540] tracking-[-0.025em] leading-[1.2] mb-3">
                        {item.title}
                      </h3>

                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                        {item.body}
                      </p>

                      <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-['JetBrains_Mono',monospace] text-[11px] font-semibold text-slate-500">
                          {item.meta}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 font-['JetBrains_Mono',monospace] text-[10px] font-bold text-[#0A2540]">
                          <FileCheck2 className="h-3 w-3 text-[#4F46E5]" />
                          {item.courseRef}
                        </span>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
