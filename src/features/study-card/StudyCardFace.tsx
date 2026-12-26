import { useEffect, useRef } from 'react';
import type { StudyCardModel } from '@/lib/studyCard';
import { cardAccessibleText, drawFold, FOLD } from './fold';
import type { CardTheme } from './themes';
import './cardFonts';

export function CardAtmosphere(_props: { theme: CardTheme; tilt: { x: number; y: number } }) {
  return <div aria-hidden style={{ position: 'absolute', inset: 0, background: FOLD.base }} />;
}

export function StudyCardFace({ model, width, heroDisplay }: {
  model: StudyCardModel;
  theme: CardTheme;
  width: number;
  tilt: { x: number; y: number };
  heroDisplay?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    const render = () => {
      if (!cancelled && ref.current) drawFold(ref.current, model, heroDisplay);
    };
    render();
    void Promise.all([
      document.fonts.load('900 100px Inter'),
      document.fonts.load('800 100px Inter'),
      document.fonts.load('700 100px Inter'),
      document.fonts.load('500 100px Inter'),
      document.fonts.load('600 100px Inter'),
      document.fonts.load('500 32px "DM Mono"'),
    ]).then(render).catch(render);
    return () => { cancelled = true; };
  }, [model, heroDisplay]);
  const label = cardAccessibleText(model);
  return <canvas ref={ref} role="img" aria-label={label} style={{ display: 'block', width, height: width * 1920 / 1080, background: FOLD.base }} width={1080} height={1920}>{label}</canvas>;
}
