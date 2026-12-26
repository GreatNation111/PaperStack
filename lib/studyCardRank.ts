import { FieldPath, Timestamp, type Query, type DocumentReference } from 'firebase-admin/firestore';
import { LEGACY, schoolPath, validSchool } from '../src/lib/campus.js';
import { adminDb } from './firebaseAdmin.js';
import { ensureReferralCode } from './referralGrant.js';
import { getPublicAppUrl } from '../src/lib/siteConfig.js';
import { dayFromUsage, lagosDayKey, shiftDayKey } from '../src/lib/studyCard.js';
import { validDateKey, type WrappedConfig } from '../src/lib/wrappedAnalytics.js';
import { getWrappedConfig, isWrappedAvailableForUser } from './wrappedAnalytics.js';

type Range = Pick<WrappedConfig, 'studyStartsOn' | 'studyEndsOn'>;
type DatedPaper = { campus: string; paperId: string };
function timestampMatchesDay(at: unknown, day: string): boolean {
  return at instanceof Timestamp && lagosDayKey(at.toDate()) === day;
}
type CourseMetric = { label: string; papers: number };
function inWindow(key: unknown, range: Range): key is string {
  return validDateKey(key) && key >= range.studyStartsOn && key <= range.studyEndsOn;
}
export function longestStudyStreak(keys: readonly string[], range: Range): number {
  let longest = 0, run = 0, previous = '';
  for (const key of [...new Set(keys)].filter(k => inWindow(k, range)).sort()) {
    run = previous && shiftDayKey(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }
  return longest;
}
export function evidenceKey(campus: string, id: string): string {
  return campus + ':' + id;
}
export function mergePaperEvidence(rows: DatedPaper[]): DatedPaper[] {
  const unique = new Map<string, DatedPaper>();
  for (const row of rows) {
    if (validSchool(row.campus) && typeof row.paperId === 'string' && /^[^/]{1,200}$/.test(row.paperId)) {
      unique.set(evidenceKey(row.campus, row.paperId), row);
    }
  }
  return [...unique.values()];
}
function knownCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}
function asId(value: unknown): string {
  return typeof value === 'string' && /^[^/]{1,200}$/.test(value) ? value : '';
}
function cleanLabel(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120) : '';
}
async function countOf(query: Query): Promise<number> {
  return (await query.count().get()).data().count;
}
async function fetchDocs(refs: DocumentReference[]) {
  // Batched trusted catalogue lookups. No synthetic course names or client
  // supplied title can become a brag. Missing/deleted catalogue rows are skipped.
  const db = adminDb();
  const result = new Map<string, FirebaseFirestore.DocumentData>();
  for (let i = 0; i < refs.length; i += 150) {
    const snapshots = await db.getAll(...refs.slice(i, i + 150));
    for (const snap of snapshots) if (snap.exists) result.set(snap.ref.path, snap.data()!);
  }
  return result;
}
export function chooseTopCourse(entries: [string, CourseMetric][]): CourseMetric | null {
  const ranked = entries.filter(([, value]) => value.label && value.papers > 0)
    .sort((a,b) => b[1].papers - a[1].papers || a[0].localeCompare(b[0]));
  // Avoid announcing a unique favorite for ties; at least two distinct opened
  // papers have to evidence a meaningful course distinction.
  if (!ranked.length || ranked[0][1].papers < 2 || ranked[1]?.[1].papers === ranked[0][1].papers) return null;
  return ranked[0][1];
}
function unavailable(): never {
  throw Object.assign(new Error('Wrapped is not available for this account or session.'), { statusCode: 403 });
}

/** Admin campaign scope controls who sees the event. Stats are recorded account
 * activity during the configured Lagos dates, not grades or campus performance.
 * A query failure is an error, never a zero-valued fake recap.
 *
 * Legacy paper docs retained first/latest open timestamps only; they miss an
 * intermediate open overwritten by a later visit. Union both timestamps with
 * the immutable per-day evidence going forward. Distinct counts are conservative
 * observed records, not a claim every historic visit was instrumented.
 */
