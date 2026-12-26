import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, assertAdminRequest } from './firebaseAdmin.js';
import { studentSchool } from './schoolDb.js';
import { writeAdminAudit } from './adminAudit.js';
import { currentSemester, lagosDayKey, shiftDayKey } from '../src/lib/studyCard.js';
import { WRAPPED_DEFAULTS, parseWrappedConfig, parseWrappedTelemetry, wrappedAvailable, applyWrappedEvent, UNIQUE_KEYS, addWrappedCounts, emptyWrappedCounts, readWrappedCounts, type WrappedConfig, type WrappedCounts, type WrappedSession } from '../src/lib/wrappedAnalytics.js';

const SHARDS = 8;
const CONFIG_PATH = 'wrapped_admin/config';
const METRICS = 'wrapped_metrics';
const hash = (input: string) => createHash('sha256').update(input).digest('hex');

export async function getWrappedConfig(): Promise<WrappedConfig> {
  const snap = await adminDb().doc(CONFIG_PATH).get();
  return snap.exists ? parseWrappedConfig(snap.data()) ?? { ...WRAPPED_DEFAULTS, enabled: false } : WRAPPED_DEFAULTS;
}

/** Authenticated, idempotent telemetry. Sessions and unique-account markers are
 * server-only, activity categories are bounded, and all counters are transactional. */
export async function recordWrappedTelemetry(uid: string, raw: unknown, now = new Date()) {
  const event = parseWrappedTelemetry(raw);
  if (!event) return { invalid: true };
  const semester = currentSemester(now).key;
  const day = lagosDayKey(now);
  const school = await studentSchool(uid);
  const db = adminDb();
  const root = db.collection(METRICS).doc(semester);
  const actor = hash(semester + ':' + uid);
  const shard = parseInt(actor.slice(0, 2), 16) % SHARDS;
  const personRef = root.collection('participants').doc(actor);
  const dailyPersonRef = root.collection('daily_participants').doc(day + '_' + actor);
  const sessionRef = root.collection('sessions').doc(hash(actor + ':' + event.session));
  const configRef = db.doc(CONFIG_PATH);
  return db.runTransaction(async tx => {
    const [configSnap, person, daily, sessionSnap, deleted] = await Promise.all([
      tx.get(configRef), tx.get(personRef), tx.get(dailyPersonRef), tx.get(sessionRef), tx.get(db.doc(`deleted_accounts/${uid}`)),
    ]);
    if (deleted.exists) return { recorded: false };
    const config = configSnap.exists ? parseWrappedConfig(configSnap.data()) : WRAPPED_DEFAULTS;
    if (!config || !config.analytics || !wrappedAvailable(config, day) || (!config.sharing && event.event !== 'view' && event.event !== 'finish')) return { recorded: false };
    const count = Number(daily.data()?.events) || 0;
    if (count >= 100 || (event.event === 'view' && (Number(daily.data()?.view) || 0) >= 15)) return { recorded: false };
    const next = applyWrappedEvent(sessionSnap.exists ? sessionSnap.data() as WrappedSession : undefined, event);
    if (!next) return { recorded: false };
    const key = UNIQUE_KEYS[event.event as keyof typeof UNIQUE_KEYS];
    const seasonDelta: Record<string, unknown> = { [event.event]: FieldValue.increment(1) };
    const dailyDelta: Record<string, unknown> = { [event.event]: FieldValue.increment(1), day };
    if (key && person.data()?.[key] !== true) seasonDelta[key] = FieldValue.increment(1);
    if (key && daily.data()?.[key] !== true) dailyDelta[key] = FieldValue.increment(1);
    // The first observed campus is fixed for the semester so global campus uniques
    // cannot double-count a person after an enrollment change.
    const campus = String(person.data()?.campus || school);
    tx.set(personRef, { campus, ...(key ? { [key]: true } : {}) }, { merge: true });
    tx.set(dailyPersonRef, { events: FieldValue.increment(1), [event.event]: FieldValue.increment(1), ...(key ? { [key]: true } : {}) }, { merge: true });
    tx.set(sessionRef, { ...next, actor });
    tx.set(root.collection('totals').doc(String(shard)), seasonDelta, { merge: true });
    tx.set(root.collection('days').doc(day + '_' + shard), dailyDelta, { merge: true });
    tx.set(root.collection('campuses').doc(campus + '_' + shard), { ...seasonDelta, campus }, { merge: true });
    return { recorded: true };
  });
}

