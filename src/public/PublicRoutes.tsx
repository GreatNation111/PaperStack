import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Landing } from '@/app/components/Landing';
import { isLandingPreview, setSignedInHint, shouldSkipLanding } from '@/lib/authHint';
import CopyrightPolicy from '@/app/components/CopyrightPolicy';
import JoinTheTeam from '@/app/components/JoinTheTeam';
import PrivacyPolicy from '@/app/components/PrivacyPolicy';
import RefundPolicy from '@/app/components/RefundPolicy';
import TermsOfService from '@/app/components/TermsOfService';
import { CatalogOutlet } from './CatalogPages';
import { PublicHead } from './head';

// Optional chain: prerender runs this file in Node, where import.meta.env is unset.
// Vite still drops the dev-only imports from the production client bundle.
const DeleteAccountRequest = lazy(() => import('@/native/DeleteAccountRequest'));
const devPreview = Boolean(import.meta.env?.DEV);
const PaywallPreview = devPreview
    ? lazy(() => import('@/app/components/PaywallPreview').then((module) => ({ default: module.PaywallPreview })))
    : null;
const PaperViewerPreview = devPreview
    ? lazy(() => import('@/app/components/PaperViewerPreview').then((module) => ({ default: module.PaperViewerPreview })))
    : null;
const ReceiptPreview = devPreview
    ? lazy(() => import('@/app/components/ReceiptPreview').then((module) => ({ default: module.ReceiptPreview })))
    : null;
const ProfilePreview = devPreview
    ? lazy(() => import('@/app/components/ProfilePreview').then((module) => ({ default: module.ProfilePreview })))
    : null;

function openAppSplash() {
  const search = window.location.search;
  const hash = window.location.hash;
  window.location.replace(`/splash${search}${hash}`);
}

/**
 * The prerendered homepage is the landing page, and that is what logged-out
 * visitors and crawlers should get. A known signed-in session (or an installed
 * PWA) must not mount Landing: auth is still unknown on the first render, so
 * `user === null` is not a logged-out visitor.
 */
function HomeEntry() {
  const location = useLocation();
  const skip = typeof window !== 'undefined' && shouldSkipLanding(location.pathname, location.search);

  useEffect(() => {
    if (skip) {
      openAppSplash();
      return;
    }
    const path = location.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/') return;
    let cancelled = false;
    let unsubscribe = () => {};
    void import('@/lib/firebase')
      .then(async ({ auth }) => {
        const { onAuthStateChanged } = await import('firebase/auth');
        if (cancelled) return;
        unsubscribe = onAuthStateChanged(auth, (user) => {
          setSignedInHint(Boolean(user));
          if (!user || cancelled || isLandingPreview(window.location.search)) return;
          openAppSplash();
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [skip, location.pathname, location.search]);

  if (skip) {
    return <div className="fixed inset-0 bg-background" aria-busy="true" aria-label="Opening PaperStack" />;
  }
  return <Landing />;
}

export function PublicRoutes() {
  return (
    <>
      <PublicHead />
      <Routes>
        <Route path="/" element={<HomeEntry />} />
        <Route path="/delete-account/request" element={<Suspense fallback={<div aria-busy="true" />}><DeleteAccountRequest /></Suspense>} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/tos" element={<Navigate to="/terms" replace />} />
        <Route path="/copyright" element={<CopyrightPolicy />} />
        <Route path="/join-the-team" element={<JoinTheTeam />} />
        <Route path="/refunds" element={<RefundPolicy />} />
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
        {ReceiptPreview ? (
          <Route
            path="/preview/receipt"
            element={(
              <Suspense fallback={null}>
                <ReceiptPreview />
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
        {ProfilePreview ? (
          <Route
            path="/preview/profile"
            element={(
              <Suspense fallback={null}>
                <ProfilePreview />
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
