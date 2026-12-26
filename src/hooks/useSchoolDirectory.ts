import { useEffect, useState } from 'react';
import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { UNN, schoolPath, validSchool, type School } from '@/lib/campus';
import type { Department } from './useData';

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
export function useEnrollmentDepartments() {
  const { schools, state } = useSchoolDirectory();
  const [rows, set] = useState<Department[]>([]);
  const [loading, busy] = useState(true);
  useEffect(() => {
    let live = true;
    busy(true);
    Promise.all(
      schools.map(async (school) => {
        try {
          const docs = await getDocs(collection(db, schoolPath(school.id, 'departments')));
          return docs.docs.map(
            (d) =>
              ({
                ...d.data(),
                id: d.id,
                name: d.data().name || d.id,
                schoolName: school.name,
                levels: school.levels,
              }) as Department,
          );
        } catch {
          return [];
        }
      }),
    ).then((data) => {
      if (live) {
        set(data.flat());
        busy(false);
      }
    });
    return () => {
      live = false;
    };
  }, [schools]);
  return { departments: rows, loading: loading || state === 'loading' };
}
