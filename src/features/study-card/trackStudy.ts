import { doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useEffect } from 'react';
import { auth, db } from '@/lib/firebase';
import { currentSemester, lagosDayKey, shiftDayKey } from '@/lib/studyCard';
import { currentSchool, personalPath } from '@/lib/currentSchool';
import { apiHeaders } from '@/lib/apiHeaders';

// Shared across the app-level lifecycle and paper viewer. In-flight calls for
// the same user and Lagos day join; only an acknowledged server record is
// remembered. The transaction also avoids repeat updates from another tab.
const confirmedStudyDays = new Map<string, string>();
const pendingStudyDays = new Map<string, Promise<void>>();
const dayMarker = (uid: string) => `paperstack_study_day_${uid}`;
function dayConfirmed(uid: string, day: string) {
  if (confirmedStudyDays.get(uid) === day) return true;
  try { return localStorage.getItem(dayMarker(uid)) === day; }
  catch { return false; }
}

export async function recordStudyDay(uid: string): Promise<void> {
  if (!uid || auth.currentUser?.uid !== uid || navigator.onLine === false) return;
  const day = lagosDayKey(), key = uid + ':' + day;
  if (dayConfirmed(uid, day)) return;
  const existing = pendingStudyDays.get(key);
  if (existing) return existing;
  const ref = doc(db, 'users', uid, 'study_days', day);
  const pending = (async () => {
    // Transactions fail offline rather than queuing a date that could arrive
    // after midnight. Existing records already prove this day; don't rewrite.
    const recorded = await runTransaction(db, async transaction => {
      const snap = await transaction.get(ref);
      // A delayed read/retry must not backfill yesterday or cross accounts.
      if (auth.currentUser?.uid !== uid || lagosDayKey() !== day) return false;
      if (!snap.exists()) transaction.set(ref, { day, at: serverTimestamp() });
      return true;
    });
    if (!recorded || auth.currentUser?.uid !== uid) return;
    if ((confirmedStudyDays.get(uid) || '') <= day) {
      confirmedStudyDays.set(uid, day);
      if (confirmedStudyDays.size > 32) confirmedStudyDays.delete(confirmedStudyDays.keys().next().value!);
    }
    try {
      if ((localStorage.getItem(dayMarker(uid)) || '') <= day) localStorage.setItem(dayMarker(uid), day);
    } catch {
      // The server record still exists when browser storage is unavailable.
    }
  })();
  pendingStudyDays.set(key, pending);
  try { await pending; }
  finally { if (pendingStudyDays.get(key) === pending) pendingStudyDays.delete(key); }
}

// Keep one immutable per-day evidence row, so a paper reopened months later
// does not erase its earlier academic-session activity. The rules validate
// actual enrolled-campus paper existence and server timestamp.
const recordedPaperDays = new Set<string>();
async function recordPaperDay(uid: string, paperId: string) {
  const day = lagosDayKey(), campus = currentSchool();
  const id = day+'_'+campus+'_'+paperId;
  const key = uid+':'+id;
  if (recordedPaperDays.has(key)) return;
  recordedPaperDays.add(key);
  if (recordedPaperDays.size > 4000) recordedPaperDays.delete(recordedPaperDays.values().next().value!);
  try {
    const ref = doc(db,'users',uid,'wrapped_paper_days',id);
    if (!(await getDoc(ref)).exists()) await setDoc(ref,{day,campus,paperId,at:serverTimestamp()});
  } catch { recordedPaperDays.delete(key); }
}

export async function recordPaperOpen(
  uid: string,
  paper: { paperId: string; courseId?: string; departmentId?: string },
): Promise<void> {
  const paperId = paper.paperId.trim();
  if (!uid || !paperId || paperId.includes('/') || paperId.length > 200) return;
  void recordPaperDay(uid, paperId);
  // An actual viewer interaction is an active day, even if the app has stayed
  // mounted since yesterday. The day record and paper evidence deduplicate.
  void recordStudyDay(uid).catch(() => {});
  const ref = doc(db, personalPath(uid, 'opened_papers') + '/' + paperId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, { lastOpenedAt: serverTimestamp(), semesterKey: currentSemester().key });
    return;
  }
  const payload: Record<string, unknown> = {
    paperId,
    semesterKey: currentSemester().key,
    openedAt: serverTimestamp(),
  };
  const courseId = (paper.courseId || '').trim();
  const departmentId = (paper.departmentId || '').trim();
  if (courseId) payload.courseId = courseId.slice(0, 200);
  if (departmentId) payload.departmentId = departmentId.slice(0, 80);
  await setDoc(ref, payload);
}

export async function syncStudyCard(token: string, campaignId: string): Promise<Record<string, unknown> | null> {
  const response = await fetch('/api/growth', {
    method: 'POST',
    headers: await apiHeaders(token, true),
    body: JSON.stringify({ action: 'card', campaignId }),
  });
  if (!response.ok) throw new Error('Wrapped is unavailable or could not be loaded.');
  return response.json() as Promise<Record<string, unknown>>;
}

/** One active-day record per Lagos day, independent of Wrapped launch. */
export function useStudyDay(uid?: string | null) {
  useEffect(() => {
    if (!uid) return;
    let cancelled = false, nativeActive = true;
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      if (cancelled || !nativeActive || document.visibilityState === 'hidden') return;
      void recordStudyDay(uid).catch(error => {
        if (!cancelled) console.warn('[study-card] Could not mark today', error);
      });
      // Wake at Lagos midnight for an already-open foreground app, and check
      // at most once per minute for clock changes or a transient connection.
      // Confirmed days are memory/storage hits, so this doesn't poll Firestore.
      const next = new Date(shiftDayKey(lagosDayKey(), 1) + 'T00:00:00+01:00').getTime();
      timer = window.setTimeout(refresh, Math.min(60_000, Math.max(200, next - Date.now() + 200)));
    };
    const onNativeState = (event: Event) => {
      nativeActive = (event as CustomEvent<boolean>).detail === true;
      refresh();
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('paperstack:app-state', onNativeState);
    refresh();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('paperstack:app-state', onNativeState);
    };
  }, [uid]);
}
