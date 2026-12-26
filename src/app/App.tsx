import {currentPolicy} from '@/lib/currentSchool';
import { CampusBoundary } from './CampusBoundary';
import { AdultEligibilityGate } from './components/AdultEligibilityGate';
import { Routes, Route, useNavigate, useLocation, Navigate, Outlet } from 'react-router-dom';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { PaperStackLoader } from '@/app/components/PaperStackMark';
import { Splash } from '@/app/components/Splash';
import { BottomNav } from '@/app/components/BottomNav';
import { EngagementPrompts } from '@/app/components/EngagementPrompts';
import { RatePromptHost } from '@/app/components/RatePrompt';
import { LOG_OUT_BODY, LOG_OUT_BUSY, LOG_OUT_ERROR, LOG_OUT_LABEL, LOG_OUT_TITLE } from '@/copy/logout';
import { OnboardingTour } from '@/app/components/OnboardingTour';
import { Forbidden } from '@/app/components/Forbidden';
import { MaintenanceGate } from '@/app/components/MaintenanceGate';
import { SEO } from '@/app/components/SEO';
import { AppUpdateToast, ConnectivityToasts } from '@/app/components/StatusToasts';
import { ToastHost, toast } from '@/lib/toast';
import { useAnalytics } from '@/app/hooks/useAnalytics';
import { claimReferral } from '@/lib/growthClient';
import { onboardingComplete, rememberReferralCode } from '@/lib/growth';
import { isAdminHostname, isPublicProductionHost } from '@/lib/adminHost';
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
const AcademicSetup = lazy(() => import('@/app/components/AcademicSetup').then(m => ({ default: m.AcademicSetup })));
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
const PremiumPlans = lazy(() => import('@/native/PremiumPlansEntry').then(m => ({ default: m.PremiumPlans })));
const PaymentCallback = lazy(() => import('@/app/components/PaymentCallback').then(m => ({ default: m.PaymentCallback })));
const GiftRedeem = lazy(() => import('@/app/components/GiftRedeem').then(m => ({ default: m.GiftRedeem })));
const AdminLogin = lazy(() => import('@/app/components/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminPreview = import.meta.env.DEV
  ? lazy(() => import('@/app/components/admin/AdminPreview').then(m => ({ default: m.AdminPreview })))
  : null;
const AdminContainer = lazy(() => import('@/app/components/admin/AdminContainer').then(m => ({ default: m.AdminContainer })));
const PastQuestionsViewer = lazy(() => import('@/app/components/PastQuestionsViewer').then(m => ({ default: m.PastQuestionsViewer })));
const HelpSupport = lazy(() => import('@/app/components/HelpSupport').then(m => ({ default: m.HelpSupport })));
const PrivacyPolicy = lazy(() => import('@/app/components/PrivacyPolicy').then(m => ({ default: m.default })));
const TermsOfService = lazy(() => import('@/app/components/TermsOfService').then(m => ({ default: m.default })));
const CopyrightPolicy = lazy(() => import('@/app/components/CopyrightPolicy').then(m => ({ default: m.default })));
const JoinTheTeam = lazy(() => import('@/app/components/JoinTheTeam'));
const RefundPolicy = lazy(() => import('@/app/components/RefundPolicy').then(m => ({ default: m.default })));
const AiPreviewPage = lazy(() => import('@/features/ai/AiPreviewPage'));
const StackyScreen = lazy(() => import('@/features/ai/StackyScreen').then(m => ({ default: m.StackyScreen })));
const StudyCardPage = lazy(() => import('@/features/study-card/StudyCardPage').then(m => ({ default: m.StudyCardPage })));

// Global loading fallback for Suspense
const GlobalLoader = () => (
  <div className="flex h-screen w-full items-center justify-center bg-background text-foreground">
    <PaperStackLoader />
  </div>
);
import { AuthProvider, useAuth } from '@/app/context/AuthContext';
import { RequireAuth, PublicOnly, RequireAdmin } from '@/app/cards/RouteGuards';
import { revealAppShell } from '@/lib/authHint';
import { lightHaptic } from '@/lib/haptics';
import { useStudyDay } from '@/features/study-card/trackStudy';
import { isNativeApp } from '@/native/platform';
import { NativeHost } from '@/native/NativeHost';
import { useNativeScrollRestoration } from '@/native/useNativeScrollRestoration';

function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  useNativeScrollRestoration();
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const stored = localStorage.getItem('paperstack_theme');
    return stored ? stored === 'dark' : isNativeApp() && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const { user, isAdmin, loading: authLoading, userProfile, logout, ageStatus } = useAuth();
  const ageEligible = ageStatus === 'adult' || isAdmin;
  useStudyDay(ageEligible ? user?.uid : undefined);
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
    if (!user || !ageEligible || adminPersisted) return;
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
      void import('@/native/PremiumPlansEntry');
      void import('@/app/components/HelpSupport');
    });

    return () => cancelPrefetch(handle as any);
  }, [user, ageEligible, adminPersisted]);

  // Prefer the native reachability bridge when already initialized.
  const [isOffline, setIsOffline] = useState(() => {
    const network = document.documentElement.dataset.psNetwork;
    return network ? network === 'offline' : !navigator.onLine;
  });
  const [showBackOnline, setShowBackOnline] = useState(false);
  const hasBeenOffline = useRef(isOffline);

  useEffect(() => {
    let timer: ReturnType<typeof window.setTimeout> | undefined;
    const handleOnline = () => {
      setIsOffline(false);
      if (hasBeenOffline.current) {
        hasBeenOffline.current = false;
        setShowBackOnline(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setShowBackOnline(false), 3000);
      }
    };
    const handleOffline = () => {
      hasBeenOffline.current = true;
      window.clearTimeout(timer);
      setShowBackOnline(false);
      setIsOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    // In the store shell, temporary signal loss must not tear down an unsaved form or chat.
    if (!isNativeApp() && isOffline && user && ageEligible && !adminPersisted && !authLoading) {
       const allowedOfflineRoutes = ['/library', '/view-paper', '/profile', '/ai-preview', '/stacky'];
       const isAllowed = allowedOfflineRoutes.some(route => location.pathname.startsWith(route));
       if (!isAllowed) {
          navigate('/library', { replace: true });
       }
    }
  }, [isOffline, user, ageEligible, adminPersisted, authLoading, location.pathname, navigate]);

  const reviewingPaper = isAdmin && location.pathname.startsWith('/view-paper/') &&
    new URLSearchParams(location.search).has('reportSchool');
  // If authenticated admin has persisted admin workspace preference and is not on an admin route, redirect.
  // Non-admins never redirect to admin routes and clean up any lingering local storage markers.
  useEffect(() => {
    if (!isAdminHostname() || reviewingPaper) return;
    if (location.pathname === '/admin' || location.pathname.startsWith('/admin/')) return;
    navigate('/admin', { replace: true });
  }, [location.pathname, navigate, reviewingPaper]);

  useEffect(() => {
    if (!authLoading) {
      if (!isAdmin && localStorage.getItem('paperstack_admin_mode')) {
        localStorage.removeItem('paperstack_admin_mode');
      }
      if (isAdmin && adminPersisted && !reviewingPaper && !isPublicProductionHost() && !location.pathname.startsWith('/admin') && location.pathname !== '/ai-preview') {
        navigate('/admin/dashboard', { replace: true });
      }
    }
  }, [authLoading, isAdmin, adminPersisted, location.pathname, navigate, reviewingPaper]);

  // Theme management
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    if (!isNativeApp()) return;
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const followSystem = () => {
      if (!localStorage.getItem('paperstack_theme')) setIsDarkMode(scheme.matches);
    };
    scheme.addEventListener('change', followSystem);
    return () => scheme.removeEventListener('change', followSystem);
  }, []);

  const handleToggleDarkMode = () => {
    const next = !isDarkMode;
    lightHaptic();
    setIsDarkMode(next);
    localStorage.setItem('paperstack_theme', next ? 'dark' : 'light');
  };

  // Navigation Handlers
  useEffect(() => {
    rememberReferralCode(new URLSearchParams(location.search).get('ref'));
  }, [location.search]);

  const skipBootSplash = ['/signin', '/signup', '/welcome', '/setup', '/privacy', '/tos', '/terms', '/copyright', '/join-the-team', '/refunds', '/payment/callback', '/payment/gift', '/ai-preview'].includes(location.pathname)
    || location.pathname.startsWith('/gift/');
  const [bootSplashDone, setBootSplashDone] = useState(skipBootSplash);
  // Drop the pre-paint landing conceal once the app shell has committed.
  useLayoutEffect(() => {
    revealAppShell();
    document.documentElement.classList.remove('ps-launch-pending');
  }, []);
  const handleSplashComplete = () => setBootSplashDone(true);
  const handleSignInStart = () => navigate('/signin', { replace: true, state: { authFrom: 'register' } });
  const handleSignUpStart = () => navigate('/signup', { replace: true, state: { authFrom: 'login' } });
  const handleAuthComplete = () => {
    const giftCode = sessionStorage.getItem('paperstack_gift');
    if (giftCode && /^[a-hjkmnp-z2-9]{10}$/.test(giftCode)) {
      sessionStorage.removeItem('paperstack_gift');
      navigate(`/gift/${giftCode}`, { replace: true });
      return;
    }
    if (isAdmin && !isPublicProductionHost()) {
      navigate('/admin/dashboard', { replace: true });
    } else {
      navigate('/home');
    }
  };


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
    const target = `/${tab}`;
    if (location.pathname === target) return;
    lightHaptic();
    navigate(target);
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
      console.error('Log out failed:', error);
      setSignOutError(LOG_OUT_ERROR);
      toast.error(LOG_OUT_ERROR);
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
    if (path.startsWith('/stacky')) return 'stacky';
    if (path.startsWith('/library')) return 'library';
    if (path.startsWith('/profile')) return 'profile';
    return 'home';
  };

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isLandingRoute = location.pathname === '/';
  const isFullWidthRoute = isAdminRoute || isLandingRoute;
  const needsAcademicProfile = !userProfile?.departmentId?.trim() || userProfile.departmentId.trim().toLowerCase()==='general' || !userProfile?.level;
  const existingAccount=!!user && Date.now()-Date.parse(user.metadata.creationTime||'')>86400000;
  const eligible=ageEligible && !!user?.emailVerified && !!userProfile?.referredByCode && onboardingComplete(userProfile);
  useEffect(()=>{
    if(!eligible||!user||isAdmin||isOffline||authLoading)return
    const key='paperstack.claim.'+user.uid
    if(sessionStorage.getItem(key))return
    let active=true
    let timer:ReturnType<typeof setTimeout>
    async function check(attempt:number){
      try{
        if(await claimReferral(await user!.getIdToken())){
          sessionStorage.setItem(key,'done')
          return
        }
      }catch{ /* Retry transient errors after setup or when the connection recovers. */ }
      if(active&&attempt<2)timer=setTimeout(()=>check(attempt+1),attempt===0?5000:30000)
    }
    void check(0)
    return ()=>{active=false;clearTimeout(timer)}
  },[eligible,user,isAdmin,isOffline,authLoading,userProfile?.departmentId,userProfile?.level]);
  const [skippedUid, setSkippedUid] = useState<string>();
  useEffect(() => { if (!user) setSkippedUid(undefined); }, [user]);
  const startSetup = ageEligible && !!user && !!userProfile && needsAcademicProfile && !isAdmin && !isOffline && skippedUid !== user.uid;
  const promptProfile=startSetup && existingAccount && (!userProfile?.requiresEmailVerification || user?.emailVerified) && ['/home','/library','/explore','/profile'].includes(location.pathname)
  const inSetup = location.pathname === '/setup' || (location.pathname === '/home' && startSetup && !existingAccount);
  const hasAdminPreference = localStorage.getItem('paperstack_admin_mode') === 'true';
  const showBottomNav = ageEligible && !inSetup && (!isAdminRoute && (!authLoading || !hasAdminPreference)) &&
    (['/home', '/explore', '/library', '/profile', '/past-questions', '/stacky'].includes(location.pathname)
    || location.pathname.startsWith('/course/'));

  const isAiPreview = location.pathname === '/ai-preview';
  // Resolve the session before choosing a single intro. Signed-out users get
  // the same animation directly in the form, with no second splash on redirect.
  const showBootSplash = !bootSplashDone && !skipBootSplash &&
    (!!user || isAdminRoute);
  // Keep the two forms ready so switching modes doesn't interrupt the waves.
  useEffect(() => {
    if (['/signin', '/signup', '/welcome', '/splash'].includes(location.pathname)) {
      void import('@/app/components/SignIn');
      void import('@/app/components/SignUp');
    }
  }, [location.pathname]);

  if (authLoading && hasAdminPreference && !isAdminRoute && !isAiPreview) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0F1115] text-[#4F46E5]">
        <GlobalLoader />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-[Inter,system-ui,sans-serif]">
      <SEO />
      {showBootSplash && (
        <Splash ready={!authLoading} onComplete={handleSplashComplete} />
      )}
      <div className={`${isFullWidthRoute ? 'w-full' : 'w-full max-w-xl mx-auto'} bg-background min-h-screen relative`}>
        <Suspense fallback={<GlobalLoader />}>
          <Routes location={location}>
            <Route path="/ai-preview" element={<AiPreviewPage />} />
            {isPublicProductionHost() ? (
              <>
                <Route path="/admin" element={<Navigate to="/" replace />} />
                <Route path="/admin/*" element={<Navigate to="/" replace />} />
              </>
            ) : (
              <>
                {AdminPreview && <Route path="/admin/preview" element={<AdminPreview />} />}
                <Route path="/admin" element={<AdminLogin onComplete={() => navigate('/admin/dashboard')} />} />
                <Route element={<RequireAdmin />}>
                  <Route path="/admin/dashboard/*" element={<AdminContainer onLogout={handleSignOut} isDarkMode={isDarkMode} onToggleDarkMode={handleToggleDarkMode} />} />
                </Route>
              </>
            )}

            {/* User Routes - Gated by MaintenanceGate */}
            <Route element={<MaintenanceGate><Outlet /></MaintenanceGate>}>
              {/* Public Routes */}
              <Route element={<PublicOnly />}>
                <Route path="/" element={isAdminHostname() ? <Navigate to="/admin" replace /> : isNativeApp() ? <Navigate to="/splash" replace /> : <Landing />} />
                <Route path="/welcome" element={<Navigate to={'/signin' + location.search} replace />} />
                <Route path="/signin" element={<SignIn onSignUp={handleSignUpStart} onComplete={handleAuthComplete} />} />
                <Route path="/signup" element={<SignUp onSignIn={handleSignInStart} onComplete={handleAuthComplete} />} />
              </Route>

              {/* Shared Legal Pages */}
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/tos" element={<Navigate to="/terms" replace />} />
              <Route path="/copyright" element={<CopyrightPolicy />} />
              <Route path="/join-the-team" element={<JoinTheTeam />} />
              <Route path="/refunds" element={<RefundPolicy />} />

              {/* Splash/Index */}
              <Route path="/splash" element={authLoading ? <GlobalLoader /> : <Navigate to={user ? '/home' : '/signin' + location.search} replace />} />

              {/* Protected User Routes */}
                <Route path="/payment/callback" element={<PaymentCallback />} />
                <Route path="/payment/gift" element={<PaymentCallback gift />} />
                <Route path="/gift/:code" element={<GiftRedeem />} />

                <Route element={<RequireAuth />}>
                <Route path="/setup" element={<AcademicSetup onSkip={() => setSkippedUid(user?.uid)} />} />
                <Route path="/home" element={startSetup && !existingAccount ? <Navigate to="/setup" replace /> : <Home userName={userProfile?.name || user?.displayName || 'Student'} onNotifications={handleNotifications} onExplore={handleExplore} />} />
                <Route path="/explore" element={<Explore selectedDepartment={location.state?.department} onViewPastQuestions={handleViewPastQuestions} />} />
                <Route path="/library" element={<Library />} />
                <Route path="/profile" element={<Profile userName={userProfile?.name || user?.displayName || 'Student'} isDarkMode={isDarkMode} onToggleDarkMode={handleToggleDarkMode} onSignOut={handleSignOut} />} />
                <Route path="/stacky" element={<StackyScreen studentName={userProfile?.name || user?.displayName || ''} isPro={Boolean(userProfile?.isPremium)} />} />
                <Route path="/notifications" element={<Notifications onBack={handleBackFromNotifications} />} />

                {/* Feature Routes */}
                <Route path="/past-questions" element={<PastQuestions onBack={handleBackFromPastQuestions} courseCode={location.state?.courseCode} selectedLevel={location.state?.selectedLevel} departmentId={location.state?.departmentId} />} />
                <Route path="/course/:courseId/papers" element={<CoursePapers />} />
                <Route path="/view-paper/:paperId" element={<PastQuestionsViewer onBack={() => navigate(-1)} />} />
                <Route path="/timetable" element={<Timetable onBack={() => navigate(-1)} />} />
                <Route path="/premium" element={<PremiumPlans />} />
                <Route path="/repeated-questions" element={currentPolicy()?.repeated===false?<Navigate replace to="/explore"/>:<RepeatedQuestions />} />
                <Route path="/academic" element={<AcademicCalculator />} />
                <Route path="/calculator" element={<AcademicCalculator />} />
                <Route path="/help" element={<HelpSupport />} />
                <Route path="/study-card" element={<StudyCardPage />} />
              </Route>

              {/* Errors */}
              <Route path="/403" element={<Forbidden />} />
              <Route path="*" element={<Navigate to="/splash" />} />
            </Route>
          </Routes>
        </Suspense>

        {showBottomNav && (
          <BottomNav activeTab={getActiveTab()} onTabChange={handleTabChange} isPro={Boolean(userProfile?.isPremium)} />
        )}

        <AlertDialog
          open={showSignOutDialog}
          onOpenChange={open => {
            if (!signingOut) setShowSignOutDialog(open);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{LOG_OUT_TITLE}</AlertDialogTitle>
              <AlertDialogDescription>
                {LOG_OUT_BODY}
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
                {signingOut ? LOG_OUT_BUSY : LOG_OUT_LABEL}
              </button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {promptProfile && !showBootSplash && <Suspense fallback={null}><AcademicSetup prompt onSkip={()=>setSkippedUid(user?.uid)}/></Suspense>}
        <OnboardingTour enabled={!promptProfile && !!user && showBottomNav && !isAdminRoute && !authLoading && needsAcademicProfile && skippedUid !== user?.uid} />

        <EngagementPrompts enabled={ageEligible && !inSetup && !!user && !isAdminRoute && !authLoading} />
        {ageEligible && <RatePromptHost />}

        <ToastHost />
        <AppUpdateToast />
        <ConnectivityToasts
          isOffline={isOffline}
          showBackOnline={showBackOnline}
          enabled={!isAdminRoute}
          onOpenLibrary={isNativeApp() && user ? () => navigate('/library') : undefined}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      {/* Hide the native launch splash even if auth or school loading fails. */}
      <NativeHost />
      <AdultEligibilityGate><CampusBoundary fallback={<GlobalLoader />}><AppContent /></CampusBoundary></AdultEligibilityGate>
    </AuthProvider>
  );
}
