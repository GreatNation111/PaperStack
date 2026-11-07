import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  buildSummaryFromGroups,
  filterGroupsForDepartment,
  type PaperExtractionRecord,
  type RepeatedQuestionCourseSummary,
  type RepeatedQuestionGroup,
  type RepeatedQuestionJob,
} from '@/utils/repeatedQuestions';

function mapGroup(id: string, data: Record<string, any>): RepeatedQuestionGroup {
  return {
    id,
    courseId: data.courseId,
    courseCode: data.courseCode || '',
    courseTitle: data.courseTitle,
    departmentId: data.departmentId,
    departmentIds: Array.isArray(data.departmentIds) ? data.departmentIds : data.departmentId ? [data.departmentId] : [],
    level: data.level,
    option: data.option ?? null,
    classification: data.classification === 'near' ? 'near' : 'exact',
    status: data.status || 'pending',
    canonicalText: data.canonicalText || '',
    appearanceCount: Number(data.appearanceCount || data.appearances?.length || 0),
    years: Array.isArray(data.years) ? data.years : [],
    semesters: Array.isArray(data.semesters) ? data.semesters : [],
    examTypes: Array.isArray(data.examTypes) ? data.examTypes : [],
    appearances: Array.isArray(data.appearances) ? data.appearances : [],
    confidence: typeof data.confidence === 'number' ? data.confidence : undefined,
    source: data.source,
    jobId: data.jobId,
    publishedAt: data.publishedAt,
    updatedAt: data.updatedAt,
    createdAt: data.createdAt,
  };
}

export function useRepeatedQuestionSummaries(departmentId?: string) {
  const [summaries, setSummaries] = useState<RepeatedQuestionCourseSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    if (!departmentId) {
      setSummaries([]);
      setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        let snapshot;
        try {
          snapshot = departmentId
            ? await getDocs(
                query(
                  collection(db, 'repeated_question_course_summaries'),
                  where('departmentIds', 'array-contains', departmentId)
                )
              )
            : await getDocs(collection(db, 'repeated_question_course_summaries'));
        } catch {
          snapshot = await getDocs(collection(db, 'repeated_question_course_summaries'));
        }
        if (!isMounted) return;
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<RepeatedQuestionCourseSummary, 'id'>),
        }));
        setSummaries(
          departmentId
            ? next.filter((item) => (item.departmentIds || []).includes(departmentId) || item.departmentId === departmentId)
            : next
        );
      } catch (error) {
        console.error('Could not load repeated-question summaries:', error);
        if (isMounted) setSummaries([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [departmentId]);

  return { summaries, loading };
}

export function usePublishedRepeatedGroups(courseId: string | undefined, enabled = true, departmentId?: string) {
  const [groups, setGroups] = useState<RepeatedQuestionGroup[]>([]);
  const [loading, setLoading] = useState(Boolean(courseId && enabled));

  useEffect(() => {
    if (!courseId || !enabled) {
      setGroups([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let unsubFallback: undefined | (() => void);
    const q = query(
      collection(db, 'repeated_question_groups'),
      where('courseId', '==', courseId),
      where('status', '==', 'published')
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        setGroups(filterGroupsForDepartment(snapshot.docs.map((item) => mapGroup(item.id, item.data())), departmentId));
        setLoading(false);
      },
      (error) => {
        if (error?.code === 'failed-precondition') {
          const fallback = onSnapshot(
            query(collection(db, 'repeated_question_groups'), where('status', '==', 'published')),
            (snapshot) => {
              setGroups(
                filterGroupsForDepartment(
                  snapshot.docs
                    .map((item) => mapGroup(item.id, item.data()))
                    .filter((group) => group.courseId === courseId),
                  departmentId
                )
              );
              setLoading(false);
            },
            () => {
              setGroups([]);
              setLoading(false);
            }
          );
          unsubFallback = fallback;
          return;
        }
        if (error?.code !== 'permission-denied') {
          console.error('Could not load repeated-question groups:', error);
        }
        setGroups([]);
        setLoading(false);
      }
    );
    return () => {
      unsub();
      unsubFallback?.();
    };
  }, [courseId, enabled, departmentId]);

  return { groups, loading };
}

export function useAdminRepeatedQuestionGroups() {
  const [groups, setGroups] = useState<RepeatedQuestionGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      collection(db, 'repeated_question_groups'),
      (snapshot) => {
        const next = snapshot.docs.map((item) => mapGroup(item.id, item.data()));
        next.sort((a, b) => String(b.updatedAt?.seconds || 0).localeCompare(String(a.updatedAt?.seconds || 0)));
        setGroups(next);
        setLoading(false);
      },
      (error) => {
        console.error('Could not load admin repeated-question groups:', error);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { groups, loading };
}

export function useAdminRepeatedQuestionJobs() {
  const [jobs, setJobs] = useState<RepeatedQuestionJob[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'repeated_question_jobs'),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<RepeatedQuestionJob, 'id'>),
        }));
        next.sort((a, b) => String(b.createdAt?.toMillis?.() || '').localeCompare(String(a.createdAt?.toMillis?.() || '')));
        setJobs(next);
        setLoading(false);
      },
      (error) => {
        console.error('Could not load analysis jobs:', error);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { jobs, loading };
}

