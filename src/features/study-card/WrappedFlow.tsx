import { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { buildStory, shareMessage, type StudyCardModel } from '@/lib/studyCard';
import { lightHaptic } from '@/lib/haptics';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { toast } from '@/lib/toast';
import { CardAtmosphere, StudyCardFace } from './StudyCardFace';
import { renderCardPng, shareCardPng } from './shareCard';
import type { createWrappedTracker } from './wrappedClient';
import { CARD_THEMES, REST_TILT } from './themes';
import './cardFonts';
import './studyCard.css';

const DISPLAY = 'Inter, system-ui, sans-serif';
const SANS = DISPLAY;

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
      setWidth(Math.max(1, Math.floor(Math.min(byWidth, byHeight))));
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

export function WrappedFlow({ model, onBack, sharing = true, tracker = null, analytics = false }: { model: StudyCardModel; onBack: () => void; sharing?: boolean; tracker?: ReturnType<typeof createWrappedTracker> | null; analytics?: boolean }) {
  const reduced = usePrefersReducedMotion();
  const slides = buildStory(model);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportBusy = useRef(false);
  const preparedBlob = useRef<Blob | null>(null);
  const [ready, setReady] = useState(false);
  const theme = CARD_THEMES[0];
  const slide = slides[Math.min(index, slides.length - 1)];
  useEffect(() => { if (analytics) tracker?.record('view'); }, [tracker, analytics]);
  useEffect(() => { if (analytics && slide.kind === 'card') tracker?.record('finish'); }, [tracker, analytics, slide.kind]);
  useEffect(() => {
    if (slide.kind !== 'card' || !sharing) return;
    let cancelled = false;
    preparedBlob.current = null; setReady(false);
    void renderCardPng(model).then(blob => { if (!cancelled) { preparedBlob.current = blob; setReady(true); } }).catch(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [model, slide.kind, sharing]);
  const counted = useCount(slide.value, slide.digits, slide.suffix, slide.numeric);
  const tilt = REST_TILT;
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

  const share = async () => {
    if (exportBusy.current || !sharing) return;
    exportBusy.current = true;
    const shareId = tracker?.shareId();
    if (shareId) tracker?.record('attempt', shareId);
    lightHaptic(16);
    setExporting(true);
    try {
      const blob = preparedBlob.current || await renderCardPng(model);
      const result = await shareCardPng(blob, shareMessage(model));
      if (shareId) tracker?.record(result, shareId);
      if (result === 'downloaded') toast.success('Download requested. Check your files.');
      if (result === 'shared') lightHaptic(18);
    } catch (error) {
      if (shareId) tracker?.record('failed', shareId);
      console.warn('[study-card] share failed', error);
      toast.error('Could not prepare the image. Try again.');
    } finally {
      exportBusy.current = false;
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black text-white">
      <div className="relative flex h-full w-full max-w-xl flex-col overflow-hidden" style={{ containerType: 'inline-size' }}>
        <CardAtmosphere theme={theme} tilt={tilt} />
        <div aria-hidden className="relative z-10 flex gap-1.5 px-4 pt-[max(12px,env(safe-area-inset-top))]">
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

        <div className="relative z-10 flex items-center gap-2 px-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="pressable grid size-10 place-items-center rounded-full bg-black/25 text-white"
            aria-label="Back"
          >
            <ChevronLeft className="size-6" />
          </button>
          {slide.kind === 'card' ? <button type="button" className="ml-auto pressable min-h-11 px-3 text-sm font-semibold" onClick={() => go(-1)}>Previous story</button> : <button type="button" className="ml-auto pressable min-h-11 px-3 text-sm font-semibold" onClick={() => setIndex(slides.length - 1)}>Skip to recap</button>}
        </div>

        <div
          className="relative z-10 flex min-h-0 flex-1 flex-col"
          onPointerDown={() => {
            setPaused(true);
          }}
          onPointerUp={() => {
            setPaused(false);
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
                >
                  <FitCard model={model} theme={theme} tilt={tilt} />
                  {sharing && <><button
                    type="button"
                    onClick={() => void share()}
                    disabled={exporting || !ready}
                    className="pressable mt-3 h-14 rounded-full text-sm font-extrabold tracking-[0.14em] uppercase disabled:opacity-70"
                    style={{ fontFamily: SANS, background: theme.accent, color: theme.base }}
                  >
                    {exporting || !ready ? 'Preparing…' : 'Share card'}
                  </button>
                  <p className="mt-2 text-center text-xs font-semibold" style={{ color: theme.ink, opacity: 0.72 }}>
                    WhatsApp, Stories, or your camera roll
                  </p></>}
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-end px-8 pb-16" style={{ color: theme.ink }}>
                  {slide.kind === 'intro' ? (
                    <>
                      <div className="text-xs font-bold tracking-[0.28em]" style={{ fontFamily: SANS, color: theme.accent }}>{slide.kicker}</div>
                      <div className="mt-4 font-bold leading-[0.9]" style={{ fontFamily: DISPLAY, fontSize: 'clamp(72px, 18cqi, 120px)' }}>{model.firstName}.</div>
                      <p className="mt-6 max-w-[14em] text-xl font-semibold leading-snug" style={{ fontFamily: SANS }}>{slide.line}</p>
                    </>
                  ) : (
                    <>
                      {slide.kicker ? (
                        <div className="text-xs font-bold tracking-[0.28em]" style={{ fontFamily: SANS, color: theme.accent }}>{slide.kicker}</div>
                      ) : null}
                      {slide.numeric ? (
                        <div className="mt-3 font-bold leading-[0.84] tracking-[-0.05em]" style={{ fontFamily: DISPLAY, fontSize: slide.digits > 4 || counted.length > 4 ? 'clamp(48px, 18cqi, 100px)' : 'clamp(72px, 27cqi, 200px)' }}>{counted}</div>
                      ) : null}
                      <p className="mt-5 max-w-[16em] text-2xl font-semibold leading-snug" style={{ fontFamily: DISPLAY }}>{slide.line}</p>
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
          ) : null}
        </div>
      </div>

    </div>
  );
}
