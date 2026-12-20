import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/features/ai/usePrefersReducedMotion';
import { AuthFrame } from './AuthFrame';

interface SplashProps {
  onComplete: () => void;
  ready?: boolean;
}

const STACK_MS = 2460;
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
      className="fixed inset-0 z-[100] cursor-pointer select-none"
    >
      <AuthFrame launch mode="login" title={null}>
        {null}
      </AuthFrame>
    </div>
  );
}
