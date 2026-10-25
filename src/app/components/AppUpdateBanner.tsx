import { useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useAppUpdater } from '@/utils/pwaUpdater';

export function AppUpdateBanner() {
  const { updateAvailable, isUpdating, applyAppUpdate } = useAppUpdater();
  const [dismissed, setDismissed] = useState(false);

  if (!updateAvailable || dismissed) return null;

  return (
    <div className="fixed top-3 left-0 right-0 z-[80] px-4 pointer-events-none">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-[#071E1B] px-4 py-3 text-white shadow-xl pointer-events-auto">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-400/20 text-teal-300">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-black uppercase tracking-wider text-teal-300">
              New Update Available
            </p>
            <p className="truncate text-xs text-white/85">
              Tap to refresh and load the latest PaperStack features.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void applyAppUpdate()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-black text-[#071E1B] shadow-xs transition hover:bg-white/90 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
            <span>{isUpdating ? 'Updating…' : 'Update Now'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Dismiss update banner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
