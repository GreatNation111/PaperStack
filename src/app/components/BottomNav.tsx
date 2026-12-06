import { Compass, Home, BookMarked, User, type LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { StackyBlob } from '@/features/ai/StackyBlob';

export type AppTab = 'home' | 'explore' | 'stacky' | 'library' | 'profile';

interface BottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  isPro?: boolean;
}

const leftTabs = [
  { id: 'home' as const, icon: Home, label: 'Home' },
  { id: 'explore' as const, icon: Compass, label: 'Explore' },
];

const rightTabs = [
  { id: 'library' as const, icon: BookMarked, label: 'Library' },
  { id: 'profile' as const, icon: User, label: 'Profile' },
];

function SideTab({
  id,
  icon: Icon,
  label,
  active,
  onTabChange,
}: {
  id: AppTab;
  icon: LucideIcon;
  label: string;
  active: boolean;
  onTabChange: (tab: AppTab) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      onClick={() => onTabChange(id)}
      data-tour={`${id}-tab`}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 ${
        active ? 'text-primary-foreground' : 'text-muted-foreground'
      }`}
    >
      {active && (
        <motion.span
          layoutId="student-tab-pill"
          className="absolute inset-0 rounded-xl bg-primary"
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 36, mass: 0.7 }}
        />
      )}
      <span className="relative z-10 flex items-center gap-1.5">
        <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />
        {active && <span className="truncate text-sm font-medium">{label}</span>}
      </span>
    </button>
  );
}

export function BottomNav({ activeTab, onTabChange, isPro = false }: BottomNavProps) {
  const stackyActive = activeTab === 'stacky';

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="relative mx-auto flex h-[4.25rem] w-full max-w-xl items-center justify-between px-1.5">
        {leftTabs.map((tab) => (
          <SideTab key={tab.id} {...tab} active={activeTab === tab.id} onTabChange={onTabChange} />
        ))}
        <div className="w-16 shrink-0" aria-hidden="true" />
        {rightTabs.map((tab) => (
          <SideTab key={tab.id} {...tab} active={activeTab === tab.id} onTabChange={onTabChange} />
        ))}
        <button
          type="button"
          data-tour="stacky-tab"
          aria-label="Stacky"
          aria-current={stackyActive ? 'page' : undefined}
          onClick={() => onTabChange('stacky')}
          className="absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
        >
          <span className={`grid size-14 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 ${stackyActive ? (isPro ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-card' : 'ring-2 ring-primary ring-offset-2 ring-offset-card') : ''}`}>
            <StackyBlob mood={stackyActive ? 'happy' : 'idle'} size={36} pro={isPro} />
          </span>
          <span className={`mt-0.5 text-xs font-semibold leading-none ${stackyActive ? 'text-primary' : 'text-foreground'}`}>Stacky</span>
        </button>
      </div>
    </div>
  );
}
