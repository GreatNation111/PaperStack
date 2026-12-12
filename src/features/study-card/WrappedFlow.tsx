import { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { buildStory, shareMessage, type StudyCardModel } from '@/lib/studyCard';
import { lightHaptic } from '@/lib/haptics';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { toast } from '@/lib/toast';
import { CardAtmosphere, StudyCardFace } from './StudyCardFace';
import { renderCardPng, shareCardPng } from './shareCard';
import { CARD_THEMES, REST_TILT } from './themes';
import './cardFonts';
import './studyCard.css';

const DISPLAY = '"Fraunces", "Iowan Old Style", Palatino, serif';
const SANS = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';

function useCount(value: number | null, digits: number, suffix: string, run: boolean) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(() => (reduced || !run || value == null ? value : 0));

  useEffect(() => {
    if (value == null) {
      setShown(null);
      return;
    }
    if (reduced || !run) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, run, reduced]);

  if (shown == null) return '';
  const text = digits > 0 ? String(shown).padStart(digits, '0') : String(shown);
  return `${text}${suffix}`;
}

function useCardTilt(enabled: boolean) {
  const reduced = usePrefersReducedMotion();
  const live = enabled && !reduced;
  const [tilt, setTilt] = useState(REST_TILT);
  const frame = useRef(0);
  const pending = useRef(REST_TILT);

  useEffect(() => {
    if (!live) return;
    const onDevice = (event: DeviceOrientationEvent) => {
      const x = Math.max(-1, Math.min(1, (event.gamma ?? 0) / 28));
      const y = Math.max(-1, Math.min(1, ((event.beta ?? 45) - 45) / 32));
      pending.current = { x, y };
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        setTilt(pending.current);
      });
    };
    window.addEventListener('deviceorientation', onDevice);
    return () => {
      window.removeEventListener('deviceorientation', onDevice);
      cancelAnimationFrame(frame.current);
    };
  }, [live]);

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!live) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({ x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) });
  };

  return {
    tilt: live ? tilt : REST_TILT,
    onPointerMove,
    onPointerLeave: () => {
      if (live) setTilt(REST_TILT);
    },
  };
}

