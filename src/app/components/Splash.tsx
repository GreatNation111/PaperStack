import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/features/ai/usePrefersReducedMotion';
import './paperStackMark.css';

interface SplashProps {
  onComplete: () => void;
}

const STACK_MS = 1100;
const SAFETY_MS = 1600;

export function Splash({ onComplete }: SplashProps) {
  const reduced = usePrefersReducedMotion();
  const [logoReady, setLogoReady] = useState(false);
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
    if ((reduced || stacked) && logoReady) finish();
  }, [logoReady, reduced, stacked]);

  useEffect(() => {
    const id = window.setTimeout(finish, SAFETY_MS);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-background px-8 text-foreground">
      <div className="ps-lockup" aria-hidden="true">
        <span className="ps-sheet ps-sheet-a" />
        <span className="ps-sheet ps-sheet-b" />
        <span className="ps-sheet ps-sheet-c" />
        <img
          src="/pwa-192x192.png"
          alt=""
          width={96}
          height={96}
          className="ps-logo"
          onLoad={() => setLogoReady(true)}
          onError={() => setLogoReady(true)}
        />
      </div>
      <h1 className="ps-word mt-2 text-4xl font-bold tracking-tight">PaperStack</h1>
      <p className="sr-only">PaperStack is opening.</p>
    </div>
  );
}
