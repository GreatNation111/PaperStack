import { useState, useCallback, useEffect } from 'react';
import { Building2, BookOpen, Users, Flag, ArrowUpRight, Bell, HelpCircle, RefreshCw, Database, Loader2, CheckCircle, AlertCircle, Shield, Smartphone, Calculator, Target, FileUp, Award } from 'lucide-react';
import { collection, getCountFromServer, getDocs } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { seedDatabase } from '@/utils/seed';
import { CountUp } from '@/app/components/CountUp';
import { LiftableStatCard } from './LiftableStatCard';
import { AdminActivityCard } from './AdminActivityCard';
import { userFacingError } from '@/utils/userFacingError';

interface AdminDashboardProps {
  onNavigate: (page: string) => void;
}

interface AcademicUsageSummary {
  uniqueActiveUsers: number;
  totalInteractions: number;
  cgpaCalculator: { uniqueUsers: number; totalUses: number };
  semesterGpaCalculator: { uniqueUsers: number; totalUses: number };
  resultImport: { uniqueUsers: number; totalUses: number };
  targetPlanner: { uniqueUsers: number; totalUses: number };
  academicSpace: { uniqueUsers: number; totalViews: number };
  savedRecordsUsers: number;
}

interface UserMetrics {
  authenticationAccounts: number;
  studentAccounts: number;
  administratorAccounts: number;
  firestoreProfiles: number;
  authenticationAccountsWithoutProfiles: number;
  newAccounts: { today: number; thisWeek: number; thisMonth: number };
  signedInLast30Days: number;
  notificationMetrics: {
    pushSettingsEnabled: number;
    profilesWithStoredTokens: number;
    distinctStoredTokens: number;
    pushCandidateProfiles: number;
    browserPermission: number | null;
    verifiedValidTokens: number | null;
  };
  presence: {
    online: number | null;
    recentlyActive: number | null;
    configured: boolean;
    error: string | null;
  };
  pwaInstallations: {
    uniqueUsers: number;
    totalRecorded: number;
    confirmed: number;
    detected: number;
  };
  academicMetrics?: AcademicUsageSummary;
}


// ─── Elevated Stat Card ───────────────────────────────────────────────────────
interface StatCardProps {
  label: string;
  value: string;
  icon: React.ElementType;
  color: string;
  description?: string;
}

