import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, Download, Search } from 'lucide-react';

const CLEAN_PAPERS = [
  {
    code: 'GSP 101',
    title: 'all pages · saved offline ✓',
    href: '/unn/gsp-101-past-questions',
    tilt: -1.4,
  },
  {
    code: 'ITE 403',
    title: 'Management of Industrial Laboratory',
    href: '/unn/industrial-technical-education/ite-403-past-questions',
    tilt: 1.1,
  },
  {
    code: 'ZEB 441',
    title: 'Fisheries biology',
    href: '/unn/biology-education/zeb-441-past-questions',
    tilt: -0.9,
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    stepLabel: 'STEP 1',
    title: 'Type your course code.',
    body: 'Search your course code, or pick your school and department.',
    activeRotate: -1.8,
    buriedRotate: -3.8,
    buriedX: -8,
    accent: '#4F46E5',
    preview: (
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center gap-2 font-['JetBrains_Mono',monospace] text-xs text-[#0A2540]">
        <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <span>ITE 403</span>
        <span className="inline-block h-3.5 w-[2px] bg-[#4F46E5] animate-pulse" />
      </div>
    ),
  },
  {
    number: '02',
    stepLabel: 'STEP 2',
    title: 'Open the paper.',
    body: 'Make a free account, then read the full paper for any year on file.',
    activeRotate: 1.6,
    buriedRotate: 3.4,
    buriedX: 8,
    accent: '#0D9488',
    preview: (
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 space-y-1.5">
        <div className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-600">
          2025/2026 · First semester
        </div>
        <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
          Free account. No card.
        </span>
      </div>
    ),
  },
  {
    number: '03',
    stepLabel: 'STEP 3',
    title: 'Check what keeps coming back.',
    body: 'See the repeated questions, then ask Stacky how to answer them.',
    activeRotate: -1.3,
    buriedRotate: -2.8,
    buriedX: -6,
    accent: '#0A2540',
    preview: (
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex items-center gap-2 overflow-hidden">
        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[9px] font-extrabold text-amber-800 shrink-0">
          NEAR
        </span>
        <span className="font-['JetBrains_Mono',monospace] text-[11px] text-[#0A2540] truncate">
          maintenance 2024/25 · 2025/26
        </span>
      </div>
    ),
  },
] as const;

export function LandingNightBeforeSection({ onFindCourse }: { onFindCourse: () => void }) {
  const [activePaperIdx, setActivePaperIdx] = useState(0);
  const [activeStackStep, setActiveStackStep] = useState(0);
  const cardStackRef = useRef<HTMLDivElement>(null);
  const activeStepRef = useRef(0);
  const cooldownUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);

  activeStepRef.current = activeStackStep;

  useEffect(() => {
    const el = cardStackRef.current;
    if (!el) return;

    const MAX_IDX = HOW_IT_WORKS_STEPS.length - 1;
    const STEP_COOLDOWN_MS = 380;

    // Scoped strictly to the card stack element itself:
    // Scrolling/swiping ON the card locks the page and flips 01 <-> 02 <-> 03.
    // Scrolling/swiping anywhere OUTSIDE the card scrolls the page normally!
    const onWheel = (event: WheelEvent) => {
      const dy = event.deltaY;
      if (Math.abs(dy) < 2) return;

      const direction: 'down' | 'up' = dy > 0 ? 'down' : 'up';
      const current = activeStepRef.current;
      const now = performance.now();
      const needsStepDown = direction === 'down' && current < MAX_IDX;
      const needsStepUp = direction === 'up' && current > 0;
      const settling = now < cooldownUntilRef.current;

      if (!needsStepDown && !needsStepUp) {
        if (settling) event.preventDefault();
        wheelAccumRef.current = 0;
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (settling) return;

      wheelAccumRef.current += dy;
      if (Math.abs(wheelAccumRef.current) < 36) return;

      wheelAccumRef.current = 0;
      cooldownUntilRef.current = now + STEP_COOLDOWN_MS;
      const next =
        direction === 'down' ? Math.min(MAX_IDX, current + 1) : Math.max(0, current - 1);
      activeStepRef.current = next;
      setActiveStackStep(next);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      touchStartYRef.current = event.touches[0].clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (touchStartYRef.current === null || event.touches.length !== 1) return;
      const currentY = event.touches[0].clientY;
      const dy = touchStartYRef.current - currentY; // > 0 means swiping up (moving forward 01 -> 03)
      if (Math.abs(dy) < 8) return;

      const direction: 'down' | 'up' = dy > 0 ? 'down' : 'up';
      const current = activeStepRef.current;
      const now = performance.now();
      const needsStepDown = direction === 'down' && current < MAX_IDX;
      const needsStepUp = direction === 'up' && current > 0;
      const settling = now < cooldownUntilRef.current;

      if (!needsStepDown && !needsStepUp) {
        if (settling) event.preventDefault();
        return;
      }

      // Lock page scroll only while finger is dragging on the card stack itself
      event.preventDefault();
      event.stopPropagation();

      if (settling || Math.abs(dy) < 30) return;

      touchStartYRef.current = currentY;
      cooldownUntilRef.current = now + STEP_COOLDOWN_MS;
      const next =
        direction === 'down' ? Math.min(MAX_IDX, current + 1) : Math.max(0, current - 1);
      activeStepRef.current = next;
      setActiveStackStep(next);
    };

    const onTouchEnd = () => {
      touchStartYRef.current = null;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return (
    <>
      {/* Section 1: THE NIGHT BEFORE — Full content on BOTH Mobile, iPad, and Desktop */}
      <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-white border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-6">
            <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              THE NIGHT BEFORE
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] mb-7">
              No more scrolling 400 unread class messages{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                the night before an exam.
              </span>
            </h2>

            {/* 3 Feature Rows — Visible on Mobile, iPad, and Desktop */}
            <div className="space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#262063] shrink-0">
                  <img src="/feature-art/pastquestions-icon.svg" alt="" className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#0A2540]">
                    Every paper under its course code.
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Type your course code and open the year you want.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0C352B] shrink-0">
                  <img src="/feature-art/repeated-icon.svg" alt="" className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#0A2540]">
                    Full papers. No missing page two.
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">
                    No rotated WhatsApp camera shots either.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D4A41] text-white shrink-0">
                  <Download className="h-4.5 w-4.5" strokeWidth={2.2} />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#0A2540]">
                    Saved for when the network drops.
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Keep up to 3 papers offline on Free.
                  </p>
                </div>
              </div>

              <a
                href="#repeats"
                className="inline-flex items-center gap-1.5 pt-2 text-sm font-bold text-[#4F46E5] hover:underline"
              >
                <span>See a repeated question</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Right Column: CLASS GROUP chaos vs PAPERSTACK — Visible on Mobile, iPad, and Desktop */}
          <div className="lg:col-span-6">
            <div className="rounded-[1.75rem] border border-slate-200/90 bg-white shadow-[0_24px_60px_-28px_rgba(10,37,64,0.2)] overflow-hidden">
              {/* Top messy WhatsApp Class Group panel */}
              <div className="bg-[#EBE6DF] p-5 sm:p-6 pb-5 border-b border-slate-200/80">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3.5">
                  CLASS GROUP
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl bg-white p-3.5 shadow-2xs max-w-[86%]">
                    <div className="rounded-lg bg-[#D8D1C7] p-3 space-y-1.5 mb-2">
                      <div className="h-1.5 w-4/5 rounded-full bg-[#C1B9AE]" />
                      <div className="h-1.5 w-full rounded-full bg-[#C1B9AE]" />
                      <div className="h-1.5 w-3/5 rounded-full bg-[#C1B9AE]" />
                    </div>
                    <span className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-500">
                      IMG_2041.jpg
                    </span>
                  </div>

                  <div className="rounded-xl bg-white p-3.5 shadow-2xs max-w-[60%] sm:max-w-[54%]">
                    <div className="rounded-lg bg-[#D8D1C7] p-3 space-y-1.5 mb-2 -rotate-3">
                      <div className="h-1.5 w-5/6 rounded-full bg-[#C1B9AE]" />
                      <div className="h-1.5 w-full rounded-full bg-[#C1B9AE]" />
                      <div className="h-1.5 w-2/3 rounded-full bg-[#C1B9AE]" />
                    </div>
                    <span className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-500">
                      page 1 of ?
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="rounded-xl bg-white px-3.5 py-2 font-['JetBrains_Mono',monospace] text-[11px] text-slate-500 flex-1 max-w-[66%]">
                      forwarded many times
                    </div>
                    <span className="rounded-full bg-[#22C55E] px-3 py-1 font-['JetBrains_Mono',monospace] text-[11px] font-bold text-white shadow-xs shrink-0">
                      400 unread
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom crisp PaperStack sorted papers */}
              <div className="bg-white p-5 sm:p-6">
                <div className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3.5">
                  PAPERSTACK
                </div>

                <div className="space-y-2.5">
                  {CLEAN_PAPERS.map((paper, idx) => {
                    const active = idx === activePaperIdx;
                    return (
                      <motion.a
                        key={paper.code}
                        href={paper.href}
                        onMouseEnter={() => setActivePaperIdx(idx)}
                        animate={{
                          rotate: active ? paper.tilt : 0,
                          scale: active ? 1.015 : 1,
                          y: active ? -2 : 0,
                        }}
                        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                          active
                            ? 'border-[#4F46E5]/50 bg-[#FAFBFD] shadow-sm'
                            : 'border-slate-200/90 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-['JetBrains_Mono',monospace] text-xs font-bold text-[#0A2540] shrink-0">
                            {paper.code}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-[#0A2540] truncate">
                            {paper.title}
                          </span>
                        </div>
                        {idx === 0 ? (
                          <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                      </motion.a>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: HOW IT WORKS — From course code to repeats. (Desktop 3-col grid; Mobile/iPad card-scoped scroll-locked tilted paper stack!) */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-10 xl:px-14 bg-[#F8FAFC] border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto">
          <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
            HOW IT WORKS
          </p>
          <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-4xl font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08] mb-8 sm:mb-10">
            From course code{' '}
            <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
              to repeats.
            </span>
          </h2>

          {/* Desktop 3-column connected grid */}
          <div className="hidden lg:grid rounded-[1.75rem] border border-slate-200/90 bg-white shadow-[0_18px_48px_-28px_rgba(10,37,64,0.16)] grid-cols-3 divide-x divide-slate-200/80 overflow-hidden">
            {HOW_IT_WORKS_STEPS.map((step, idx) => (
              <motion.div
                key={step.number}
                whileHover={{ y: -3 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                onMouseEnter={() => setActiveStackStep(idx)}
                className="p-8 flex flex-col justify-between bg-white hover:bg-[#FAFBFD] transition-colors"
              >
                <div>
                  <div className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-4">
                    {step.stepLabel}
                  </div>
                  <div className="rounded-2xl bg-[#F8FAFC] border border-slate-100 p-4 mb-6 min-h-[84px] flex flex-col justify-center">
                    {step.preview}
                  </div>
                  <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Mobile & iPad: Card-scoped scroll-locked tilted paper stack */}
          <div className="lg:hidden">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-1.5">
                {HOW_IT_WORKS_STEPS.map((step, idx) => (
                  <button
                    key={step.number}
                    type="button"
                    onClick={() => setActiveStackStep(idx)}
                    className={`rounded-full px-3 py-1 font-['JetBrains_Mono',monospace] text-xs font-extrabold transition-all ${
                      idx === activeStackStep
                        ? 'bg-[#0A2540] text-white scale-105'
                        : idx < activeStackStep
                          ? 'bg-indigo-100 text-[#4F46E5]'
                          : 'bg-slate-200/70 text-slate-500'
                    }`}
                  >
                    {step.number}
                  </button>
                ))}
              </div>
              <span className="font-['JetBrains_Mono',monospace] text-[10px] font-bold text-[#4F46E5]">
                {activeStackStep < HOW_IT_WORKS_STEPS.length - 1
                  ? `Scroll card (${activeStackStep + 1}/${HOW_IT_WORKS_STEPS.length})`
                  : `Done (${HOW_IT_WORKS_STEPS.length}/${HOW_IT_WORKS_STEPS.length})`}
              </span>
            </div>

            <div
              ref={cardStackRef}
              className="relative grid grid-cols-1 items-center min-h-[225px] max-w-lg mx-auto px-1 py-2 mb-6 overscroll-contain"
            >
              {HOW_IT_WORKS_STEPS.map((step, idx) => {
                const isStackedOrActive = idx <= activeStackStep;
                const isCurrent = idx === activeStackStep;
                const depthBehind = Math.max(0, activeStackStep - idx);
                return (
                  <motion.div
                    key={step.number}
                    initial={false}
                    animate={{
                      y: isStackedOrActive ? -depthBehind * 10 : 120,
                      x: isCurrent ? 0 : isStackedOrActive ? step.buriedX : 0,
                      scale: isCurrent ? 1 : isStackedOrActive ? 1 - depthBehind * 0.03 : 0.94,
                      rotate: isCurrent
                        ? step.activeRotate
                        : isStackedOrActive
                          ? step.buriedRotate
                          : step.activeRotate * 2,
                      opacity: isStackedOrActive ? 1 : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 250, damping: 26 }}
                    onClick={() =>
                      setActiveStackStep((prev) => (prev + 1) % HOW_IT_WORKS_STEPS.length)
                    }
                    style={{
                      zIndex: 10 + idx,
                      pointerEvents: isStackedOrActive ? 'auto' : 'none',
                    }}
                    className="col-start-1 row-start-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_18px_40px_-18px_rgba(10,37,64,0.22)] relative overflow-hidden cursor-pointer"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1.5"
                      style={{ backgroundColor: step.accent }}
                    />
                    <div className="flex items-center justify-between mb-3">
                      <span className="inline-flex h-7 w-10 items-center justify-center rounded-full bg-[#0A2540] font-['JetBrains_Mono',monospace] text-xs font-bold text-white">
                        {step.number}
                      </span>
                      <span className="font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {step.stepLabel} / 03
                      </span>
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-lg font-extrabold text-[#0A2540] mb-1.5">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-3.5">{step.body}</p>
                    {step.preview}
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div className="mt-8">
            <button
              type="button"
              onClick={onFindCourse}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white px-6 py-3.5 text-sm font-bold transition-colors shadow-[0_12px_28px_-10px_rgba(79,70,229,0.55)] cursor-pointer"
            >
              <span>Find my course</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
