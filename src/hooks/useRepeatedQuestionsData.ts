import { campusPath } from '@/lib/currentSchool';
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

function sanitizeFirestoreRecord<T extends Record<string, any>>(input: T): Record<string, any> {
  const output: Record<string, any> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date) && typeof value.toMillis !== 'function' && !('_methodName' in value)) {
      output[key] = sanitizeFirestoreRecord(value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

function buildSummariesFromPublishedGroups(groups: RepeatedQuestionGroup[], departmentId?: string): RepeatedQuestionCourseSummary[] {
  const filtered = departmentId ? filterGroupsForDepartment(groups, departmentId) : groups;
  const byCourseKey = new Map<string, RepeatedQuestionGroup[]>();
  for (const group of filtered) {
    if (group.status !== 'published') continue;
    const key = group.courseId || group.courseCode?.trim().toUpperCase();
    if (!key) continue;
    const list = byCourseKey.get(key) || [];
    list.push(group);
    byCourseKey.set(key, list);
  }
  const result: RepeatedQuestionCourseSummary[] = [];
  for (const [key, list] of byCourseKey.entries()) {
    const first = list[0];
    const summary = buildSummaryFromGroups(
      {
        id: first.courseId || key,
        code: first.courseCode,
        title: first.courseTitle,
        departmentId: first.departmentId,
        departmentIds: first.departmentIds,
        level: first.level,
        option: first.option,
      },
      list
    );
    if (summary.publishedGroupCount > 0) {
      result.push(summary);
    }
  }
  return result;
}

export function useRepeatedQuestionSummaries(departmentId?: string, isPremium = false) {
  const [summaries, setSummaries] = useState<RepeatedQuestionCourseSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    if (!departmentId) {
      setSummaries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let docSummaries: RepeatedQuestionCourseSummary[] = [];
    let groupSummaries: RepeatedQuestionCourseSummary[] = [];
    let docsLoaded = false;
    let groupsLoaded = !isPremium;

    const mergeAndPublish = () => {
      if (!isMounted) return;
      const merged = new Map<string, RepeatedQuestionCourseSummary>();
      for (const item of docSummaries) {
        const key = item.courseId || item.id || item.courseCode;
        if (key) merged.set(key, item);
      }
      for (const fallbackItem of groupSummaries) {
        const key = fallbackItem.courseId || fallbackItem.id || fallbackItem.courseCode;
        if (!key) continue;
        const existing = merged.get(key);
        if (!existing || fallbackItem.publishedGroupCount > existing.publishedGroupCount) {
          merged.set(key, fallbackItem);
        }
      }
      setSummaries([...merged.values()]);
      if (docsLoaded && groupsLoaded) {
        setLoading(false);
      }
    };

    const filterDept = (items: RepeatedQuestionCourseSummary[]) =>
      departmentId
        ? items.filter((item) => (item.departmentIds || []).includes(departmentId) || item.departmentId === departmentId)
        : items;

    let unsubFallbackDocs: undefined | (() => void);
    const unsubDocs = onSnapshot(
      query(collection(db, campusPath('repeated_question_course_summaries')), where('departmentIds', 'array-contains', departmentId)),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<RepeatedQuestionCourseSummary, 'id'>),
        }));
        if (next.length > 0) {
          docSummaries = filterDept(next);
          docsLoaded = true;
          mergeAndPublish();
        } else {
          getDocs(collection(db, campusPath('repeated_question_course_summaries')))
            .then((allSnap) => {
              const allItems = allSnap.docs.map((item) => ({
                id: item.id,
                ...(item.data() as Omit<RepeatedQuestionCourseSummary, 'id'>),
              }));
              docSummaries = filterDept(allItems);
            })
            .catch(() => {
              docSummaries = [];
            })
            .finally(() => {
              docsLoaded = true;
              mergeAndPublish();
            });
        }
      },
      () => {
        unsubFallbackDocs = onSnapshot(
          collection(db, campusPath('repeated_question_course_summaries')),
          (snapshot) => {
            const next = snapshot.docs.map((item) => ({
              id: item.id,
              ...(item.data() as Omit<RepeatedQuestionCourseSummary, 'id'>),
            }));
            docSummaries = filterDept(next);
            docsLoaded = true;
            mergeAndPublish();
          },
          (error) => {
            console.error('Could not load repeated-question summaries:', error);
            docsLoaded = true;
            mergeAndPublish();
          }
        );
      }
    );

    let unsubGroups: undefined | (() => void);
    if (isPremium) {
      unsubGroups = onSnapshot(
        query(collection(db, campusPath('repeated_question_groups')), where('status', '==', 'published')),
        (snapshot) => {
          const allPublished = snapshot.docs.map((item) => mapGroup(item.id, item.data()));
          groupSummaries = buildSummariesFromPublishedGroups(allPublished, departmentId);
          groupsLoaded = true;
          mergeAndPublish();
        },
        () => {
          groupsLoaded = true;
          mergeAndPublish();
        }
      );
    }

    return () => {
      isMounted = false;
      unsubDocs();
      unsubFallbackDocs?.();
      unsubGroups?.();
    };
  }, [departmentId, isPremium]);

  return { summaries, loading };
}

