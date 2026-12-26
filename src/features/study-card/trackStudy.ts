import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useEffect } from 'react';
import { db } from '@/lib/firebase';
import { currentSemester, lagosDayKey } from '@/lib/studyCard';
import { currentSchool, personalPath } from '@/lib/currentSchool';
import { apiHeaders } from '@/lib/apiHeaders';

export async function recordStudyDay(uid: string): Promise<void> {
  const day = lagosDayKey();
  const ref = doc(db, 'users', uid, 'study_days', day);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, { at: serverTimestamp() });
    return;
  }
  await setDoc(ref, { day, at: serverTimestamp() });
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

/** One active-day write per Lagos day, independent of Wrapped launch. */
export function useStudyDay(uid?: string | null) {
  useEffect(() => {
    if (!uid) return;
    const day = lagosDayKey();
    const mark = `paperstack_study_day_${uid}`;
    try {
      if (localStorage.getItem(mark) === day) return;
    } catch {
      // Private mode can block storage. The write can still happen.
    }
    let cancelled = false;
    void (async () => {
      try {
        await recordStudyDay(uid);
        if (cancelled) return;
        try {
          localStorage.setItem(mark, day);
        } catch {
          // The day is saved on the account either way.
        }

      } catch (error) {
        console.warn('[study-card] Could not mark today', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);
}
