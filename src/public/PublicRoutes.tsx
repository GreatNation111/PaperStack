import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Landing } from '@/app/components/Landing';
import { CatalogOutlet } from './CatalogPages';
import { PublicHead } from './head';

function SignedInHomeRedirect() {
  useEffect(() => {
    if (window.location.pathname !== '/') return;
    let cancelled = false;
    let unsubscribe = () => {};
    void import('@/lib/firebase')
      .then(async ({ auth }) => {
        const { onAuthStateChanged } = await import('firebase/auth');
        if (cancelled) return;
        unsubscribe = onAuthStateChanged(auth, (user) => {
          if (user) window.location.replace('/home');
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);
  return null;
}

export function PublicRoutes() {
  return (
    <>
      <PublicHead />
      <SignedInHomeRedirect />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/schools" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug/:second" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug/:departmentSlug/:courseSlug" element={<CatalogOutlet />} />
      </Routes>
    </>
  );
}
