// Workbox installs and precaches asynchronously. update() only starts the
// registration update; it does not mean that the new worker is ready to reload.
export type UpdateStage = 'preparing' | 'activating';
export type UpdateFailure = 'offline' | 'preparing' | 'failed';

type Options = {
  registration?: ServiceWorkerRegistration;
  getController: () => ServiceWorker | null;
  initialController: ServiceWorker | null;
  isOnline: () => boolean;
  onStage: (stage: UpdateStage) => void;
  updateRegistration: () => Promise<unknown>;
  timeoutMs?: number;
  pollMs?: number;
  retryMs?: number;
};

export class AppUpdateFailure extends Error {
  constructor(readonly reason: UpdateFailure) {
    super(reason);
  }
}

export async function prepareAppUpdate({
  registration, getController, initialController, isOnline, onStage,
  updateRegistration, timeoutMs = 60_000, pollMs = 200, retryMs = 5000,
}: Options): Promise<void> {
  if (!isOnline()) throw new AppUpdateFailure('offline');
  if (!registration) return; // Private browsing / no service-worker support.

  const deadline = Date.now() + timeoutMs;
  let candidate: ServiceWorker | null = null;
  let requestedActivation: ServiceWorker | null = null;
  let updateInFlight = false;
  let attempts = 0;
  let lastAttemptFailed = false;
  let nextAttempt = 0;

  // Do not race uncancelled worker listeners against a short UI timeout.
  // Looking at live registration/controller snapshots also handles events that
  // occurred before the user tapped Refresh or between registration.update calls.
  while (Date.now() < deadline) {
    if (!isOnline()) throw new AppUpdateFailure('offline');
    const controller = getController();
    const nextWorker = registration.waiting || registration.installing ||
      (registration.active?.state === 'activating' ? registration.active : null);
    if (nextWorker) candidate = nextWorker;
    if (!candidate && controller && controller !== initialController && controller.state === 'activated') {
      // Another tab may already have activated the update. Never prefer an
      // intermediate activated worker over a newer installing/waiting worker.
      return;
    }

    if (candidate?.state === 'activated' &&
      (!controller || controller === candidate)) return;

    if (candidate?.state === 'redundant') {
      candidate = null;
      requestedActivation = null;
      lastAttemptFailed = true;
    }

    if (candidate?.state === 'installed' || candidate?.state === 'activating' ||
      candidate?.state === 'activated') {
      onStage('activating');
      if (candidate.state === 'installed' && requestedActivation !== candidate) {
        try {
          candidate.postMessage({ type: 'SKIP_WAITING' });
          requestedActivation = candidate;
        } catch {
          // Worker may have transitioned while sending the message. Reinspect
          // its state before retrying; never delete caches to force activation.
        }
      }
    } else {
      onStage('preparing');
      if (!candidate && !updateInFlight && attempts < 3 && Date.now() >= nextAttempt) {
        attempts++;
        updateInFlight = true;
        void Promise.resolve().then(updateRegistration).then(() => {
          lastAttemptFailed = false;
        }, () => {
          lastAttemptFailed = true;
        }).finally(() => {
          updateInFlight = false;
          nextAttempt = Date.now() + retryMs;
        });
      }
      if (!candidate && !updateInFlight && attempts >= 3 && Date.now() >= nextAttempt) {
        // The live version manifest can arrive before the matching SW script
        // reaches this client. Keep its working old shell rather than reload it.
        // An uncontrolled tab, however, can safely use a regular refresh.
        if (!controller && !lastAttemptFailed) return;
        throw new AppUpdateFailure(lastAttemptFailed ? 'failed' : 'preparing');
      }
    }

    await new Promise<void>(resolve => setTimeout(resolve, pollMs));
  }

  if (!isOnline()) throw new AppUpdateFailure('offline');
  throw new AppUpdateFailure(lastAttemptFailed && !candidate ? 'failed' : 'preparing');
}
