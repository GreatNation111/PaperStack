import { campusPath } from '@/lib/currentSchool';
import { useEffect, useState } from 'react';
import { deleteField, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AcademicCourse } from '@/utils/academic';

export interface AcademicSemesterRecord {
  id: string;
  label: string;
  gpa: number;
  source: 'calculated' | 'reported';
  courses?: AcademicCourse[];
  updatedAt?: unknown;
}

export interface AcademicAttempt {
  id: string;
  courseCode: string;
  grade: string;
  semesterLabel: string;
  recordedAt?: unknown;
}

interface AcademicRecordDocument {
  semesters?: AcademicSemesterRecord[];
  attempts?: AcademicAttempt[];
  updatedAt?: unknown;
}

export function useAcademicRecords(userId: string | undefined, enabled: boolean) {
  const [semesters, setSemesters] = useState<AcademicSemesterRecord[]>([]);
  const [attempts, setAttempts] = useState<AcademicAttempt[]>([]);
  const [loading, setLoading] = useState(enabled && Boolean(userId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !enabled) {
      setSemesters([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(doc(db, campusPath('academic_records'), userId), snapshot => {
      const data = snapshot.data() as AcademicRecordDocument | undefined;
      setSemesters(Array.isArray(data?.semesters) ? data.semesters : []);
      setAttempts(Array.isArray(data?.attempts) ? data.attempts : []);
      setLoading(false);
      setError(null);
    }, () => {
      setLoading(false);
      setError('Your saved academic record could not be loaded.');
    });
  }, [userId, enabled]);

  const saveSemester = async (record: AcademicSemesterRecord) => {
    if (!userId || !enabled) throw new Error('Saved academic history is a Pro feature.');
    const next = [...semesters.filter(item => item.id !== record.id), { ...record, updatedAt: new Date() }];
    await setDoc(doc(db, campusPath('academic_records'), userId), { semesters: next, updatedAt: serverTimestamp() }, { merge: true });
  };

  const deleteSemester = async (id: string) => {
    if (!userId || !enabled) return;
    const next = semesters.filter(item => item.id !== id);
    if (next.length) await setDoc(doc(db, campusPath('academic_records'), userId), { semesters: next, updatedAt: serverTimestamp() }, { merge: true });
    else await setDoc(doc(db, campusPath('academic_records'), userId), { semesters: deleteField(), updatedAt: serverTimestamp() }, { merge: true });
  };

  const saveAttempt = async (attempt: AcademicAttempt) => {
    if (!userId || !enabled) throw new Error('Saved academic history is a Pro feature.');
    const next = [...attempts.filter(item => item.id !== attempt.id), { ...attempt, recordedAt: new Date() }];
    await setDoc(doc(db, campusPath('academic_records'), userId), { attempts: next, updatedAt: serverTimestamp() }, { merge: true });
  };

  return { semesters, attempts, loading, error, saveSemester, deleteSemester, saveAttempt };
}