export async function buildStudyCardPayload(uid: string, campaignId: unknown, now?: Date) {
  const db = adminDb();
  const config = await getWrappedConfig();
  if (typeof campaignId !== 'string' || campaignId !== config.campaignId ||
      !await isWrappedAvailableForUser(uid, config, now || new Date())) unavailable();
  const userSnap = await db.doc(`users/${uid}`).get();
  if (!userSnap.exists) unavailable();
  const start = Timestamp.fromDate(new Date(config.studyStartsOn + 'T00:00:00+01:00'));
  // Exclusive next-day boundary includes every timestamp on the final day.
  const end = Timestamp.fromDate(new Date(shiftDayKey(config.studyEndsOn, 1) + 'T00:00:00+01:00'));
  const range = (query: Query, field: string) => query.where(field, '>=', start).where(field, '<', end);
  const schoolRefs = await db.collection('schools').listDocuments();
  const campuses = [...new Set([LEGACY, ...schoolRefs.map(ref => ref.id).filter(validSchool)])];
  const [campusActivity, evidence, studyDays, usage] = await Promise.all([
    Promise.all(campuses.map(async campus => {
      const personal = (kind: string) => db.collection(schoolPath(campus, `users/${uid}/${kind}`));
      const opens = personal('opened_papers');
      const [first, last, downloads, bookmarks, recent] = await Promise.all([
        range(opens, 'openedAt').select('paperId').get(),
        range(opens, 'lastOpenedAt').select('paperId').get(),
        countOf(range(personal('downloaded_papers'), 'downloadedAt')),
        countOf(range(personal('bookmarks'), 'savedAt')),
        range(personal('recent_courses'), 'viewedAt').select('courseId').get(),
      ]);
      return { campus, papers: [...first.docs, ...last.docs].map(d => ({ campus, paperId: d.id })),
        downloads, bookmarks, recent: recent.docs.map(d => ({ campus, courseId: d.id })) };
    })),
    db.collection(`users/${uid}/wrapped_paper_days`).where('day', '>=', config.studyStartsOn)
      .where('day', '<=', config.studyEndsOn).select('day','campus','paperId','at').get(),
    db.collection(`users/${uid}/study_days`).where(FieldPath.documentId(), '>=', config.studyStartsOn)
      .where(FieldPath.documentId(), '<=', config.studyEndsOn).select('day','at').get(),
    db.collection('ai_usage').where('uid', '==', uid).select('used','day').get(),
  ]);
  const newEvidence = evidence.docs.flatMap(doc => {
    const data = doc.data(), day = data.day, campus = data.campus, paperId = data.paperId;
    if (!inWindow(day, config) || !validSchool(campus) || !asId(paperId) ||
      doc.id !== day + '_' + campus + '_' + paperId || !timestampMatchesDay(data.at, day)) return [];
    return [{ campus, paperId, day }];
  });
  const papers = mergePaperEvidence([...campusActivity.flatMap(row => row.papers), ...newEvidence]);
  // Immutable paper evidence independently proves the student was active that
  // Lagos day (including sessions held open across midnight). Count each day
  // only once, no matter how many papers were opened or launch records exist.
  const uniqueDays = [...new Set([
    ...studyDays.docs.flatMap(doc => {
      const data = doc.data(), day = doc.id;
      return inWindow(day, config) && data.day === day && timestampMatchesDay(data.at, day) ? [day] : [];
    }),
    ...newEvidence.map(row => row.day),
  ])];
  const stacky = usage.docs.reduce((total, doc) => {
    const data = doc.data(), day = dayFromUsage(doc.id, data.day);
    return inWindow(day, config) ? total + knownCount(data.used) : total;
  }, 0);
  const paperMetadata = await fetchDocs(papers.map(row => db.doc(schoolPath(row.campus, 'papers/' + row.paperId))));
  const courseRefs = new Map<string, DocumentReference>();
  for (const item of campusActivity.flatMap(row => row.recent)) {
    if (!asId(item.courseId)) continue;
    const ref = db.doc(schoolPath(item.campus, 'courses/' + item.courseId));
    courseRefs.set(ref.path, ref);
  }
  for (const row of papers) {
    const paper = paperMetadata.get(schoolPath(row.campus, 'papers/' + row.paperId));
    const id = asId(paper?.courseId);
    if (id) {
      const ref = db.doc(schoolPath(row.campus, 'courses/' + id));
      courseRefs.set(ref.path, ref);
    }
  }
  const courseMetadata = await fetchDocs([...courseRefs.values()]);
  const courseKeys = new Set<string>();
  // Only real catalogue records count toward course engagement.
  const canonicalCourse = (campus: string, path: string, code: string) =>
    code ? campus + ':code:' + code.replace(/\s+/g, '').toUpperCase() : path;
  for (const [path, course] of courseMetadata) {
    const campus = path.startsWith('schools/') ? path.split('/')[1] : LEGACY;
    const key = canonicalCourse(campus, path, cleanLabel(course.code));
    if (key) courseKeys.add(key);
  }
  const perCourse = new Map<string, CourseMetric>();
  for (const row of papers) {
    const paper = paperMetadata.get(schoolPath(row.campus, 'papers/' + row.paperId));
    if (!paper) continue;
    const id = asId(paper.courseId);
    const coursePath = id ? schoolPath(row.campus, 'courses/' + id) : '';
    const catalogue = courseMetadata.get(coursePath);
    // Trusted paper metadata is itself valid historical course evidence, even
    // if a course has since been removed. IDs remain campus-scoped.
    const code = cleanLabel(catalogue?.code) || cleanLabel(paper.code);
    const courseKey = canonicalCourse(row.campus, coursePath, code);
    if (!courseKey) continue;
    courseKeys.add(courseKey);
    const label = code || cleanLabel(catalogue?.title);
    if (!label) continue;
    const prev = perCourse.get(courseKey);
    perCourse.set(courseKey, { label: prev?.label || label, papers: (prev?.papers || 0) + 1 });
  }
  let inviteCode = '', inviteUrl = getPublicAppUrl();
  if (config.invites) {
    try {
      const invite = await ensureReferralCode(uid);
      inviteCode = invite.code;
      inviteUrl = `${getPublicAppUrl()}/signup?ref=${invite.code}`;
    } catch (error) {
      // Referral availability must not manufacture activity or prevent a recap.
      console.error('Wrapped invite skipped:', error);
    }
  }
  const current = await getWrappedConfig();
  if (current.revision !== config.revision || current.campaignId !== campaignId ||
    !await isWrappedAvailableForUser(uid, current, now || new Date()) ||
    (await db.doc(`deleted_accounts/${uid}`).get()).exists) unavailable();
  return {
    campaignId: config.campaignId, sessionLabel: config.sessionLabel,
    papersSession: papers.length,
    coursesSession: courseKeys.size,
    activeDaysSession: uniqueDays.length,
    longestStreak: longestStudyStreak(uniqueDays, config),
    stackySession: stacky,
    downloadsSession: campusActivity.reduce((n,row) => n + row.downloads, 0),
    bookmarksSession: campusActivity.reduce((n,row) => n + row.bookmarks, 0),
    topCourse: chooseTopCourse([...perCourse]),
    // Existing contributor count has no reliable per-contribution date.
    contributorCount: null,
    // The old rankings only measured one semester among self-refreshing
    // accounts. They are not an annual cohort and must never be repurposed.
    percentile: null,
    inviteCode, inviteUrl,
  };
}
