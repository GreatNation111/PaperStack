import { StackyArt } from './StackyArt';
import { useEffect } from 'react';
import { stickyToastOptions, toast } from '@/lib/toast';
import { applyAppUpdate, useAppUpdater } from '@/utils/pwaUpdater';

const OFFLINE_TOAST_ID = 'paperstack-offline';

let offlineToastId: string | null = null;

let lastBackOnlineAt = 0;

const UPDATE_TOAST_ID = 'paperstack-update';

export function AppUpdateToast() {
  const { updateAvailable, isUpdating, updateError, updateStage } = useAppUpdater();

  useEffect(() => {
    if (!updateAvailable) return;
    // Replace the same Sileo popup in place so Retry never races an exit animation.
    if (isUpdating) {
      toast.info({ id: UPDATE_TOAST_ID,
        title: updateStage === 'activating' ? 'Finishing update…' : 'Preparing update…',
        description: 'Keep PaperStack open for a moment.',
        ...stickyToastOptions(),
      });
      return;
    }
    toast.action({
      id: UPDATE_TOAST_ID,
      title: updateError === 'offline' ? 'You’re offline' : updateError === 'preparing' ? 'Update still preparing' : updateError ? 'Couldn’t finish update' : 'New version available',
      description: updateError === 'offline' ? 'Reconnect to update PaperStack.' :
        updateError === 'preparing' ? 'Your current version is safe. Try again shortly.' :
        updateError ? 'Your current version is safe. Please retry.' : 'Refresh to get the latest.',
      ...stickyToastOptions(),
      button: {
        title: updateError ? 'Retry' : 'Refresh',
        onClick: () => void applyAppUpdate(),
      },
    });
  }, [updateAvailable, isUpdating, updateError, updateStage]);

  useEffect(() => () => { toast.dismiss(UPDATE_TOAST_ID); }, []);
  return null;
}

export function ConnectivityToasts({
  isOffline,
  showBackOnline,
  enabled,
  onOpenLibrary,
}: {
  isOffline: boolean;
  showBackOnline: boolean;
  enabled: boolean;
  onOpenLibrary?: () => void;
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
      description: <span className="flex items-center gap-3"><StackyArt scene="offline" size={56}/>Saved papers still open.</span>,
      ...stickyToastOptions(),
      ...(onOpenLibrary ? { button: { title: 'Library', onClick: onOpenLibrary } } : {}),
    });
  }, [enabled, isOffline, onOpenLibrary]);

  useEffect(() => {
    if (!enabled || !showBackOnline) return;
    const now = Date.now();
    if (now - lastBackOnlineAt < 1000) return;
    lastBackOnlineAt = now;
    toast.success('Back online');
  }, [enabled, showBackOnline]);

  return null;
}
