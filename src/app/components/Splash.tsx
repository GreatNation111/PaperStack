import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/features/ai/usePrefersReducedMotion';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import './paperStackMark.css';

interface SplashProps {
  onComplete: () => void;
  ready?: boolean;
}

const STACK_MS = 2200;
const SAFETY_MS = 2700;

export function Splash({ onComplete, ready = true }: SplashProps) {
  const reduced = usePrefersReducedMotion();
  const [stacked, setStacked] = useState(reduced);
  const finished = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    if (reduced) return;
    const id = window.setTimeout(() => setStacked(true), STACK_MS);
    return () => window.clearTimeout(id);
  }, [reduced]);

  useEffect(() => {
    if ((reduced || stacked) && ready) finish();
  }, [ready, reduced, stacked]);

  useEffect(() => {
    const id = window.setTimeout(finish, SAFETY_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      onClick={finish}
      role="status"
      aria-label="PaperStack is opening. Tap to skip."
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center bg-background px-8 text-foreground"
    >
      <div className="ps-lockup" aria-hidden="true">
        <span className="ps-sheet ps-sheet-a" />
        <span className="ps-sheet ps-sheet-b" />
        <span className="ps-sheet ps-sheet-c" />
        <PaperStackLogo className="ps-logo drop-shadow-[0_10px_22px_rgba(10,22,40,0.45)]" />
      </div>
      <h1 className="ps-word mt-2 text-4xl font-bold tracking-tight">PaperStack</h1>
      <p className="sr-only">PaperStack is opening.</p>
    </div>
  );
}
