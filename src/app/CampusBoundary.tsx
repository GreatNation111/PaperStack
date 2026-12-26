import { validSchool } from '@/lib/campus';
import { selectGradeScale } from '@/utils/academic';
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { doc, getDoc, waitForPendingWrites } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from './context/AuthContext';
import { schoolOfProfile, type School, LEGACY, UNN } from '@/lib/campus';
import { adminSchool, bindSchool, bindPolicy } from '@/lib/currentSchool';

export function CampusBoundary({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const { user, userProfile, loading, logout, isAdmin } = useAuth();
  const { pathname, search } = useLocation();
  const admin = pathname.startsWith('/admin');
  const requested =
    isAdmin && pathname.startsWith('/view-paper/') ? new URLSearchParams(search).get('reportSchool') : null;
  const school = admin ? adminSchool : validSchool(requested) ? requested : schoolOfProfile(userProfile);
  const key = (admin ? 'admin' : 'student') + '/' + school;
  const [ready, setReady] = useState('');
  const [failed, setFailed] = useState(false);
  const mounted = useRef('');
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    async function resolve() {
      if (mounted.current && mounted.current !== key) {
        // Clear in-memory listeners, course lists and offline handles on school changes.
        await waitForPendingWrites(db);
        if (!cancelled) location.reload();
        return;
      }
      if (!admin) {
        if (school === LEGACY) bindSchool(UNN);
        else {
          const snapshot = await getDoc(doc(db, 'schools', school));
          if (cancelled) return;
          if (!snapshot.exists() || (!isAdmin && !snapshot.data()?.published))
            throw Error('School unavailable');
          bindSchool({ ...snapshot.data(), id: school } as School);
        }
      }
      if (!admin) {
        const settings = await getDoc(doc(db, 'config', 'school_' + school)).catch(() => null);
        if (cancelled) return;
        const policy = settings?.data() || {};
        bindPolicy(policy);
        selectGradeScale(policy.scale === 4 ? 4 : 5);
      }
      mounted.current = key;
      setReady(key);
    }
    resolve().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [key, admin, school, loading, !!user, isAdmin]);
  if (failed)
    return (
      <main role="alert" className="p-10">
        Unable to open your school. <button onClick={() => location.reload()}>Retry</button> ·{' '}
        <button onClick={() => void logout().then(() => location.replace('/signin'))}>Log out</button>
      </main>
    );
  if (loading || ready !== key) return <>{fallback}</>;
  if (user && !admin && !isAdmin && !userProfile && pathname === '/home')
    return (
      <main className="p-10">
        Waiting for your profile… <button onClick={() => location.reload()}>Retry</button> ·{' '}
        <button onClick={() => void logout()}>Log out</button>
      </main>
    );
  return <>{children}</>;
}
