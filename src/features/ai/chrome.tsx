import type { ReactNode } from 'react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { AI_NAME } from './constants';
import { IconBack, IconCheck, IconFlame, IconMoon, IconSun } from './icons';
import { freeLimitLabel, freeLimitQuip } from './sampleData';

export function OfflineBadge() {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:border-emerald-300/25 dark:bg-emerald-400/10 dark:text-emerald-200">
      <IconCheck className="size-3.5 shrink-0" />
      Saved · available offline
    </span>
  );
}

interface ScreenHeaderProps {
  title: string;
  eyebrow?: string;
  onBack?: () => void;
  trailing?: ReactNode;
}

export function ScreenHeader({ title, eyebrow, onBack, trailing }: ScreenHeaderProps) {
  return (
    <header
      className="ai-gutter sticky top-0 z-20 flex shrink-0 items-center gap-2 bg-background/85 py-2 backdrop-blur-md"
      style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
    >
      {onBack ? (
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-foreground shadow-sm"
          onClick={onBack}
          aria-label="Back"
        >
          <IconBack className="size-5" />
        </button>
      ) : (
        <PaperStackLogo className="size-8 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="truncate text-[10px] font-black uppercase tracking-[0.16em] text-[#4F46E5]">{eyebrow}</p>
        )}
        <p className="truncate text-base font-black text-foreground">{title}</p>
      </div>
      {trailing}
    </header>
  );
}

export function ThemeToggle({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="grid size-11 place-items-center rounded-full bg-card text-foreground shadow-sm"
      onClick={onToggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
    >
      {dark ? <IconSun className="size-5" /> : <IconMoon className="size-5" />}
    </button>
  );
}

export function FreeLimitBar({
  remaining,
  limit,
  onSeePro,
}: {
  remaining: number;
  limit: number;
  onSeePro: () => void;
}) {
  const width = Math.max(0, Math.min(1, remaining / limit));
  const tone = remaining <= 0 ? 'bg-rose-500' : remaining === 1 ? 'bg-[#F59E0B]' : 'bg-[#4F46E5]';
  return (
    <section className="rounded-3xl border border-border bg-card p-4" data-testid="free-limit">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black leading-snug text-foreground">{freeLimitLabel(remaining, limit)}</p>
          <p className="mt-1 text-xs font-medium text-muted-foreground">{freeLimitQuip(remaining)}</p>
        </div>
        <button
          type="button"
          className="shrink-0 rounded-full bg-[#0A2540] px-3 py-2 text-xs font-black text-white dark:bg-[#4F46E5]"
          onClick={onSeePro}
          data-testid="see-pro"
        >
          See Pro
        </button>
      </div>
        <div className={`mt-3 h-1.5 w-full origin-left overflow-hidden rounded-full bg-muted`} aria-hidden="true">
          <div className={`h-full w-full origin-left ${tone}`} style={{ transform: `scaleX(${width})` }} />
        </div>
      <p className="sr-only">{AI_NAME} can still explain questions until the daily free marks run out.</p>
    </section>
  );
}

export function ReadinessMeter({ value, size = 72 }: { value: number; size?: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - clamped / 100);
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" role="img" aria-label={`Readiness ${clamped}%`}>
      <circle cx="36" cy="36" r={radius} fill="none" stroke="currentColor" strokeWidth="7" className="text-[#4F46E5]/20" />
      <circle
        cx="36"
        cy="36"
        r={radius}
        fill="none"
        stroke="#4F46E5"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 36 36)"
        className="motion-reduce:transition-none transition-[stroke-dashoffset] duration-700"
      />
      <text x="36" y="40" textAnchor="middle" fontSize="14" fontWeight="800" fill="currentColor">
        {clamped}%
      </text>
    </svg>
  );
}

export function StreakBadge({ days }: { days: number }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="ai-flame grid size-9 place-items-center rounded-full bg-[#F59E0B] text-[#0A2540]">
        <IconFlame className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-black leading-none text-foreground">{days}</span>
        <span className="block text-[11px] font-bold text-muted-foreground">day streak</span>
      </span>
    </div>
  );
}