function FitCard({
  model,
  theme,
  tilt,
  heroDisplay,
}: {
  model: StudyCardModel;
  theme: (typeof CARD_THEMES)[number];
  tilt: { x: number; y: number };
  heroDisplay?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const byWidth = node.clientWidth;
      const byHeight = (node.clientHeight * 1080) / 1920;
      setWidth(Math.max(200, Math.floor(Math.min(byWidth, byHeight))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="flex min-h-0 flex-1 items-center justify-center">
      <StudyCardFace model={model} theme={theme} width={width} tilt={tilt} heroDisplay={heroDisplay} />
    </div>
  );
}

export function WrappedFlow({ model, onBack }: { model: StudyCardModel; onBack: () => void }) {
  const reduced = usePrefersReducedMotion();
  const slides = buildStory(model);
  const [index, setIndex] = useState(0);
  const [themeIndex, setThemeIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, y: 0 });
  const theme = CARD_THEMES[themeIndex];
  const slide = slides[Math.min(index, slides.length - 1)];
  const counted = useCount(slide.value, slide.digits, slide.suffix, slide.numeric);
  const tilt = useCardTilt(true);
  const duration = slide.kind === 'intro' ? '3.2s' : '4.6s';

  const go = (delta: number) => {
    setIndex((current) => {
      const next = Math.min(slides.length - 1, Math.max(0, current + delta));
      if (next !== current) lightHaptic();
      return next;
    });
  };

  useEffect(() => {
    if (reduced || paused || slide.kind === 'card') return;
    const ms = slide.kind === 'intro' ? 3200 : 4600;
    const timer = window.setTimeout(() => go(1), ms);
    return () => window.clearTimeout(timer);
  }, [index, paused, reduced, slide.kind, slides.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length]);

  const shiftTheme = (delta: number) => {
    setThemeIndex((current) => (current + delta + CARD_THEMES.length) % CARD_THEMES.length);
    lightHaptic();
  };

  const share = async () => {
    if (exporting) return;
    lightHaptic(16);
    setExporting(true);
    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const node = exportRef.current;
      if (!node) throw new Error('missing card');
      const blob = await renderCardPng(node);
      const result = await shareCardPng(blob, shareMessage(model));
      if (result === 'downloaded') toast.success('Saved. Post it from your gallery.');
      if (result === 'shared') lightHaptic(18);
    } catch (error) {
      console.warn('[study-card] share failed', error);
      toast.error('Could not prepare the image. Try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black text-white">
      <div className="relative flex h-full w-full max-w-xl flex-col overflow-hidden" style={{ containerType: 'inline-size' }}>
        <CardAtmosphere theme={theme} tilt={tilt.tilt} />
        <div className="relative z-10 flex gap-1.5 px-4 pt-[max(12px,env(safe-area-inset-top))]">
          {slides.map((item, itemIndex) => {
            const filled = itemIndex < index || (itemIndex === index && (reduced || item.kind === 'card'));
            const current = itemIndex === index && !reduced && !paused && item.kind !== 'card';
            return (
              <div key={item.id} className="h-1 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: theme.line }}>
                <div
                  className={current ? 'ps-story-fill h-full w-full' : 'h-full'}
                  style={{
                    backgroundColor: theme.ink,
                    width: filled ? '100%' : undefined,
                    transform: itemIndex > index ? 'scaleX(0)' : undefined,
                    ['--ps-ms' as string]: duration,
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="relative z-10 flex items-center px-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="pressable grid size-10 place-items-center rounded-full bg-black/25 text-white"
            aria-label="Back"
          >
            <ChevronLeft className="size-6" />
          </button>
        </div>

        <div
          className="relative z-10 flex min-h-0 flex-1 flex-col"
          onPointerDown={(event) => {
            drag.current = { x: event.clientX, y: event.clientY };
            setPaused(true);
          }}
          onPointerUp={(event) => {
            setPaused(false);
            const dx = event.clientX - drag.current.x;
            const dy = event.clientY - drag.current.y;
            if (slide.kind === 'card' && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
              shiftTheme(dx < 0 ? 1 : -1);
            }
          }}
          onPointerCancel={() => setPaused(false)}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.id + theme.id}
              className="flex min-h-0 flex-1 flex-col"
              initial={reduced ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -16 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }}
            >
              {slide.kind === 'card' ? (
                <div
                  className="flex min-h-0 flex-1 flex-col px-5 pb-[max(16px,env(safe-area-inset-bottom))]"
                  onPointerMove={tilt.onPointerMove}
                  onPointerLeave={tilt.onPointerLeave}
                >
                  <FitCard model={model} theme={theme} tilt={tilt.tilt} />
                  <div className="mt-3 flex items-center justify-center gap-2">
                    {CARD_THEMES.map((item, itemIndex) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={item.name}
                        onClick={() => setThemeIndex(itemIndex)}
                        className="pressable h-2.5 rounded-full"
                        style={{
                          width: itemIndex === themeIndex ? 22 : 10,
                          background: itemIndex === themeIndex ? theme.accent : theme.ink,
                          opacity: itemIndex === themeIndex ? 1 : 0.35,
                        }}
                      />
                    ))}
                    <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.18em]" style={{ fontFamily: SANS, color: theme.ink, opacity: 0.8 }}>
                      {theme.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void share()}
                    disabled={exporting}
                    className="pressable mt-3 h-14 rounded-full text-sm font-extrabold tracking-[0.14em] uppercase disabled:opacity-70"
                    style={{ fontFamily: SANS, background: theme.id === 'paper' ? '#0A2540' : '#F6F1E6', color: theme.id === 'paper' ? '#F6F1E6' : '#0A2540' }}
                  >
                    {exporting ? 'Preparing…' : 'Share card'}
                  </button>
                  <p className="mt-2 text-center text-xs font-semibold" style={{ color: theme.ink, opacity: 0.72 }}>
                    WhatsApp, Stories, or your camera roll
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-end px-8 pb-16" style={{ color: theme.ink }}>
                  {slide.kind === 'intro' ? (
                    <>
                      <div className="text-xs font-bold tracking-[0.28em]" style={{ fontFamily: SANS, color: theme.accent }}>{slide.kicker}</div>
                      <div className="mt-4 font-bold italic leading-[0.9]" style={{ fontFamily: DISPLAY, fontSize: 'clamp(72px, 18cqi, 120px)' }}>{model.firstName}.</div>
                      <p className="mt-6 max-w-[14em] text-xl font-semibold leading-snug" style={{ fontFamily: SANS }}>{slide.line}</p>
                    </>
                  ) : (
                    <>
                      {slide.kicker ? (
                        <div className="text-xs font-bold tracking-[0.28em]" style={{ fontFamily: SANS, color: theme.accent }}>{slide.kicker}</div>
                      ) : null}
                      {slide.numeric ? (
                        <div className="mt-3 font-bold leading-[0.84] tracking-[-0.05em]" style={{ fontFamily: DISPLAY, fontSize: 'clamp(96px, 34cqi, 220px)' }}>{counted}</div>
                      ) : null}
                      <p className="mt-5 max-w-[16em] text-2xl font-semibold leading-snug" style={{ fontFamily: DISPLAY, fontStyle: 'italic' }}>{slide.line}</p>
                    </>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {slide.kind !== 'card' ? (
            <div className="absolute inset-0 flex">
              <button type="button" className="h-full w-[30%]" aria-label="Previous" onClick={() => go(-1)} />
              <button type="button" className="h-full w-[70%]" aria-label="Next" onClick={() => go(1)} />
            </div>
          ) : (
            <button type="button" className="absolute bottom-36 left-0 top-0 w-[18%]" aria-label="Previous" onClick={() => go(-1)} />
          )}
        </div>
      </div>

      {exporting ? (
        <div
          aria-hidden
          style={{ position: 'fixed', left: -2000, top: 0, width: 1080, height: 1920, pointerEvents: 'none' }}
        >
          <div ref={exportRef}>
            <StudyCardFace model={model} theme={theme} width={1080} tilt={REST_TILT} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