function StatCardSkeleton() {
  return (
    <div aria-hidden="true" className="bg-card border border-border rounded-[2.5rem] p-8 w-full animate-pulse">
      <div className="w-14 h-14 rounded-2xl bg-muted mb-8" />
      <div className="h-10 w-24 rounded-lg bg-muted mb-2" />
      <div className="h-3 w-32 rounded bg-muted opacity-70" />
      <div className="h-3 w-40 rounded bg-muted opacity-50 mt-3" />
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color, description }: StatCardProps) {
  return (
    <LiftableStatCard
      onClick={() => {}}
      className="bg-card border border-border rounded-[2.5rem] p-8 hover:border-primary/20 transition-colors group overflow-hidden w-full text-left"
    >
      <div className="flex items-center gap-4 mb-8">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform duration-500"
          style={{
            backgroundColor: color.startsWith('var') ? 'var(--primary-foreground)' : `${color}15`,
            border: `1px solid ${color.startsWith('var') ? 'var(--border)' : `${color}30`}`,
          }}
        >
          <Icon
            className="w-7 h-7"
            style={{ color: color.startsWith('var') ? 'var(--primary)' : color }}
            strokeWidth={2}
          />
        </div>
      </div>
      <div>
        <div className="text-4xl font-black text-foreground tracking-tight mb-1">
          {/^\d[\d,]*$/.test(value) ? <CountUp value={Number(value.replace(/,/g, ''))} /> : value}
        </div>
        <div className="text-[10px] font-black text-secondary uppercase tracking-[0.2em] opacity-40">{label}</div>
        {description && <div className="mt-2 text-xs leading-relaxed text-secondary">{description}</div>}
      </div>
    </LiftableStatCard>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const [counts, setCounts] = useState({
    users: 0,
    departments: 0,
    courses: 0,
    contributors: 0,
    requests: 0,
    notifications: 0
  });
  const [refreshing, setRefreshing] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedStatus, setSeedStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [userMetrics, setUserMetrics] = useState<UserMetrics | null>(null);
  const [academicUsage, setAcademicUsage] = useState<AcademicUsageSummary>({
    uniqueActiveUsers: 0,
    totalInteractions: 0,
    cgpaCalculator: { uniqueUsers: 0, totalUses: 0 },
    semesterGpaCalculator: { uniqueUsers: 0, totalUses: 0 },
    resultImport: { uniqueUsers: 0, totalUses: 0 },
    targetPlanner: { uniqueUsers: 0, totalUses: 0 },
    academicSpace: { uniqueUsers: 0, totalViews: 0 },
    savedRecordsUsers: 0,
  });
  const [communityStats, setCommunityStats] = useState({
    totalExposed: 0,
    totalClicked: 0,
    totalDismissed: 0,
    bannerClicks: 0,
    profileClicks: 0,
    conversionRate: '0%',
  });
  const [userMetricsError, setUserMetricsError] = useState('');

  const fetchCounts = useCallback(async () => {
    setRefreshing(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Administrator sign-in is required to load user metrics.');
      const [depts, courses, contribs, requests, notifs, academicSnap, communitySnap, metricsResponse] = await Promise.all([
        getCountFromServer(collection(db, 'departments')),
        getCountFromServer(collection(db, 'courses')),
        getCountFromServer(collection(db, 'contributors')),
        getDocs(collection(db, 'feature_interest')),
        getCountFromServer(collection(db, 'notifications')),
        getDocs(collection(db, 'academic_feature_usage')).catch(() => null),
        getDocs(collection(db, 'community_invite_analytics')).catch(() => null),
        fetch('/api/admin-user-metrics', {
          headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
        }),
      ]);
      const metricsResult = await metricsResponse.json().catch(() => ({}));
      if (!metricsResponse.ok) {
        throw new Error(metricsResult.error || 'Could not load account metrics.');
      }
      const metrics = metricsResult as UserMetrics;

      // Combine client-side Firestore snapshot with server-side metrics (which also includes academic_planner_usage & academic_records counts)
      if (metrics.academicMetrics) {
        setAcademicUsage(metrics.academicMetrics);
      } else if (academicSnap) {
        let cgpaUsers = 0, cgpaUses = 0;
        let semUsers = 0, semUses = 0;
        let impUsers = 0, impUses = 0;
        let planUsers = 0, planUses = 0;
        let spaceUsers = 0, spaceViews = 0;
        academicSnap.docs.forEach(docSnap => {
          const d = docSnap.data();
          const c = Number(d.cgpaCalculations) || 0;
          if (c > 0) { cgpaUsers++; cgpaUses += c; }
          const s = Number(d.semesterGpaCalculations) || 0;
          if (s > 0) { semUsers++; semUses += s; }
          const i = Number(d.resultImports) || 0;
          if (i > 0) { impUsers++; impUses += i; }
          const p = Number(d.targetPlannerRuns) || 0;
          if (p > 0) { planUsers++; planUses += p; }
          const a = Number(d.academicSpaceViews) || 0;
          if (a > 0) { spaceUsers++; spaceViews += a; }
        });
        setAcademicUsage({
          uniqueActiveUsers: academicSnap.size,
          totalInteractions: cgpaUses + semUses + impUses + planUses + spaceViews,
          cgpaCalculator: { uniqueUsers: cgpaUsers, totalUses: cgpaUses },
          semesterGpaCalculator: { uniqueUsers: semUsers, totalUses: semUses },
          resultImport: { uniqueUsers: impUsers, totalUses: impUses },
          targetPlanner: { uniqueUsers: planUsers, totalUses: planUses },
          academicSpace: { uniqueUsers: spaceUsers, totalViews: spaceViews },
          savedRecordsUsers: 0,
        });
      }
      if (communitySnap) {
        let exposed = 0;
        let clicked = 0;
        let dismissed = 0;
        let bClicks = 0;
        let pClicks = 0;
        communitySnap.docs.forEach(docSnap => {
          const d = docSnap.data();
          exposed++;
          if (d.clicked) clicked++;
          if (d.dismissed) dismissed++;
          if (d.bannerClicks) bClicks += Number(d.bannerClicks) || 0;
          if (d.profileClicks) pClicks += Number(d.profileClicks) || 0;
        });
        const rate = exposed > 0 ? `${((clicked / exposed) * 100).toFixed(1)}%` : '0%';
        setCommunityStats({
          totalExposed: exposed,
          totalClicked: clicked,
          totalDismissed: dismissed,
          bannerClicks: bClicks,
          profileClicks: pClicks,
          conversionRate: rate,
        });
      }
      const uniqueFeatureRequests = new Set(requests.docs.map(requestDoc => {
        const data = requestDoc.data();
        return `${data.feature || 'unknown'}:${data.userId || data.userEmail || requestDoc.id}`;
      }));
      setCounts({
        users: metrics.firestoreProfiles,
        departments: depts.data().count,
        courses: courses.data().count,
        contributors: contribs.data().count,
        requests: uniqueFeatureRequests.size,
        notifications: notifs.data().count,
      });
      setUserMetrics(metrics);
      setUserMetricsError('');
    } catch (err) {
      console.error('Error fetching dashboard counts:', err);
      setUserMetricsError(userFacingError(err, 'Could not load account metrics.'));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    const fetchPresence = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser || requestInFlight) return;
      requestInFlight = true;

      try {
        const response = await fetch('/api/admin-user-metrics?presenceOnly=1', {
          headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not refresh live presence.');
        if (active) {
          setUserMetrics(current => current ? { ...current, presence: result.presence } : current);
        }
      } catch (error) {
        console.error('Error refreshing live presence:', error);
        if (active) {
          setUserMetrics(current => current ? {
            ...current,
            presence: {
              ...current.presence,
              online: null,
              error: userFacingError(error, 'Could not refresh live presence.'),
            },
          } : current);
        }
      } finally {
        requestInFlight = false;
      }
    };

    void fetchPresence();
    const intervalId = window.setInterval(() => void fetchPresence(), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const stats = [
    { label: 'Student Accounts', value: userMetrics?.studentAccounts.toString() || '—', icon: Users, color: '#8B5CF6' },
    { label: 'Administrator Accounts', value: userMetrics?.administratorAccounts.toString() || '—', icon: Shield, color: '#6366F1' },
    { label: 'Firestore Profiles', value: userMetrics?.firestoreProfiles.toString() || '—', icon: Database, color: '#A78BFA' },
    {
      label: 'Accounts Active · Last 30 Days',
      value: userMetrics?.signedInLast30Days.toString() || '—',
      icon: Users,
      color: '#14B8A6',
      description: 'Unique accounts with a sign-in during the rolling 30 days ending today.',
    },
    {
      label: 'Online Now',
      value: !userMetrics
        ? '—'
        : userMetrics.presence.online?.toString()
          ?? (userMetrics.presence.configured ? 'Unavailable' : 'Not configured'),
      icon: Users,
      color: '#22C55E',
      description: !userMetrics
        ? 'Loading live presence status.'
        : userMetrics.presence.error
          || (userMetrics.presence.configured
            ? 'Unique signed-in users with an active Realtime Database connection. Refreshes every 30 seconds.'
            : 'Enable and configure Firebase Realtime Database to track active users.'),
    },
    {
      label: 'Push-Enabled Profiles with Tokens',
      value: userMetrics?.notificationMetrics.pushCandidateProfiles.toString() || '—',
      icon: Bell,
      color: '#F43F5E',
      description: 'Profiles opted in with a saved token; delivery permission and token validity are unverified.',
    },
    {
      label: 'Users with PWA Signals',
      value: userMetrics?.pwaInstallations.uniqueUsers.toString() || '—',
      icon: Smartphone,
      color: '#0EA5E9',
      description: 'Unique user accounts with at least one installation signal recorded.',
    },
    {
      label: 'PWA Installation Records',
      value: userMetrics?.pwaInstallations.totalRecorded.toString() || '—',
      icon: Smartphone,
      color: '#38BDF8',
      description: 'Individual browser-installation records; one user may have more than one.',
    },
    { label: 'Total Departments', value: counts.departments.toString(), icon: Building2, color: 'var(--primary)' },
    { label: 'Total Courses', value: counts.courses.toString(), icon: BookOpen, color: '#10B981' },
    { label: 'Active Contributors', value: counts.contributors.toString(), icon: Users, color: '#F59E0B' },
    { label: 'Feature Requests', value: counts.requests.toString(), icon: Flag, color: '#EC4899' },
    { label: 'Total Notifications', value: counts.notifications.toString(), icon: Bell, color: '#F43F5E' },
  ];

  const handleSeedDefaults = async () => {
    if (seeding) return;
    if (!window.confirm('Add missing default departments and sample records? Existing Firestore records will not be changed.')) return;

    setSeeding(true);
    setSeedStatus('idle');

    try {
      const result = await seedDatabase();
      setSeedStatus(result ? 'success' : 'error');
      if (result) {
        await fetchCounts();
        window.setTimeout(() => setSeedStatus('idle'), 2200);
      }
    } catch (error) {
      console.error('Error seeding defaults:', error);
      setSeedStatus('error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 space-y-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 bg-card border border-border p-10 rounded-[3rem] shadow-sm relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full -mr-32 -mt-32 blur-3xl group-hover:bg-primary/10 transition-colors duration-700" />
        <div className="relative z-10">
          <h1 className="text-4xl font-black text-foreground tracking-tight mb-2">Admin Dashboard</h1>
          <p className="text-secondary text-xs font-bold uppercase tracking-widest opacity-60 flex items-center gap-2">
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            System Live &amp; Operational
          </p>
        </div>
        <button
          onClick={fetchCounts}
          disabled={refreshing}
          className="relative z-10 w-12 h-12 rounded-2xl bg-muted/50 flex items-center justify-center hover:bg-primary/10 transition-all"
        >
          <RefreshCw className={`w-5 h-5 text-secondary ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} />
        </button>
      </div>

      <AdminActivityCard />

      {/* Stats Grid — press and hold a card to focus it */}
      <div>
        <p className="text-[10px] font-black text-secondary/40 uppercase tracking-[0.25em] mb-4 px-1">
          Press and hold a card to focus
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-6"
          aria-busy={refreshing && !userMetrics}
        >
          {refreshing && !userMetrics
            ? stats.map(stat => <StatCardSkeleton key={stat.label} />)
            : stats.map((stat) => (
              <StatCard
                key={stat.label}
                label={stat.label}
                value={stat.value}
                icon={stat.icon}
                color={stat.color}
                description={stat.description}
              />
            ))}
        </div>
        {userMetricsError && (
          <p className="mt-3 text-sm text-destructive" role="status">{userMetricsError}</p>
        )}
        {userMetrics && (
          <div className="mt-4 rounded-2xl border border-border bg-card p-5 text-sm text-secondary">
            <p>
              Push settings enabled: <strong>{userMetrics.notificationMetrics.pushSettingsEnabled}</strong>.
              Profiles with a saved token: <strong>{userMetrics.notificationMetrics.profilesWithStoredTokens}</strong>.
              Opted-in profiles with saved tokens: <strong>{userMetrics.notificationMetrics.pushCandidateProfiles}</strong>.
            </p>
            <p className="mt-2">
              Browser permission and token validity are not recorded per device, so eligible devices are not yet verifiable.
              Profile documents: <strong>{userMetrics.firestoreProfiles}</strong>; Authentication accounts without profiles: <strong>{userMetrics.authenticationAccountsWithoutProfiles}</strong>.
            </p>
            <p className="mt-2">
              PWA signals currently recorded: <strong>{userMetrics.pwaInstallations.confirmed}</strong> from the browser install event and{' '}
              <strong>{userMetrics.pwaInstallations.detected}</strong> from standalone-mode detection. These are collected going forward and do not count installs that have not yet reported a signal.
              {userMetrics.presence.error || (userMetrics.presence.configured
                ? `Online now: ${userMetrics.presence.online ?? 'temporarily unavailable'}.`
                : 'Online presence requires Firebase Realtime Database configuration.')}
            </p>
          </div>
        )}
      </div>

      {/* Academic Features Usage & Adoption */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-3">
            <h3 className="text-xs font-black text-secondary uppercase tracking-[0.3em] opacity-60">
              Academic Features Adoption &amp; Usage
            </h3>
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              Live Feature Telemetry
            </span>
          </div>
          <div className="h-px flex-1 bg-border/50 hidden sm:block" />
          <span className="text-xs font-bold text-secondary">
            {academicUsage.uniqueActiveUsers} unique {academicUsage.uniqueActiveUsers === 1 ? 'student' : 'students'} ·{' '}
            {academicUsage.totalInteractions} total actions recorded
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5">
          <StatCard
            label="Active Academic Users"
            value={academicUsage.uniqueActiveUsers.toString()}
            icon={Users}
            color="#10B981"
            description={`${academicUsage.totalInteractions} total calculations, imports, and planner runs across all students.`}
          />
          <StatCard
            label="CGPA Calculator"
            value={academicUsage.cgpaCalculator.uniqueUsers.toString()}
            icon={Calculator}
            color="#0EA5E9"
            description={`${academicUsage.cgpaCalculator.totalUses} total CGPA calculations performed by ${academicUsage.cgpaCalculator.uniqueUsers} ${academicUsage.cgpaCalculator.uniqueUsers === 1 ? 'student' : 'students'}.`}
          />
          <StatCard
            label="Semester GPA Tool"
            value={academicUsage.semesterGpaCalculator.uniqueUsers.toString()}
            icon={BookOpen}
            color="#8B5CF6"
            description={`${academicUsage.semesterGpaCalculator.totalUses} course-level GPA calculations by ${academicUsage.semesterGpaCalculator.uniqueUsers} ${academicUsage.semesterGpaCalculator.uniqueUsers === 1 ? 'student' : 'students'}.`}
          />
          <StatCard
            label="Result PDF / Photo Import"
            value={academicUsage.resultImport.uniqueUsers.toString()}
            icon={FileUp}
            color="#F59E0B"
            description={`${academicUsage.resultImport.totalUses} result sheets imported by ${academicUsage.resultImport.uniqueUsers} ${academicUsage.resultImport.uniqueUsers === 1 ? 'student' : 'students'}.`}
          />
          <StatCard
            label="Target Planner Runs"
            value={academicUsage.targetPlanner.uniqueUsers.toString()}
            icon={Target}
            color="#EC4899"
            description={`${academicUsage.targetPlanner.totalUses} target GPA plans calculated by ${academicUsage.targetPlanner.uniqueUsers} ${academicUsage.targetPlanner.uniqueUsers === 1 ? 'student' : 'students'}.`}
          />
          <StatCard
            label="Saved Academic Records"
            value={academicUsage.savedRecordsUsers.toString()}
            icon={Award}
            color="#14B8A6"
            description={`${academicUsage.savedRecordsUsers} Pro ${academicUsage.savedRecordsUsers === 1 ? 'student has' : 'students have'} saved semester records (${academicUsage.academicSpace.uniqueUsers} visited Academic Space).`}
          />
        </div>
      </div>

      {/* WhatsApp Community Engagement & Funnel */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-3">
            <h3 className="text-xs font-black text-secondary uppercase tracking-[0.3em] opacity-60">
              WhatsApp Student Community
            </h3>
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              Student Interest &amp; Funnel
            </span>
          </div>
          <div className="h-px flex-1 bg-border/50 hidden sm:block" />
          <span className="text-xs font-bold text-secondary">
            {communityStats.totalExposed} exposed · {communityStats.totalClicked} clicked ({communityStats.conversionRate} conversion)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard
            label="Exposed to Invitation"
            value={communityStats.totalExposed.toString()}
            icon={Users}
            color="#25D366"
            description="Unique registered students who viewed the WhatsApp community invitation on Home."
          />
          <StatCard
            label="Clicked Join Invite"
            value={communityStats.totalClicked.toString()}
            icon={ArrowUpRight}
            color="#10B981"
            description={`${communityStats.conversionRate} of exposed students tapped Join to open the WhatsApp group.`}
          />
          <StatCard
            label="Dismissed Banner"
            value={communityStats.totalDismissed.toString()}
            icon={Flag}
            color="#64748B"
            description="Students who dismissed the Home banner. Invitation remains active in their Profile."
          />
          <StatCard
            label="Profile Card Clicks"
            value={communityStats.profileClicks.toString()}
            icon={Award}
            color="#8B5CF6"
            description="Total clicks generated permanently from the Profile community invitation card."
          />
        </div>
        <p className="px-4 text-[11px] text-secondary/70 italic">
          Note: Records invitation clicks to the official WhatsApp group link. Does not verify confirmed WhatsApp membership.
        </p>
      </div>

      {/* Command Center */}
      <div className="space-y-8">
        <div className="flex items-center justify-between px-4">
          <h3 className="text-xs font-black text-secondary uppercase tracking-[0.3em] opacity-40">Command Center</h3>
          <div className="h-px flex-1 bg-border/50 ml-6" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          <button
            onClick={() => onNavigate('notifications')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Push Notifications</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">Global Alerts &amp; User Comms</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-primary/5 flex items-center justify-center group-hover:bg-primary text-primary group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={() => onNavigate('courses')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-green-500/40 hover:shadow-2xl hover:shadow-green-500/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Course Catalog</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">Curriculum &amp; Paper Database</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-green-500/5 flex items-center justify-center group-hover:bg-green-500 text-green-600 group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={() => onNavigate('pro-users')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-rose-500/40 hover:shadow-2xl hover:shadow-rose-500/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-rose-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Pro Students</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">Subscriptions, renewals, and reminders</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-rose-500/5 flex items-center justify-center group-hover:bg-rose-500 text-rose-600 group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={() => onNavigate('timetable')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-amber-500/40 hover:shadow-2xl hover:shadow-amber-500/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Exam Logistics</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">Timetable &amp; Schedule Management</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-amber-500/5 flex items-center justify-center group-hover:bg-amber-500 text-amber-600 group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={() => onNavigate('repeated-questions')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-indigo-400/40 hover:shadow-2xl hover:shadow-indigo-500/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Repeated Questions</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">AI analysis, review, and publish</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/5 flex items-center justify-center group-hover:bg-indigo-500 text-indigo-600 group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={() => onNavigate('reports')}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-pink-500/40 hover:shadow-2xl hover:shadow-pink-500/5 transition-all overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-pink-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Insight Engine</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">User Feedback &amp; Feature Requests</div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-pink-500/5 flex items-center justify-center group-hover:bg-pink-500 text-pink-600 group-hover:text-white transition-all duration-500 shadow-sm">
              <ArrowUpRight className="w-7 h-7" strokeWidth={2.5} />
            </div>
          </button>

          <button
            onClick={handleSeedDefaults}
            disabled={seeding}
            className="group relative h-40 bg-card border border-border rounded-[2.5rem] px-10 flex items-center justify-between text-left hover:border-cyan-500/40 hover:shadow-2xl hover:shadow-cyan-500/5 transition-all overflow-hidden disabled:opacity-70"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="text-2xl font-black text-foreground tracking-tight mb-2">Seed Defaults</div>
              <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60">
                {seeding
                  ? 'Adding Missing Records'
                  : seedStatus === 'success'
                    ? 'Seed Complete'
                    : seedStatus === 'error'
                      ? 'Seed Failed'
                      : 'Add Missing Data Only'}
              </div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-cyan-500/5 flex items-center justify-center group-hover:bg-cyan-500 text-cyan-600 group-hover:text-white transition-all duration-500 shadow-sm">
              {seeding ? (
                <Loader2 className="w-7 h-7 animate-spin" strokeWidth={2.5} />
              ) : seedStatus === 'success' ? (
                <CheckCircle className="w-7 h-7" strokeWidth={2.5} />
              ) : seedStatus === 'error' ? (
                <AlertCircle className="w-7 h-7" strokeWidth={2.5} />
              ) : (
                <Database className="w-7 h-7" strokeWidth={2.5} />
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Helper Section */}
      <div className="flex items-center gap-8 p-10 bg-card border border-border rounded-[3rem] shadow-sm relative overflow-hidden group">
        <div className="absolute right-0 top-0 w-32 h-full bg-gradient-to-l from-muted/50 to-transparent" />
        <div className="w-12 h-12 rounded-2xl bg-muted/50 flex items-center justify-center relative z-10">
          <HelpCircle className="w-6 h-6 text-secondary opacity-40 group-hover:text-primary group-hover:opacity-100 transition-all" />
        </div>
        <div className="flex flex-wrap items-center gap-8 relative z-10">
          <span className="text-[10px] font-black text-secondary/40 uppercase tracking-[0.2em]">Quick Commands</span>
          <div className="flex items-center gap-3">
            <kbd className="px-3 py-1.5 bg-muted border border-border rounded-xl text-[11px] font-black text-secondary shadow-sm">N</kbd>
            <span className="text-[10px] font-bold text-secondary/60 uppercase tracking-widest">New Alert</span>
          </div>
          <div className="flex items-center gap-3">
            <kbd className="px-3 py-1.5 bg-muted border border-border rounded-xl text-[11px] font-black text-secondary shadow-sm">C</kbd>
            <span className="text-[10px] font-bold text-secondary/60 uppercase tracking-widest">Course List</span>
          </div>
        </div>
      </div>
    </div>
  );
}
