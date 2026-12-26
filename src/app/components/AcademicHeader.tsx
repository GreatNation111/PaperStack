import { Crown, FolderOpen } from 'lucide-react';
import { usesAndroidNavigation } from '@/native/platform';
import { StudentBack } from './StudentHeader';

type Tab = 'overview' | 'planner';
interface Props {
  view: Tab | 'semester';
  isPremium: boolean;
  onBack: () => void;
  onResults: () => void;
  onPremium: () => void;
  onTab: (tab: Tab) => void;
}

export function AcademicHeader({ view, isPremium, onBack, onResults, onPremium, onTab }: Props) {
  const android = usesAndroidNavigation();
  const calculator = view === 'semester';
  const action = calculator ? 'View saved results' : isPremium ? 'PaperStack Pro' : 'Get Pro';
  const buttonStyle = 'grid size-11 place-items-center rounded-full bg-foreground/5 text-foreground active:scale-95';
  return (
    <header className="ps-detail-header sticky top-0 z-30 border-b border-border bg-background/95 text-foreground backdrop-blur-xl">
      <div className="mx-auto flex max-w-3xl items-center gap-2 py-2">
        <StudentBack onClick={onBack} />
        <h1 className={android
          ? 'min-w-0 flex-1 text-xl font-medium leading-tight'
          : 'min-w-0 flex-1 text-center text-[17px] font-semibold leading-6 tracking-tight'}>
          {calculator ? 'CGPA Calculator' : 'Academic Space'}
        </h1>
        {!calculator && isPremium ? (
          <span className="grid size-11 place-items-center" role="img" aria-label={action}>
            <Crown size={20} className="text-amber-500" />
          </span>
        ) : (
          <button type="button" className={buttonStyle} aria-label={action} title={action}
            onClick={calculator ? onResults : onPremium}>
            {calculator ? <FolderOpen size={20} /> : <Crown size={20} />}
          </button>
        )}
      </div>
      {!calculator && (
        <nav aria-label="Academic Space" className="mx-auto max-w-3xl pb-3">
          <div className={android ? 'flex border-b border-border' : 'flex rounded-xl bg-foreground/10 p-1'}>
            {(['overview', 'planner'] as const).map(id => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => onTab(id)}
                className={`min-h-11 flex-1 px-1 text-sm font-semibold transition-colors ${android
                  ? 'border-b-2 border-transparent aria-pressed:border-current'
                  : 'rounded-[9px] aria-pressed:bg-card aria-pressed:shadow-sm'}`}>
                {id === 'overview' ? 'Overview' : 'Target Planner'}
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
