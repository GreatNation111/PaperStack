import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Landing } from '@/app/components/Landing';
import PrivacyPolicy from '@/app/components/PrivacyPolicy';
import TermsOfService from '@/app/components/TermsOfService';
import { CatalogOutlet } from './CatalogPages';
import { PublicHead } from './head';

const PaywallPreview = import.meta.env?.DEV
    ? lazy(() => import('@/app/components/PaywallPreview').then((module) => ({ default: module.PaywallPreview })))
    : null;
const PaperViewerPreview = import.meta.env?.DEV
    ? lazy(() => import('@/app/components/PaperViewerPreview').then((module) => ({ default: module.PaperViewerPreview })))
    : null;

function SignedInHomeRedirect() {
  useEffect(() => {
    if (window.location.pathname !== '/') return;
    if (new URLSearchParams(window.location.search).get('preview') === 'landing') return;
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
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/tos" element={<TermsOfService />} />
        {PaywallPreview ? (
          <Route
            path="/preview/paywall"
            element={(
              <Suspense fallback={null}>
                <PaywallPreview />
              </Suspense>
            )}
          />
        ) : null}
        {PaperViewerPreview ? (
          <Route
            path="/preview/paper"
            element={(
              <Suspense fallback={null}>
                <PaperViewerPreview />
              </Suspense>
            )}
          />
        ) : null}
        <Route path="/schools" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug/:second" element={<CatalogOutlet />} />
        <Route path="/:schoolSlug/:departmentSlug/:courseSlug" element={<CatalogOutlet />} />
      </Routes>
    </>
  );
}