function sum(rows: Array<Record<string, unknown>>): WrappedCounts {
  return rows.reduce((total, row) => addWrappedCounts(total, readWrappedCounts(row)), emptyWrappedCounts());
}

export async function handleWrappedAdmin(req: any, res: any) {
  const actor = await assertAdminRequest(req);
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'POST') {
    const next = parseWrappedConfig(req.body?.config);
    if (!next) return res.status(400).json({ error: 'Invalid settings or dates.' });
    const ref = adminDb().doc(CONFIG_PATH);
    const result = await adminDb().runTransaction(async tx => {
      const snap = await tx.get(ref);
      const before = parseWrappedConfig(snap.data()) || WRAPPED_DEFAULTS;
      if (before.revision !== next.revision) return null;
      const after = { ...next, revision: next.revision + 1 };
      tx.set(ref, { ...after, updatedAt: FieldValue.serverTimestamp() });
      return { before, after };
    });
    if (!result) return res.status(409).json({ error: 'Settings changed elsewhere. Refresh before saving.' });
    await writeAdminAudit({ uid: actor.uid, email: actor.email, actorName: actor.name, action: 'settings', target: 'wrapped', summary: 'Updated Wrapped controls', before: result.before, after: result.after, req });
    return res.status(200).json({ config: result.after });
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const now = new Date();
  const semester = currentSemester(now);
  const selected = typeof req.query?.semester === 'string' && /^20\d{2}-20\d{2}-[12]$/.test(req.query.semester) ? req.query.semester : semester.key;
  const db = adminDb();
  const root = db.collection(METRICS).doc(selected);
  const [config, totalSnap, daySnap, campusSnap] = await Promise.all([
    getWrappedConfig(), root.collection('totals').get(), root.collection('days').get(), root.collection('campuses').get(),
  ]);
  const totals = sum(totalSnap.docs.map(d => d.data()));
  const dayMap = new Map<string, WrappedCounts>();
  const campusMap = new Map<string, WrappedCounts>();
  for (const doc of daySnap.docs) {
    const row = doc.data();
    if (typeof row.day !== 'string') continue;
    dayMap.set(row.day, addWrappedCounts(dayMap.get(row.day) || emptyWrappedCounts(), readWrappedCounts(row)));
  }
  for (const doc of campusSnap.docs) {
    const row = doc.data();
    if (typeof row.campus !== 'string') continue;
    campusMap.set(row.campus, addWrappedCounts(campusMap.get(row.campus) || emptyWrappedCounts(), readWrappedCounts(row)));
  }
  // Suppress small campus cohorts rather than exposing individual activity.
  const campuses = [...campusMap].filter(([, counts]) => counts.uniqueView >= 5).map(([campus, counts]) => ({ campus, counts }));
  const days = [...dayMap].sort(([a], [b]) => a.localeCompare(b)).map(([day, counts]) => ({ day, counts }));
  // Only current/previous semester options; historical collection listing is
  // unnecessary because each season uses a deterministic key.
  const previous = currentSemester(new Date(shiftDayKey(semester.startKey, -1) + 'T12:00:00Z'));
  return res.status(200).json({ config, semester: selected, currentSemester: semester, availableSemesters: [semester.key, previous.key], totals, days, campuses, suppressedCampuses: campusMap.size - campuses.length, asOf: now.toISOString(), hasData: totalSnap.size > 0 });
}
