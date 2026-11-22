import { useEffect, useState } from 'react';
import { AI_NAME } from './constants';
import { IconCamera, IconImage } from './icons';
import { SIMILAR_HITS, SNAP_FOUND_HEADLINE } from './sampleData';
import { StackyBlob } from './StackyBlob';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

interface SnapQuestionProps {
  onExplain: () => void;
}

type Phase = 'ready' | 'scanning' | 'found';

export function SnapQuestion({ onExplain }: SnapQuestionProps) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>('ready');

  useEffect(() => {
    if (phase !== 'scanning') return;
    const id = window.setTimeout(() => setPhase('found'), reduced ? 350 : 2400);
    return () => window.clearTimeout(id);
  }, [phase, reduced]);

  const start = () => {
    if (phase === 'scanning') return;
    setPhase('scanning');
  };

  return (
    <div className="ai-screen-in" data-testid="screen-snap">
      <p className="text-sm font-semibold leading-relaxed text-muted-foreground">
        Point {AI_NAME} at a question. This preview scans a sample photo on your phone. Nothing is uploaded.
      </p>
      {phase !== 'found' && (
        <div className="relative mt-4 h-[280px] overflow-hidden rounded-[28px] bg-[#1A140C] shadow-xl" data-testid={phase === 'scanning' ? 'snap-scan' : 'snap-ready'}>
          <div className="absolute inset-3 overflow-hidden rounded-[22px] bg-[#F4E7D0]">
            <div className={`h-full px-4 py-5 text-[#0A2540] ${phase === 'scanning' ? '' : '-rotate-1'}`}>
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#0A2540]/50">GSP 101 · sample photo</p>
              <p className="mt-3 font-[Merriweather,Georgia,serif] text-[15px] leading-relaxed">
                With one example each, distinguish between denotation and connotation.
              </p>
              <p className="mt-4 text-xs font-semibold text-[#0A2540]/60">(10 marks)</p>
            </div>
            {phase === 'scanning' && <div className="ai-scan-line" data-testid="scan-line" />}
          </div>
          <span className="pointer-events-none absolute left-5 top-5 size-6 border-l-2 border-t-2 border-amber-300" />
          <span className="pointer-events-none absolute right-5 top-5 size-6 border-r-2 border-t-2 border-amber-300" />
          <span className="pointer-events-none absolute bottom-5 left-5 size-6 border-b-2 border-l-2 border-amber-300" />
          <span className="pointer-events-none absolute bottom-5 right-5 size-6 border-b-2 border-r-2 border-amber-300" />
        </div>
      )}
      {phase === 'scanning' && (
        <div className="mt-4 flex items-center gap-3" aria-live="polite">
          <StackyBlob mood="thinking" size={56} />
          <p className="text-sm font-black text-foreground">Reading the margins…</p>
        </div>
      )}
      {phase === 'ready' && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="ai-btn w-full bg-[#0A2540] text-white dark:bg-[#4F46E5]" onClick={start} data-testid="snap-camera">
            <IconCamera className="size-5" />
            Camera
          </button>
          <button type="button" className="ai-btn w-full border border-border bg-card text-foreground" onClick={start} data-testid="snap-upload">
            <IconImage className="size-5" />
            Upload
          </button>
        </div>
      )}
      {phase === 'found' && (
        <div className="mt-4 space-y-3" data-testid="snap-found" aria-live="polite">
          <div className="flex items-start gap-3">
            <StackyBlob mood="happy" size={56} />
            <h2 className="min-w-0 text-lg font-black leading-snug text-foreground">{SNAP_FOUND_HEADLINE}</h2>
          </div>
          <ul className="space-y-2">
            {SIMILAR_HITS.map((hit) => (
              <li key={hit.year} className="rounded-2xl border border-border bg-card p-3">
                <p className="text-[11px] font-black uppercase tracking-[0.14em] text-[#F59E0B]">{hit.year}</p>
                <p className="mt-1 text-sm font-semibold leading-snug text-foreground">{hit.prompt}</p>
              </li>
            ))}
          </ul>
          <button type="button" className="ai-btn w-full bg-[#F59E0B] text-[#0A2540]" onClick={onExplain} data-testid="snap-explain">
            Explain the one they keep asking
          </button>
          <button type="button" className="h-11 w-full text-sm font-bold text-muted-foreground" onClick={() => setPhase('ready')}>
            Scan another
          </button>
        </div>
      )}
    </div>
  );
}
