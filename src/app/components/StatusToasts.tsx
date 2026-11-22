import { useEffect } from 'react';
import { stickyToastOptions, toast } from '@/lib/toast';
import { applyAppUpdate, useAppUpdater } from '@/utils/pwaUpdater';

const OFFLINE_TOAST_ID = 'paperstack-offline';
const UPDATE_TOAST_ID = 'paperstack-update';

let offlineToastId: string | null = null;
let updateToastId: string | null = null;
let lastBackOnlineAt = 0;

export function showAppUpdateToast() {
  if (updateToastId) return updateToastId;
  updateToastId = toast.action({
    id: UPDATE_TOAST_ID,
    title: 'New version available',
    description: 'Refresh to get the latest.',
    ...stickyToastOptions(),
    button: {
      title: 'Refresh',
      onClick: () => {
        void applyAppUpdate();
      },
    },
  });
  return updateToastId;
}

export function AppUpdateToast() {
  const { updateAvailable } = useAppUpdater();

  useEffect(() => {
    if (!updateAvailable) {
      if (updateToastId) {
        toast.dismiss(updateToastId);
        updateToastId = null;
      }
      return;
    }
    showAppUpdateToast();
  }, [updateAvailable]);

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
