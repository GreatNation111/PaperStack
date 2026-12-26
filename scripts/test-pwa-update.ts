import assert from 'node:assert/strict';
import { AppUpdateFailure, prepareAppUpdate, type UpdateStage } from '../src/utils/pwaUpdateLifecycle';

type Worker = { state: ServiceWorkerState; postMessage: (message: unknown) => void };
const oldWorker: Worker = { state: 'activated', postMessage() {} };
function fixture() {
  let controller: Worker | null = oldWorker;
  let online = true;
  const registration: { installing: Worker | null; waiting: Worker | null; active: Worker | null } =
    { installing: null, waiting: null, active: oldWorker };
  const stages: UpdateStage[] = [];
  let posts = 0;
  let checks = 0;
  const worker: Worker = {
    state: 'installing', postMessage(message) {
      assert.deepEqual(message, { type: 'SKIP_WAITING' });
      posts++;
      worker.state = 'activating';
      registration.waiting = null;
      registration.active = worker;
      setTimeout(() => { worker.state = 'activated'; }, 15);
      setTimeout(() => { controller = worker; }, 30);
    },
  };
  const run = (updateRegistration = async () => { checks++; }) => prepareAppUpdate({
    registration: registration as unknown as ServiceWorkerRegistration,
    getController: () => controller as unknown as ServiceWorker | null,
    initialController: oldWorker as unknown as ServiceWorker,
    isOnline: () => online,
    onStage: stage => stages.push(stage),
    updateRegistration,
    timeoutMs: 300,
    pollMs: 2,
    retryMs: 8,
  });
  function ready() {
    worker.state = 'installed';
    registration.installing = null;
    registration.waiting = worker;
  }
  return { registration, worker, run, ready, stages,
    setController(value: Worker | null) { controller = value; },
    setOnline(value: boolean) { online = value; },
    get posts() { return posts; },
    get checks() { return checks; },
    get controller() { return controller; },
  };
}
const fails = (reason: string) => (err: unknown) => err instanceof AppUpdateFailure && err.reason === reason;

// An install outlasts a conventional short timeout, then activates; no second tap.
// The worker can report activated before controllerchange; reload must wait for control.
{
  const f = fixture();
  f.registration.installing = f.worker;
  setTimeout(f.ready, 60);
  await f.run();
  assert.equal(f.posts, 1);
  assert.equal(f.checks, 0);
  assert.equal(f.controller, f.worker);
  assert(f.stages.includes('preparing') && f.stages.includes('activating'));
}
// Registration update resolves before a worker finishes precaching.
{
  const f = fixture();
  await f.run(async () => {
    f.registration.installing = f.worker;
    setTimeout(f.ready, 25);
  });
  assert.equal(f.posts, 1);
}
// A transient registration/update failure gets another attempt without user input.
{
  const f = fixture(); let calls = 0;
  await f.run(async () => {
    if (++calls === 1) throw new Error('transient');
    f.ready();
  });
  assert.equal(calls, 2);
}
// Another tab already activated the intended release; do not issue SKIP_WAITING.
{
  const f = fixture();
  f.worker.state = 'activated';
  f.registration.active = f.worker;
  f.setController(f.worker);
  await f.run();
  assert.equal(f.checks, 0);
  assert.equal(f.posts, 0);
}
// Deployment manifest leads its SW rollout: never reload stale old controller.
{
  const f = fixture();
  await assert.rejects(f.run(), fails('preparing'));
  assert.equal(f.checks, 3);
}
// Online update failures must not report a connection problem.
{
  const f = fixture();
  await assert.rejects(f.run(async () => { throw new Error('install'); }), fails('failed'));
}
// Real offline before or during install blocks reload. Later manual retry succeeds.
{
  const f = fixture();
  f.setOnline(false);
  await assert.rejects(f.run(), fails('offline'));
  f.setOnline(true);
  f.registration.installing = f.worker;
  setTimeout(() => f.setOnline(false), 10);
  await assert.rejects(f.run(), fails('offline'));
  f.setOnline(true);
  f.ready();
  await f.run();
  assert.equal(f.posts, 1);
}
// Stalled installation or registration eventually exits without destructive cache actions.
{
  const f = fixture();
  f.registration.installing = f.worker;
  await assert.rejects(f.run(), fails('preparing'));
  assert.equal(f.posts, 0);
}
// No registration / private browser retains normal reload fallback only online.
{
  await prepareAppUpdate({ getController: () => null, initialController: null,
    isOnline: () => true, onStage() {}, updateRegistration: async () => {} });
}
console.log('PWA update lifecycle tests passed');