export function useAdminPaperExtractions(limitToFailed = false) {
  const [records, setRecords] = useState<PaperExtractionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'paper_extractions'),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<PaperExtractionRecord, 'id'>),
        }));
        const filtered = limitToFailed ? next.filter((item) => item.status === 'unreadable' || item.status === 'failed') : next;
        setRecords(filtered);
        setLoading(false);
      },
      (error) => {
        console.error('Could not load paper extractions:', error);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [limitToFailed]);

  return { records, loading };
}

export async function saveRepeatedQuestionGroup(group: RepeatedQuestionGroup) {
  const ref = group.id
    ? doc(db, 'repeated_question_groups', group.id)
    : doc(collection(db, 'repeated_question_groups'));
  const payload = {
    courseId: group.courseId || null,
    courseCode: group.courseCode,
    courseTitle: group.courseTitle || '',
    departmentId: group.departmentId || null,
    departmentIds: group.departmentIds || [],
    level: group.level || null,
    option: group.option || null,
    classification: group.classification,
    status: group.status,
    canonicalText: group.canonicalText,
    appearanceCount: group.appearances?.length || group.appearanceCount || 0,
    years: group.years || [],
    semesters: group.semesters || [],
    examTypes: group.examTypes || [],
    appearances: group.appearances || [],
    confidence: group.confidence ?? null,
    source: group.source || 'manual',
    jobId: group.jobId || null,
    updatedAt: serverTimestamp(),
    createdAt: group.createdAt || serverTimestamp(),
    publishedAt: group.status === 'published' ? serverTimestamp() : group.publishedAt || null,
  };
  await setDoc(ref, payload, { merge: true });
  return ref.id;
}

export async function updateRepeatedQuestionGroup(
  groupId: string,
  patch: Partial<RepeatedQuestionGroup>
) {
  const { id: _ignoredId, ...rest } = patch;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) payload[key] = value;
  }
  await updateDoc(doc(db, 'repeated_question_groups', groupId), payload);
}

export async function deleteRepeatedQuestionGroup(groupId: string) {
  await deleteDoc(doc(db, 'repeated_question_groups', groupId));
}

export async function refreshCourseSummary(params: {
  courseId: string;
  courseCode: string;
  courseTitle?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  option?: string | null;
  semester?: string;
  groups: RepeatedQuestionGroup[];
}) {
  const summary = buildSummaryFromGroups(
    {
      id: params.courseId,
      code: params.courseCode,
      title: params.courseTitle,
      departmentId: params.departmentId,
      departmentIds: params.departmentIds,
      level: params.level,
      option: params.option,
      semester: params.semester,
    },
    params.groups
  );
  const ref = doc(db, 'repeated_question_course_summaries', params.courseId);
  if (summary.publishedGroupCount <= 0) {
    await deleteDoc(ref).catch(() => undefined);
    return;
  }
  await setDoc(ref, {
    ...summary,
    lastPublishedAt: serverTimestamp(),
  });
}

export async function publishRepeatedQuestionGroup(
  group: RepeatedQuestionGroup,
  relatedGroups: RepeatedQuestionGroup[]
) {
  const next: RepeatedQuestionGroup = {
    ...group,
    status: 'published',
    publishedAt: new Date(),
  };
  await updateRepeatedQuestionGroup(group.id, {
    status: 'published',
    publishedAt: new Date(),
  } as Partial<RepeatedQuestionGroup>);
  if (group.courseId) {
    await refreshCourseSummary({
      courseId: group.courseId,
      courseCode: group.courseCode,
      courseTitle: group.courseTitle,
      departmentId: group.departmentId,
      departmentIds: group.departmentIds,
      level: group.level,
      option: group.option,
      groups: relatedGroups.map((item) => (item.id === group.id ? next : item)),
    });
  }
}

export async function unpublishRepeatedQuestionGroup(
  group: RepeatedQuestionGroup,
  relatedGroups: RepeatedQuestionGroup[]
) {
  await updateRepeatedQuestionGroup(group.id, { status: 'rejected' });
  if (group.courseId) {
    await refreshCourseSummary({
      courseId: group.courseId,
      courseCode: group.courseCode,
      courseTitle: group.courseTitle,
      departmentId: group.departmentId,
      departmentIds: group.departmentIds,
      level: group.level,
      option: group.option,
      groups: relatedGroups.map((item) =>
        item.id === group.id ? { ...item, status: 'rejected' } : item
      ),
    });
  }
}
