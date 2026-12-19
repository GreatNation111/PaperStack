import { useEffect, useState } from 'react';
import { stickyToastOptions, toast } from '@/lib/toast';
import { applyAppUpdate, useAppUpdater } from '@/utils/pwaUpdater';

const OFFLINE_TOAST_ID = 'paperstack-offline';

let offlineToastId: string | null = null;

let lastBackOnlineAt = 0;

export function AppUpdateToast() {
  const { updateAvailable, isUpdating, updateError } = useAppUpdater();
  const [dismissed, setDismissed] = useState(false);
  if (!updateAvailable || dismissed) return null;

  return (
    <div className="fixed inset-x-3 z-[90] mx-auto flex max-w-sm items-center gap-2 rounded-2xl bg-foreground pl-4 pr-1 py-1 text-sm font-semibold text-background shadow-lg"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}>
      <span className="flex-1" role="status">
        {isUpdating ? 'Updating PaperStack…' : updateError ? 'Couldn’t refresh. Check your connection.' : 'New version available'}
      </span>
      {isUpdating ? <span className="grid size-11 place-items-center" aria-hidden><span className="size-5 rounded-full border-2 border-t-transparent animate-spin" /></span> : (
        <>
          <button className="min-h-11 rounded-xl bg-background px-3 text-foreground active:scale-95" onClick={() => void applyAppUpdate()}>
            {updateError ? 'Retry' : 'Refresh'}
          </button>
          <button className="size-11 text-xl" aria-label="Dismiss update" onClick={() => setDismissed(true)}>×</button>
        </>
      )}
    </div>
  );
}

export function ConnectivityToasts({
  isOffline,
  showBackOnline,
  enabled,
}: {
  isOffline: boolean;
  showBackOnline: boolean;
  enabled: boolean;
}) {
  useEffect(() => {
    if (!enabled || !isOffline) {
      if (offlineToastId) {
        toast.dismiss(offlineToastId);
        offlineToastId = null;
      }
      return;
    }
    if (offlineToastId) return;
    offlineToastId = toast.warning({
      id: OFFLINE_TOAST_ID,
      title: "You're offline",
      description: 'Saved papers still open.',
      ...stickyToastOptions(),
    });
  }, [enabled, isOffline]);

  useEffect(() => {
    if (!enabled || !showBackOnline) return;
    const now = Date.now();
    if (now - lastBackOnlineAt < 1000) return;
    lastBackOnlineAt = now;
    toast.success('Back online');
  }, [enabled, showBackOnline]);

  return null;
}
