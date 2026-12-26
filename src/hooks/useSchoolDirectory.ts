import { useEffect, useState } from 'react';
import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { UNN, schoolPath, validSchool, type School } from '@/lib/campus';
import type { Department } from './useData';
import { EnrollmentDirectoryCache, reconcileEnrollmentRows } from '@/lib/profileEnrollment';

const enrollmentCache = new EnrollmentDirectoryCache<Department>();
const flatten = (rows: ReadonlyMap<string, Department[]>) => [...rows.values()].flat();

export function useSchoolDirectory(admin = false) {
  const [schools, set] = useState<School[]>([UNN]);
  const [state, status] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const ref = collection(db, 'schools');
    return onSnapshot(
      admin ? ref : query(ref, where('published', '==', true)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }) as School)
          .filter((d) => validSchool(d.id) && d.id !== UNN.id && d.name && d.levels?.length);
        set([UNN, ...rows]);
        status('ready');
      },
      () => status('error'),
    );
  }, [admin]);
  return { schools, state };
}
export function useEnrollmentDepartments(uid?: string) {
  const { schools, state } = useSchoolDirectory();
  const [snapshot, setSnapshot] = useState(() => {
    const rows = flatten(enrollmentCache.read(uid));
    return { uid, rows, loading: Boolean(uid) && rows.length === 0 };
  });
  // If the authenticated UID changes before an effect runs, never display the
  // previous account's snapshot, even for one render.
  const cached = flatten(enrollmentCache.read(uid));
  const visible = snapshot.uid === uid ? snapshot : {
    uid, rows: cached, loading: Boolean(uid) && cached.length === 0,
  };

  useEffect(() => {
    if (!uid) {
      setSnapshot({ uid, rows: [], loading: false });
      return;
    }
    // Wait until the published school enumeration is available. Its initial
    // UNN-only placeholder must not replace a known multi-campus directory.
    if (state === 'loading') return;
    let live = true;
    const previous = enrollmentCache.read(uid);
    const existing = flatten(previous);
    setSnapshot({ uid, rows: existing, loading: existing.length === 0 });
    Promise.all(
      schools.map(async (school) => {
        try {
          const docs = await getDocs(collection(db, schoolPath(school.id, 'departments')));
          const rows = docs.docs.map(
            (d) =>
              ({
                ...d.data(),
                id: d.id,
                name: d.data().name || d.id,
                schoolName: school.name,
                levels: school.levels,
              }) as Department,
          );
          return [school.id, rows] as const;
        } catch {
          // Network errors aren't an authoritative empty result.
          return [school.id, null] as const;
        }
      }),
    ).then((results) => {
      if (!live) return;
      const next = reconcileEnrollmentRows(enrollmentCache.read(uid), results, state === 'ready');
      enrollmentCache.write(uid, next);
      setSnapshot({ uid, rows: flatten(next), loading: false });
    });
    return () => { live = false; };
  }, [uid, schools, state]);

  return { departments: visible.rows, loading: visible.loading };
}