export function usePublishedRepeatedGroups(
  courseId: string | undefined,
  enabled = true,
  departmentId?: string,
  courseCode?: string
) {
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
    const normalizedCode = courseCode?.trim().toUpperCase();
    const matchesTarget = (group: RepeatedQuestionGroup) =>
      group.courseId === courseId ||
      Boolean(normalizedCode && group.courseCode?.trim().toUpperCase() === normalizedCode);

    const loadAllPublishedFallback = () => {
      unsubFallback?.();
      unsubFallback = onSnapshot(
        query(collection(db, campusPath('repeated_question_groups')), where('status', '==', 'published')),
        (snapshot) => {
          setGroups(
            filterGroupsForDepartment(
              snapshot.docs
                .map((item) => mapGroup(item.id, item.data()))
                .filter(matchesTarget),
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
    };

    const q = query(
      collection(db, campusPath('repeated_question_groups')),
      where('courseId', '==', courseId),
      where('status', '==', 'published')
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const matched = filterGroupsForDepartment(
          snapshot.docs.map((item) => mapGroup(item.id, item.data())),
          departmentId
        );
        if (matched.length === 0 && normalizedCode) {
          loadAllPublishedFallback();
          return;
        }
        setGroups(matched);
        setLoading(false);
      },
      (error) => {
        if (error?.code === 'failed-precondition') {
          loadAllPublishedFallback();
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
  }, [courseId, courseCode, enabled, departmentId]);

  return { groups, loading };
}

export function useAdminRepeatedQuestionGroups() {
  const [groups, setGroups] = useState<RepeatedQuestionGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      collection(db, campusPath('repeated_question_groups')),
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
      collection(db, campusPath('repeated_question_jobs')),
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
      collection(db, campusPath('paper_extractions')),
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
    ? doc(db, campusPath('repeated_question_groups'), group.id)
    : doc(collection(db, campusPath('repeated_question_groups')));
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
  await updateDoc(doc(db, campusPath('repeated_question_groups'), groupId), payload);
}

export async function deleteRepeatedQuestionGroup(groupId: string) {
  await deleteDoc(doc(db, campusPath('repeated_question_groups'), groupId));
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
  const summaryId = params.courseId || params.courseCode.trim().toLowerCase().replace(/\s+/g, '');
  if (!summaryId) return;
  const summary = buildSummaryFromGroups(
    {
      id: summaryId,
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
  const ref = doc(db, campusPath('repeated_question_course_summaries'), summaryId);
  if (summary.publishedGroupCount <= 0) {
    await deleteDoc(ref).catch(() => undefined);
    return;
  }
  await setDoc(
    ref,
    sanitizeFirestoreRecord({
      ...summary,
      lastPublishedAt: serverTimestamp(),
    })
  );
}

export async function syncPublishedCourseSummaries(groups: RepeatedQuestionGroup[]) {
  const byCourseKey = new Map<string, RepeatedQuestionGroup[]>();
  for (const group of groups) {
    const key = group.courseId || group.courseCode?.trim().toLowerCase().replace(/\s+/g, '');
    if (!key) continue;
    const list = byCourseKey.get(key) || [];
    list.push(group);
    byCourseKey.set(key, list);
  }
  for (const [courseId, courseGroups] of byCourseKey.entries()) {
    const published = courseGroups.filter((item) => item.status === 'published');
    if (published.length === 0) continue;
    const primary = published[0];
    await refreshCourseSummary({
      courseId,
      courseCode: primary.courseCode,
      courseTitle: primary.courseTitle || courseGroups.find((item) => item.courseTitle)?.courseTitle,
      departmentId: primary.departmentId || courseGroups.find((item) => item.departmentId)?.departmentId,
      departmentIds: [...new Set(courseGroups.flatMap((item) => [...(item.departmentIds || []), item.departmentId]).filter(Boolean) as string[])],
      level: primary.level || courseGroups.find((item) => item.level)?.level,
      option: primary.option ?? courseGroups.find((item) => item.option)?.option ?? null,
      groups: courseGroups,
    }).catch((err) => {
      console.warn(`Could not sync summary for ${courseId}:`, err);
    });
  }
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
  const courseId = group.courseId || group.courseCode?.trim().toLowerCase().replace(/\s+/g, '');
  if (courseId) {
    const updatedGroups = relatedGroups.some((item) => item.id === group.id)
      ? relatedGroups.map((item) => (item.id === group.id ? next : item))
      : [...relatedGroups, next];
    await refreshCourseSummary({
      courseId,
      courseCode: group.courseCode,
      courseTitle: group.courseTitle,
      departmentId: group.departmentId,
      departmentIds: group.departmentIds,
      level: group.level,
      option: group.option,
      groups: updatedGroups,
    });
  }
}

export async function unpublishRepeatedQuestionGroup(
  group: RepeatedQuestionGroup,
  relatedGroups: RepeatedQuestionGroup[]
) {
  await updateRepeatedQuestionGroup(group.id, { status: 'rejected' });
  const courseId = group.courseId || group.courseCode?.trim().toLowerCase().replace(/\s+/g, '');
  if (courseId) {
    await refreshCourseSummary({
      courseId,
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
