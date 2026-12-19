import { useEffect } from 'react';
import { stickyToastOptions, toast } from '@/lib/toast';
import { applyAppUpdate, useAppUpdater } from '@/utils/pwaUpdater';

const OFFLINE_TOAST_ID = 'paperstack-offline';

let offlineToastId: string | null = null;

let lastBackOnlineAt = 0;

const UPDATE_TOAST_ID = 'paperstack-update';

export function AppUpdateToast() {
  const { updateAvailable, isUpdating, updateError } = useAppUpdater();

  useEffect(() => {
    if (!updateAvailable) return;
    // Replace the same Sileo popup in place so Retry never races an exit animation.
    if (isUpdating) {
      toast.info({ id: UPDATE_TOAST_ID, title: 'Updating PaperStack…', duration: 11000 });
      return;
    }
    toast.action({
      id: UPDATE_TOAST_ID,
      title: updateError ? 'Couldn’t refresh' : 'New version available',
      description: updateError ? 'Check your connection and try again.' : 'Refresh to get the latest.',
      ...stickyToastOptions(),
      button: {
        title: updateError ? 'Retry' : 'Refresh',
        onClick: () => void applyAppUpdate(),
      },
    });
  }, [updateAvailable, isUpdating, updateError]);

  useEffect(() => () => { toast.dismiss(UPDATE_TOAST_ID); }, []);
  return null;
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
