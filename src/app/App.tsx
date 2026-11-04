import { Routes, Route, useNavigate, useLocation, Navigate, Outlet } from 'react-router-dom';
import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import { BottomNav } from '@/app/components/BottomNav';
import { EngagementPrompts } from '@/app/components/EngagementPrompts';
import { OnboardingTour } from '@/app/components/OnboardingTour';
import { Forbidden } from '@/app/components/Forbidden';
import { MaintenanceGate } from '@/app/components/MaintenanceGate';
import { SEO } from '@/app/components/SEO';
import { AppUpdateBanner } from '@/app/components/AppUpdateBanner';
import { Toaster } from 'sonner';
import { useAnalytics } from '@/app/hooks/useAnalytics';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/app/components/ui/alert-dialog';

// --- Lazy Loaded Routes ---
const Splash = lazy(() => import('@/app/components/Splash').then(m => ({ default: m.Splash })));
const Welcome = lazy(() => import('@/app/components/Welcome').then(m => ({ default: m.Welcome })));
const Landing = lazy(() => import('@/app/components/Landing').then(m => ({ default: m.Landing })));
const SignIn = lazy(() => import('@/app/components/SignIn').then(m => ({ default: m.SignIn })));
const SignUp = lazy(() => import('@/app/components/SignUp').then(m => ({ default: m.SignUp })));
const Home = lazy(() => import('@/app/components/Home').then(m => ({ default: m.Home })));
const Explore = lazy(() => import('@/app/components/Explore').then(m => ({ default: m.Explore })));
const Library = lazy(() => import('@/app/components/Library').then(m => ({ default: m.Library })));
const Profile = lazy(() => import('@/app/components/Profile').then(m => ({ default: m.Profile })));
const Notifications = lazy(() => import('@/app/components/Notifications').then(m => ({ default: m.Notifications })));
const PastQuestions = lazy(() => import('@/app/components/PastQuestions').then(m => ({ default: m.PastQuestions })));
const Timetable = lazy(() => import('@/app/components/Timetable').then(m => ({ default: m.Timetable })));
const RepeatedQuestions = lazy(() => import('@/app/components/RepeatedQuestions').then(m => ({ default: m.RepeatedQuestions })));
const AcademicCalculator = lazy(() => import('@/app/components/AcademicCalculator').then(m => ({ default: m.AcademicCalculator })));
const CoursePapers = lazy(() => import('@/app/components/CoursePapers').then(m => ({ default: m.CoursePapers })));
const PremiumPlans = lazy(() => import('@/app/components/PremiumPlans').then(m => ({ default: m.PremiumPlans })));
const PaymentCallback = lazy(() => import('@/app/components/PaymentCallback').then(m => ({ default: m.PaymentCallback })));
const AdminLogin = lazy(() => import('@/app/components/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminContainer = lazy(() => import('@/app/components/admin/AdminContainer').then(m => ({ default: m.AdminContainer })));
const PastQuestionsViewer = lazy(() => import('@/app/components/PastQuestionsViewer').then(m => ({ default: m.PastQuestionsViewer })));
const HelpSupport = lazy(() => import('@/app/components/HelpSupport').then(m => ({ default: m.HelpSupport })));
const TermsPrivacy = lazy(() => import('@/app/components/TermsPrivacy').then(m => ({ default: m.TermsPrivacy })));
const PrivacyPolicy = lazy(() => import('@/app/components/PrivacyPolicy').then(m => ({ default: m.default })));
const TermsOfService = lazy(() => import('@/app/components/TermsOfService').then(m => ({ default: m.default })));

// Global loading fallback for Suspense
const GlobalLoader = () => (
  <div className="flex h-screen w-full items-center justify-center bg-background text-foreground">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);
import { AuthProvider, useAuth } from '@/app/context/AuthContext';
import { RequireAuth, PublicOnly, RequireAdmin } from '@/app/cards/RouteGuards';

/** Swipe-to-dismiss offline/online status banner */
function OfflineBanner({ isOffline, showBackOnline, isAdminRoute }: { isOffline: boolean; showBackOnline: boolean; isAdminRoute: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  // Reset dismissed state when connectivity status changes
  useEffect(() => { setDismissed(false); }, [isOffline, showBackOnline]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    // Swipe up (dy < -40) or horizontal (|dx| > 80) to dismiss
    if (dy < -40 || Math.abs(dx) > 80) {
      setDismissed(true);
    }
    touchStartRef.current = null;
  }, []);

  if (dismissed || ((!isOffline && !showBackOnline) || isAdminRoute)) return null;

  return (
    <div className="fixed top-4 left-0 right-0 z-[70] px-4 pointer-events-none">
      <div
        ref={bannerRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`w-full max-w-xl mx-auto rounded-2xl border px-4 py-3 shadow-lg pointer-events-auto transition-all duration-300 ${
          isOffline
            ? 'bg-card border-border text-foreground'
            : 'bg-green-600 text-white border-green-500'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">
              {isOffline ? "You're offline" : 'Back online'}
            </p>
            <p className={`text-xs ${isOffline ? 'text-secondary' : 'text-white/80'}`}>
              {isOffline ? 'Swipe to dismiss. Downloads are available.' : 'Your connection is restored.'}
            </p>
          </div>
          <button
            onClick={() => setDismissed(true)}
            className={`p-1.5 rounded-full transition-colors ${isOffline ? 'hover:bg-foreground/10 text-secondary' : 'hover:bg-white/20 text-white/70'}`}
            aria-label="Dismiss"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}


function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('paperstack_theme') === 'dark';
  });
  const { user, isAdmin, loading: authLoading, userProfile, logout } = useAuth();
  const { trackPageView } = useAnalytics();
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  // Admin workspace preference is only valid if the user is verified as an active admin
  const adminPersisted = Boolean(!authLoading && user && isAdmin && localStorage.getItem('paperstack_admin_mode') === 'true');

  // Track page views on route change
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  // Preload core student tabs and routes so navigating between tabs feels instant
  useEffect(() => {
    if (!user || adminPersisted) return;
    const prefetch = window.requestIdleCallback || ((callback: IdleRequestCallback) => window.setTimeout(callback, 100));
    const cancelPrefetch = window.cancelIdleCallback || window.clearTimeout;
    const handle = prefetch(() => {
      void import('@/app/components/Home');
      void import('@/app/components/Explore');
      void import('@/app/components/Library');
      void import('@/app/components/Profile');
      void import('@/app/components/Timetable');
      void import('@/app/components/PastQuestions');
      void import('@/app/components/AcademicCalculator');
      void import('@/app/components/RepeatedQuestions');
      void import('@/app/components/CoursePapers');
      void import('@/app/components/PremiumPlans');
      void import('@/app/components/PastQuestionsViewer');
      void import('@/app/components/HelpSupport');
    });

    return () => cancelPrefetch(handle as any);
  }, [user, adminPersisted]);

  // Offline detection and auto-redirect
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [showBackOnline, setShowBackOnline] = useState(false);
  const [hasBeenOffline, setHasBeenOffline] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      if (hasBeenOffline) {
        setShowBackOnline(true);
        window.setTimeout(() => setShowBackOnline(false), 3000);
      }
    };
    const handleOffline = () => {
      setHasBeenOffline(true);
      setShowBackOnline(false);
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [hasBeenOffline]);

  useEffect(() => {
    if (isOffline && user && !adminPersisted && !authLoading) {
       const allowedOfflineRoutes = ['/library', '/view-paper', '/profile'];
       const isAllowed = allowedOfflineRoutes.some(route => location.pathname.startsWith(route));
       if (!isAllowed) {
          navigate('/library', { replace: true });
       }
    }
  }, [isOffline, user, adminPersisted, authLoading, location.pathname, navigate]);

  // If authenticated admin has persisted admin workspace preference and is not on an admin route, redirect.
  // Non-admins never redirect to admin routes and clean up any lingering local storage markers.
  useEffect(() => {
    if (!authLoading) {
      if (!isAdmin && localStorage.getItem('paperstack_admin_mode')) {
        localStorage.removeItem('paperstack_admin_mode');
      }
      if (isAdmin && adminPersisted && !location.pathname.startsWith('/admin')) {
        navigate('/admin/dashboard', { replace: true });
      }
    }
  }, [authLoading, isAdmin, adminPersisted, location.pathname, navigate]);

  // Theme management
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const handleToggleDarkMode = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    localStorage.setItem('paperstack_theme', next ? 'dark' : 'light');
  };

  // Navigation Handlers
  const handleSplashComplete = () => navigate('/welcome');
  const handleSignInStart = () => navigate('/signin');
  const handleSignUpStart = () => navigate('/signup');
  const handleAuthComplete = () => {
    if (isAdmin) {
      navigate('/admin/dashboard', { replace: true });
    } else {
      navigate('/home');
    }
  };

  const handleBackToWelcome = () => navigate('/welcome');
  const handleNotifications = () => navigate('/notifications');
  const handleBackFromNotifications = () => navigate('/home');

  const handleExplore = (department?: string) => {
    navigate('/explore', { state: { department } });
  };

  const handleViewPastQuestions = (courseCode?: string, selectedLevel?: string | null, departmentId?: string) => {
    navigate('/past-questions', { state: { courseCode, selectedLevel, departmentId } });
  };

  const handleBackFromPastQuestions = () => {
    if (window.history.length > 2) navigate(-1);
    else navigate('/explore');
  };

  const handleTabChange = (tab: string) => {
    if (tab === 'home') navigate('/home');
    else navigate(`/${tab}`);
  };

  const handleSignOut = () => {
    setSignOutError('');
    setShowSignOutDialog(true);
  };

  const confirmSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError('');
    try {
      await logout();
      localStorage.removeItem('paperstack_admin_mode');
      localStorage.removeItem('paperstack_is_admin');
      setShowSignOutDialog(false);
      navigate('/welcome', { replace: true });
    } catch (error) {
      console.error('Sign out failed:', error);
      setSignOutError('Could not sign you out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };

  // Determine active tab based on path
  const getActiveTab = () => {
    const path = location.pathname;
    if (path === '/' || path === '/home') return 'home';
    if (path.startsWith('/explore')) return 'explore';
    if (path.startsWith('/past-questions')) return 'explore';
    if (path.startsWith('/course/')) return 'explore';
    if (path.startsWith('/library')) return 'library';
    if (path.startsWith('/profile')) return 'profile';
    return 'home';
  };

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isLandingRoute = location.pathname === '/';
  const isFullWidthRoute = isAdminRoute || isLandingRoute;
  const needsAcademicProfile = !userProfile?.departmentId || userProfile.departmentId === 'General' || !userProfile?.level;
  const hasAdminPreference = localStorage.getItem('paperstack_admin_mode') === 'true';
  const showBottomNav = (!isAdminRoute && (!authLoading || !hasAdminPreference)) &&
    (['/home', '/explore', '/library', '/profile', '/past-questions'].includes(location.pathname)
    || location.pathname.startsWith('/course/'));

  if (authLoading && hasAdminPreference && !isAdminRoute) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0F1115] text-[#4F46E5]">
        <GlobalLoader />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-[Inter,system-ui,sans-serif]">
      <SEO />
      <div className={`${isFullWidthRoute ? 'w-full' : 'w-full max-w-xl mx-auto'} bg-background min-h-screen relative`}>
        <Suspense fallback={<GlobalLoader />}>
          <Routes location={location}>
            {/* Admin Routes - NOT Gated */}
            <Route path="/admin" element={<AdminLogin onComplete={() => navigate('/admin/dashboard')} />} />
            <Route element={<RequireAdmin />}>
              <Route path="/admin/dashboard/*" element={<AdminContainer onLogout={handleSignOut} isDarkMode={isDarkMode} onToggleDarkMode={handleToggleDarkMode} />} />
            </Route>

            {/* User Routes - Gated by MaintenanceGate */}
            <Route element={<MaintenanceGate><Outlet /></MaintenanceGate>}>
              {/* Public Routes */}
              <Route element={<PublicOnly />}>
                <Route path="/" element={<Landing />} />
                <Route path="/welcome" element={<Welcome onSignIn={handleSignInStart} onSignUp={handleSignUpStart} />} />
                <Route path="/signin" element={<SignIn onBack={handleBackToWelcome} onSignUp={handleSignUpStart} onComplete={handleAuthComplete} />} />
                <Route path="/signup" element={<SignUp onBack={handleBackToWelcome} onSignIn={handleSignInStart} onComplete={handleAuthComplete} />} />
              </Route>

              {/* Shared Legal Pages */}
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/tos" element={<TermsOfService />} />
              <Route path="/terms" element={<TermsPrivacy />} />

              {/* Splash/Index */}
              <Route path="/splash" element={<Splash onComplete={handleSplashComplete} />} />

              {/* Protected User Routes */}
              <Route element={<RequireAuth />}>
                <Route path="/home" element={<Home userName={userProfile?.name || user?.displayName || 'Student'} onNotifications={handleNotifications} onExplore={handleExplore} />} />
                <Route path="/explore" element={<Explore selectedDepartment={location.state?.department} onViewPastQuestions={handleViewPastQuestions} />} />
                <Route path="/library" element={<Library />} />
                <Route path="/profile" element={<Profile userName={userProfile?.name || user?.displayName || 'Student'} isDarkMode={isDarkMode} onToggleDarkMode={handleToggleDarkMode} onSignOut={handleSignOut} />} />
                <Route path="/notifications" element={<Notifications onBack={handleBackFromNotifications} />} />

                {/* Feature Routes */}
                <Route path="/past-questions" element={<PastQuestions onBack={handleBackFromPastQuestions} courseCode={location.state?.courseCode} selectedLevel={location.state?.selectedLevel} departmentId={location.state?.departmentId} />} />
                <Route path="/course/:courseId/papers" element={<CoursePapers />} />
                <Route path="/view-paper/:paperId" element={<PastQuestionsViewer onBack={() => navigate(-1)} />} />
                <Route path="/timetable" element={<Timetable onBack={() => navigate(-1)} />} />
                <Route path="/premium" element={<PremiumPlans />} />
                <Route path="/payment/callback" element={<PaymentCallback />} />
                <Route path="/repeated-questions" element={<RepeatedQuestions />} />
                <Route path="/academic" element={<AcademicCalculator />} />
                <Route path="/calculator" element={<AcademicCalculator />} />
                <Route path="/help" element={<HelpSupport />} />
              </Route>

              {/* Errors */}
              <Route path="/403" element={<Forbidden />} />
              <Route path="*" element={<Navigate to="/splash" />} />
            </Route>
          </Routes>
        </Suspense>

        {showBottomNav && (
          <BottomNav activeTab={getActiveTab()} onTabChange={handleTabChange} />
        )}

        <AlertDialog
          open={showSignOutDialog}
          onOpenChange={open => {
            if (!signingOut) setShowSignOutDialog(open);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out of PaperStack?</AlertDialogTitle>
              <AlertDialogDescription>
                You’ll need to sign in again to access your account.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {signOutError && <p className="text-sm text-destructive" role="alert">{signOutError}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
              <button
                type="button"
                onClick={() => void confirmSignOut()}
                disabled={signingOut}
                className="inline-flex items-center justify-center rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <OnboardingTour enabled={!!user && showBottomNav && !isAdminRoute && !authLoading && needsAcademicProfile} />

        <EngagementPrompts enabled={!!user && !isAdminRoute && !authLoading} />

        <AppUpdateBanner />
        <OfflineBanner isOffline={isOffline} showBackOnline={showBackOnline} isAdminRoute={isAdminRoute} />
        <Toaster richColors position="top-center" closeButton />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
