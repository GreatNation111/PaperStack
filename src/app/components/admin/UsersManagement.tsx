import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';
import { schoolOfProfile, schoolPath } from '@/lib/campus';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Shield, UserCheck, MoreVertical, ChevronDown, X, Loader2, RefreshCw, Copy, Check } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { userFacingError } from '@/utils/userFacingError';
import { UserAvatar } from '@/app/components/UserAvatar';
import { ProBadge } from '@/app/components/ProBadge';
import { toast } from '@/lib/toast';

// Skipping onboarding leaves a General profile. It isn't a UNN selection.
function directorySchool(user: User): string | null {
  const dept = user.departmentId?.trim();
  if (!dept || user.hasProfile === false || dept.toLowerCase() === 'general') return null;
  try {
    return schoolOfProfile({ departmentId: dept });
  } catch {
    return null;
  }
}

interface User {
  id: string;
  name: string;
  email: string;
  departmentId?: string;
  department?: string;
  level?: string;
  role?: 'student' | 'contributor' | 'admin';
  createdAt?: any;
  lastSignInAt?: any;
  lastSeenAt?: any;
  lastActiveAt?: any;
  avatar?: string;
  avatarMode?: 'photo' | 'google' | 'blob';
  photoURL?: string;
  isPremium?: boolean;
  downloadsCount?: number;
  providers?: string[];
  emailVerified?: boolean;
  hasAuthAccount?: boolean;
  hasProfile?: boolean;
}

const PAGE_SIZE = 50;

interface UserAnalytics {
  newToday: number;
  thisWeek: number;
  thisMonth: number;
  contributorsCount: number;
  departments: [string, number][];
  levels: [string, number][];
  chartData: { date: string; count: number; label: string }[];
  maxChartCount: number;
}

export function UsersManagement() {
  const { schools, state: schoolState } = useSchoolDirectory(true);
  const [schoolFilter, setSchoolFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const schoolNames = new Map(schools.map(school => [school.id, school.name]));
  const schoolLabel = (user: User) => {
    const id = directorySchool(user);
    return id ? schoolNames.get(id) || id : 'No school selected';
  };
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [visibleUserCount, setVisibleUserCount] = useState(PAGE_SIZE);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'admin' | 'contributor'>('all');
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const [openUserMenuId, setOpenUserMenuId] = useState<string | null>(null);
  const [totalUsers, setTotalUsers] = useState(0);
  const [profileCount, setProfileCount] = useState(0);
  const [missingProfileCount, setMissingProfileCount] = useState(0);
  const [directoryError, setDirectoryError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showRefreshed, setShowRefreshed] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [repairingUserId, setRepairingUserId] = useState<string | null>(null);
  const [serverAnalytics, setServerAnalytics] = useState<UserAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState('');

  // Contributor Modal State
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showContributorModal, setShowContributorModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [contributorForm, setContributorForm] = useState({
    badge: 'Rising Star',
    contributionCount: 0
  });
  const [isPromoting, setIsPromoting] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Load the complete, date-sorted directory so searches include every Auth account.
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Administrator sign-in is required to load the user directory.');
      const response = await fetch('/api/admin-user-directory', {
        headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load the user directory.');
      setUsers(result.users as User[]);
      setTotalUsers(result.authenticationAccounts);
      setProfileCount(result.firestoreProfiles);
      setMissingProfileCount(result.authenticationAccountsWithoutProfiles);
      setVisibleUserCount(PAGE_SIZE);
      setDirectoryError('');
    } catch (error) {
      console.error("Error fetching users:", error);
      setDirectoryError(userFacingError(error, 'Could not load the user directory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUserAnalytics = useCallback(async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Administrator sign-in is required to load account analytics.');
      const response = await fetch('/api/admin-user-metrics', {
        headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load account analytics.');
      const profileAnalytics = result.profileAnalytics;
      const chartData = profileAnalytics.chartData || [];
      setServerAnalytics({
        newToday: result.newAccounts.today,
        thisWeek: result.newAccounts.thisWeek,
        thisMonth: result.newAccounts.thisMonth,
        contributorsCount: profileAnalytics.contributors,
        departments: profileAnalytics.departments,
        levels: profileAnalytics.levels,
        chartData,
        maxChartCount: Math.max(...chartData.map((entry: { count: number }) => entry.count), 1),
      });
      setAnalyticsError('');
    } catch (error) {
      console.error('Error fetching user analytics:', error);
      setAnalyticsError(userFacingError(error, 'Could not load account analytics.'));
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    void fetchUserAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRefreshUsers = async () => {
    if (isRefreshing) return;

    setIsRefreshing(true);
    setShowRefreshed(false);

    try {
      await Promise.all([fetchUsers(), fetchUserAnalytics()]);
      setShowRefreshed(true);
      window.setTimeout(() => setShowRefreshed(false), 1400);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePromoteToContributor = async () => {
    if (!selectedUser) return;
    setIsPromoting(true);
    try {
      const userRef = doc(db, 'users', selectedUser.id);
      const batch = writeBatch(db);
      batch.update(userRef, { role: 'contributor' });

      const contributorRef = doc(db, schoolPath(schoolOfProfile(selectedUser), 'contributors'), selectedUser.id);
      batch.set(contributorRef, {
        name: selectedUser.name,
        department: selectedUser.department || selectedUser.departmentId || 'Unassigned',
        levelOrYear: selectedUser.level || 'Unknown',
        contributionCount: contributorForm.contributionCount,
        badge: contributorForm.badge,
        avatar: selectedUser.avatar || null
      }, { merge: true });
      await batch.commit();
      setUsers(prev => prev.map(u => u.id === selectedUser.id ? { ...u, role: 'contributor' } : u));

      setShowContributorModal(false);
      setSelectedUser(null);
    } catch (error) {
      console.error("Error promoting user:", error);
      toast.error('Failed to promote user.');
    } finally {
      setIsPromoting(false);
    }
  };

  // Actions
  const handleViewUser = (user: User) => {
    setSelectedUser(user);
    setShowDetailModal(true);
  };

  const handleDemoteUser = async (user: User) => {
    if (!window.confirm(`Are you sure you want to demote ${user.name || 'this user'} back to Student?`)) return;
    try {
      const userRef = doc(db, 'users', user.id);
      const batch = writeBatch(db);
      batch.update(userRef, { role: 'student' });
      batch.delete(doc(db, schoolPath(schoolOfProfile(user), 'contributors'), user.id));
      await batch.commit();
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, role: 'student' } : u));

      toast.success(`${user.name || 'User'} demoted to student.`);
    } catch (error) {
      console.error("Error demoting user:", error);
      toast.error('Demotion failed.');
    }
  };

  const handleDeleteUser = async (user: User) => {
    const displayName = user.name || 'this user';
    if (!window.confirm(
      `Permanently delete ${displayName} (${user.email || 'email unavailable'})?\n\nTheir sign-in account and personal profile data will be removed. Shared academic content will be retained. This cannot be undone.`
    )) return;

    setDeletingUserId(user.id);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Please sign in again as an administrator.');
      const response = await fetch('/api/admin-delete-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await currentUser.getIdToken()}`,
        },
        body: JSON.stringify({ userId: user.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || 'Account deletion did not complete.');
      }
      setUsers(prev => prev.filter(candidate => candidate.id !== user.id));
      setTotalUsers(prev => Math.max(0, prev - 1));
      await fetchUsers();
      toast.success(result.message || 'The account and personal profile data were deleted.');
    } catch (error) {
      console.error("Error deleting user:", error);
      toast.error(userFacingError(error, 'Account deletion did not complete. Retry or contact support.'));
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleRepairProfile = async (user: User) => {
    if (user.hasProfile || repairingUserId) return;
    setRepairingUserId(user.id);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Please sign in again as an administrator.');
      const response = await fetch('/api/admin-repair-user-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await currentUser.getIdToken()}`,
        },
        body: JSON.stringify({ userId: user.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not repair this profile.');
      await fetchUsers();
      toast.success(result.message || 'Profile repaired.');
    } catch (error) {
      console.error('Error repairing user profile:', error);
      toast.error(userFacingError(error, 'Could not repair this profile.'));
    } finally {
      setRepairingUserId(null);
    }
  };

  const s = searchQuery.trim().toLowerCase();
  const matchingUsers = users.filter(user => {
    if (schoolFilter && (directorySchool(user) ?? ':none') !== schoolFilter) return false;
    const matchesSearch = !s ||
      schoolLabel(user).toLowerCase().includes(s) ||
      user.name?.toLowerCase().includes(s) ||
      user.email?.toLowerCase().includes(s) ||
      user.departmentId?.toLowerCase().includes(s) ||
      user.department?.toLowerCase().includes(s) ||
      user.id.toLowerCase().includes(s) ||
      user.providers?.some(provider => provider.toLowerCase().includes(s));

    const matchesRole = roleFilter === 'all' || (user.role || 'student') === roleFilter;

    return matchesSearch && matchesRole;
  });
  const departmentKey = (u: User) => directorySchool(u) ? u.departmentId!.trim() : ':none';
  const groups = new Map<string, { label: string; count: number }>();
  for (const user of matchingUsers) {
    const id = departmentKey(user);
    const group = groups.get(id) || {
      label: id === ':none' ? 'No department' : (user.department || id) + ' · ' + schoolLabel(user),
      count: 0,
    };
    group.count++;
    groups.set(id, group);
  }
  const filteredUsers = matchingUsers.filter(u => !departmentFilter || departmentKey(u) === departmentFilter);
  const visibleUsers = filteredUsers.slice(0, visibleUserCount);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatRelativeTime = (timestamp: any) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    if (diffInSeconds < 31536000) return `${Math.floor(diffInSeconds / 2592000)}mo ago`;
    return `${Math.floor(diffInSeconds / 31536000)}y ago`;
  };

  const analytics = serverAnalytics || {
    newToday: 0,
    thisWeek: 0,
    thisMonth: 0,
    contributorsCount: 0,
    departments: [],
    levels: [],
    chartData: [],
    maxChartCount: 1,
  };

  return (
    <div className="min-h-screen p-4 lg:p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-semibold text-[#E5E5E5] mb-2">Users</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-[#AAA]">All schools · {totalUsers} Firebase Auth accounts · {profileCount} profiles</span>
          {missingProfileCount > 0 && (
            <span className="text-xs text-amber-300">
              {missingProfileCount} account{missingProfileCount === 1 ? '' : 's'} missing profile data
            </span>
          )}
          {roleFilter !== 'all' && <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full capitalize">{roleFilter}s only</span>}
          <button
            onClick={handleRefreshUsers}
            disabled={isRefreshing}
            className="text-xs text-primary hover:underline disabled:opacity-70 disabled:hover:no-underline flex items-center gap-1"
            aria-live="polite"
          >
            {showRefreshed ? (
              <Check className="w-3 h-3" />
            ) : (
              <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            )}
            {isRefreshing ? 'Refreshing...' : showRefreshed ? 'Refreshed' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Analytics Overview Section */}
      {analyticsError && <p className="mb-4 text-sm text-red-400" role="status">{analyticsError}</p>}
      {directoryError && <p className="mb-4 text-sm text-red-400" role="alert">{directoryError}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
          <div className="text-[#AAA] text-xs font-bold uppercase tracking-widest mb-1">New Today</div>
          <div className="text-3xl font-black text-[#E5E5E5]">{serverAnalytics?.newToday ?? '—'}</div>
        </div>
        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
          <div className="text-[#AAA] text-xs font-bold uppercase tracking-widest mb-1">New This Week</div>
          <div className="text-3xl font-black text-[#10B981]">{serverAnalytics?.thisWeek ?? '—'}</div>
        </div>
        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
          <div className="text-[#AAA] text-xs font-bold uppercase tracking-widest mb-1">New This Month</div>
          <div className="text-3xl font-black text-[#4F46E5]">{serverAnalytics?.thisMonth ?? '—'}</div>
        </div>
        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
          <div className="text-[#AAA] text-xs font-bold uppercase tracking-widest mb-1">Contributors</div>
          <div className="text-3xl font-black text-[#F59E0B]">{serverAnalytics?.contributorsCount ?? '—'}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Signups Chart */}
        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5 lg:col-span-2 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#4F46E5]/5 rounded-full -mr-32 -mt-32 blur-3xl group-hover:bg-[#4F46E5]/10 transition-colors duration-700 pointer-events-none" />
          <h3 className="text-xs font-black text-[#666] uppercase tracking-[0.3em] mb-8 relative z-10">Signups (Last 14 Days)</h3>
          
          {serverAnalytics ? (
          <div className="flex items-end justify-between gap-1 sm:gap-2 h-40 w-full mt-4 relative z-10">
            {analytics.chartData.map((d, i) => {
              const heightPct = Math.max((d.count / analytics.maxChartCount) * 100, 4);
              const isZero = d.count === 0;

              return (
                <div key={i} className="flex-1 flex flex-col justify-end items-center group relative h-full">
                  {/* Tooltip */}
                  <div className="absolute -top-10 bg-[#E5E5E5] text-[#1A1A1F] text-[10px] font-bold px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-300 transform group-hover:-translate-y-1 pointer-events-none whitespace-nowrap shadow-xl z-20">
                    {d.count} signups
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#E5E5E5]" />
                  </div>
                  
                  {/* Bar Wrapper */}
                  <div className="w-full h-full flex items-end justify-center pb-6">
                    <div 
                      className={`w-full max-w-[40px] rounded-t-xl transition-all duration-500 relative ${
                        isZero 
                          ? 'bg-[#333] group-hover:bg-[#444]' 
                          : 'bg-gradient-to-t from-[#4F46E5]/40 to-[#4F46E5] group-hover:from-[#4F46E5]/60 group-hover:to-[#4F46E5] shadow-lg shadow-[#4F46E5]/20 group-hover:shadow-[#4F46E5]/40'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    >
                      {!isZero && (
                        <div className="absolute top-0 inset-x-0 h-1 bg-white/40 rounded-t-xl" />
                      )}
                    </div>
                  </div>
                  
                  {/* Date Label */}
                  <div className="absolute bottom-0 text-[9px] text-[#666] font-bold rotate-[-45deg] origin-left translate-y-4 translate-x-2 whitespace-nowrap group-hover:text-[#AAA] transition-colors">
                    {d.label}
                  </div>
                </div>
              );
            })}
          </div>
          ) : <p className="text-sm text-[#777]">Signup data is unavailable.</p>}
          <div className="h-10"></div>
        </div>

        {/* Breakdowns */}
        <div className="space-y-4">
          <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
            <h3 className="text-xs font-black text-[#E5E5E5] uppercase tracking-widest mb-4">Top Departments</h3>
            <div className="space-y-3 max-h-32 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-[#333]">
              {(serverAnalytics?.departments || []).slice(0, 5).map(([dept, count]) => (
                <div key={dept} className="flex items-center justify-between">
                  <span className="text-sm text-[#AAA] truncate max-w-[150px]">{dept}</span>
                  <span className="text-sm font-bold text-[#E5E5E5]">{count}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-5">
            <h3 className="text-xs font-black text-[#E5E5E5] uppercase tracking-widest mb-4">Level Distribution</h3>
            <div className="space-y-3 max-h-32 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-[#333]">
              {(serverAnalytics?.levels || []).map(([level, count]) => (
                <div key={level} className="flex items-center justify-between">
                  <span className="text-sm text-[#AAA]">{level}</span>
                  <span className="text-sm font-bold text-[#E5E5E5]">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-xl p-4 mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#666]" strokeWidth={1.5} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setVisibleUserCount(PAGE_SIZE); }}
              placeholder="Search by name, email, or department..."
              className="w-full h-11 pl-10 pr-4 bg-[#0F1115] border border-[#333] rounded-lg text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5] transition-colors"
            />
          </div>

          <select
            aria-label="Filter users by school"
            value={schoolFilter}
            onChange={event => {
              setSchoolFilter(event.target.value);
              setDepartmentFilter('');
              setVisibleUserCount(PAGE_SIZE);
            }}
            className="h-11 w-full lg:w-60 min-w-0 rounded-lg border border-[#333] bg-[#0F1115] px-3 text-[#E5E5E5] focus:border-[#4F46E5]"
          >
            <option value="">All schools</option>
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
            <option value=":none">No school selected</option>
          </select>
          <select aria-label="Filter users by department" value={departmentFilter}
            onChange={event => { setDepartmentFilter(event.target.value); setVisibleUserCount(PAGE_SIZE); }}
            className="h-11 w-full lg:w-56 min-w-0 rounded-lg border border-[#333] bg-[#0F1115] px-3 text-[#E5E5E5]">
            <option value="">All departments ({groups.size - Number(groups.has(':none'))})</option>
            <option value=":none">No department · {groups.get(':none')?.count || 0}</option>
            {departmentFilter && departmentFilter !== ':none' && !groups.has(departmentFilter) &&
              <option value={departmentFilter}>{departmentFilter} · 0</option>}
            {[...groups].filter(([key]) => key !== ':none').sort((a,b) => a[1].label.localeCompare(b[1].label))
              .map(([key, group]) => <option key={key} value={key}>{group.label} · {group.count}</option>)}
          </select>
          <div className="flex flex-col items-start gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsRoleMenuOpen(open => !open)}
                onBlur={() => window.setTimeout(() => setIsRoleMenuOpen(false), 180)}
                aria-expanded={isRoleMenuOpen}
                className="h-11 px-4 bg-[#0F1115] border border-[#333] rounded-lg text-[#AAA] hover:text-[#E5E5E5] hover:border-[#4F46E5] transition-colors flex items-center gap-2"
              >
                <span>Role: {roleFilter === 'all' ? 'All' : roleFilter.charAt(0).toUpperCase() + roleFilter.slice(1)}</span>
                <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
              </button>
              {isRoleMenuOpen && (
              <div className="absolute left-0 sm:left-auto sm:right-0 bottom-full mb-2 sm:bottom-auto sm:top-full sm:mt-2 sm:mb-0 w-40 max-h-[min(50vh,16rem)] overflow-y-auto bg-[#1A1A1F] border border-[#333] rounded-lg shadow-xl z-50">
                {['all', 'student', 'contributor', 'admin'].map(r => (
                  <button
                    key={r}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setRoleFilter(r as any);
                      setVisibleUserCount(PAGE_SIZE);
                      setIsRoleMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 text-[#AAA] hover:bg-[#333] hover:text-white first:rounded-t-lg last:rounded-b-lg"
                  >
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </button>
                ))}
              </div>
              )}
            </div>
          </div>
        </div>
        {schoolState === 'error' && <p role="alert" className="mt-3 text-sm text-amber-300">Some school names are unavailable. You can still search all accounts.</p>}
        <p role="status" className="mt-3 text-xs text-[#AAA]">
          {loading ? 'Loading directory…' : `${filteredUsers.length} of ${users.length} accounts`}
        </p>
      </div>

      <div className="hidden lg:block bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#2A2A2F]">
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Name</th>
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Email</th>
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Role</th>
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Department / School</th>
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Joined</th>
                <th className="px-4 py-4 text-left text-xs font-medium text-[#AAA] uppercase tracking-wider">Last active</th>
                <th className="px-4 py-4 text-right text-xs font-medium text-[#AAA] uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A2A2F]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#666]">Loading users...</td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#666]">No users found for this filter.</td>
                </tr>
              ) : (
                visibleUsers.map((user, index) => (
                  <motion.tr
                    key={user.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: index * 0.05 }}
                    className="hover:bg-[#222227] transition-colors"
                  >
                    <td className="px-4 py-4 text-sm font-medium text-[#E5E5E5]">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar user={{ uid: user.id, name: user.name, avatar: user.avatar, photoURL: user.photoURL, avatarMode: user.avatarMode }} size={32} pro={Boolean(user.isPremium)} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{user.name || 'Unknown'}</span>
                            {user.isPremium && <ProBadge />}
                          </div>
                          {!user.hasProfile && <span className="text-[10px] text-amber-300">Profile missing</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-[#AAA]">
                      <div>{user.email || 'No email'}</div>
                      {user.providers?.includes('google.com') && <span className="text-[10px] text-[#777]">Google account</span>}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${user.role === 'admin'
                          ? 'bg-[#4F46E5]/10 text-[#4F46E5]'
                          : user.role === 'contributor'
                            ? 'bg-[#F59E0B]/10 text-[#F59E0B]'
                            : 'bg-[#666]/10 text-[#AAA]'
                          }`}
                      >
                        {user.role === 'admin' && <Shield className="w-3 h-3" strokeWidth={2} />}
                        {user.role === 'contributor' && <UserCheck className="w-3 h-3" strokeWidth={2} />}
                        {(user.role || 'Student').charAt(0).toUpperCase() + (user.role || 'student').slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-sm text-[#AAA]">{user.department || user.departmentId || 'GENERAL'}<div className="text-xs text-[#AAA] mt-1">{schoolLabel(user)}</div></td>
                    <td className="px-4 py-4 text-sm text-[#AAA]">
                      <div className="flex flex-col">
                        <span>{formatDate(user.createdAt)}</span>
                        <span className="text-[10px] text-[#666] uppercase tracking-wider">{formatRelativeTime(user.createdAt)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-[#AAA]">
                      {user.lastActiveAt ? formatRelativeTime(user.lastActiveAt) : 'Not yet'}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {!user.hasProfile ? (
                          <button
                            type="button"
                            onClick={() => void handleRepairProfile(user)}
                            disabled={repairingUserId === user.id}
                            className="text-[10px] text-amber-300 hover:text-amber-200 disabled:opacity-60"
                          >
                            {repairingUserId === user.id ? 'Repairing...' : 'Repair profile'}
                          </button>
                        ) : (!user.role || user.role === 'student') ? (
                          <button
                            onClick={() => {
                              setSelectedUser(user);
                              setShowContributorModal(true);
                            }}
                            className="text-xs bg-[#F59E0B]/10 text-[#F59E0B] px-3 py-1.5 rounded-lg hover:bg-[#F59E0B]/20 transition-colors"
                          >
                            Promote
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDemoteUser(user)}
                            className="text-xs bg-red-500/10 text-red-500 px-3 py-1.5 rounded-lg hover:bg-red-500/20 transition-colors"
                          >
                            Demote
                          </button>
                        )}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setOpenUserMenuId(openUserMenuId === user.id ? null : user.id)}
                            onBlur={() => window.setTimeout(() => setOpenUserMenuId(null), 120)}
                            aria-expanded={openUserMenuId === user.id}
                            className="w-8 h-8 flex items-center justify-center text-[#AAA] hover:text-[#E5E5E5] hover:bg-[#333] rounded-lg transition-colors"
                          >
                            <MoreVertical className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                          {openUserMenuId === user.id && (
                            <div className="absolute right-0 top-full mt-1 w-36 bg-[#1A1A1F] border border-[#2A2A2F] rounded-xl shadow-2xl z-[60] overflow-hidden">
                              <button onMouseDown={(event) => event.preventDefault()} onClick={() => { handleViewUser(user); setOpenUserMenuId(null); }} className="w-full text-left px-4 py-2 text-xs text-[#AAA] hover:bg-[#333] hover:text-white">View Details</button>
                              <button
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => { void handleDeleteUser(user); setOpenUserMenuId(null); }}
                                disabled={deletingUserId === user.id}
                                className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-500/10 transition-colors border-t border-[#2A2A2F] disabled:opacity-50"
                              >
                                {deletingUserId === user.id ? 'Deleting…' : 'Delete Account'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile View */}
      <div className="lg:hidden space-y-4">
        {loading ? (
          <div className="p-8 text-center text-[#666]">Loading users...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-[#666]">No users found.</div>
        ) : (
          visibleUsers.map((user, index) => (
            <motion.div
              key={user.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-4 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3 pr-2">
                  <UserAvatar user={{ uid: user.id, name: user.name, avatar: user.avatar, photoURL: user.photoURL, avatarMode: user.avatarMode }} size={36} pro={Boolean(user.isPremium)} />
                  <div className="min-w-0">
                  <h3 className="mb-0.5 flex items-center gap-1.5 text-base font-semibold text-[#E5E5E5]">
                    <span className="truncate">{user.name || 'Unknown'}</span>
                    {user.isPremium && <ProBadge />}
                  </h3>
                  <p className="text-xs text-[#AAA] truncate mb-2">{user.email}</p>
                  {!user.hasProfile && <p className="text-[10px] text-amber-300 mb-2">Profile missing in Firestore</p>}
                  {user.providers?.includes('google.com') && <p className="text-[10px] text-[#777] mb-2">Google account</p>}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.role === 'admin'
                      ? 'bg-[#4F46E5]/10 text-[#4F46E5]'
                      : user.role === 'contributor'
                        ? 'bg-[#F59E0B]/10 text-[#F59E0B]'
                        : 'bg-[#666]/10 text-[#AAA]'
                      }`}
                  >
                    {user.role === 'admin' && <Shield className="w-2.5 h-2.5" strokeWidth={2.5} />}
                    {user.role === 'contributor' && <UserCheck className="w-2.5 h-2.5" strokeWidth={2.5} />}
                    {user.role || 'student'}
                  </span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 text-right shrink-0">
                  <div className="flex flex-col items-end">
                    <span className="text-[10px] text-[#888] font-bold uppercase tracking-widest">{formatDate(user.createdAt)}</span>
                    <span className="text-[9px] text-[#555] font-bold uppercase tracking-widest">{formatRelativeTime(user.createdAt)}</span>
                    <span className="text-[9px] text-[#777] font-bold uppercase tracking-widest">Active {user.lastActiveAt ? formatRelativeTime(user.lastActiveAt) : 'not yet'}</span>
                  </div>
                  <div className="text-[10px] text-primary/80 font-bold max-w-[100px] truncate">{(user.department || user.departmentId || 'GENERAL').toUpperCase()}</div>
                  <div className="text-xs text-[#AAA] max-w-[130px] break-words">{schoolLabel(user)}</div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#2A2A2F] flex items-center justify-between">
                <div className="flex gap-2">
                  {!user.hasProfile ? (
                    <button
                      type="button"
                      onClick={() => void handleRepairProfile(user)}
                      disabled={repairingUserId === user.id}
                      className="text-[10px] text-amber-300 hover:text-amber-200 disabled:opacity-60"
                    >
                      {repairingUserId === user.id ? 'Repairing...' : 'Repair profile'}
                    </button>
                  ) : (!user.role || user.role === 'student') ? (
                    <button
                      onClick={() => {
                        setSelectedUser(user);
                        setShowContributorModal(true);
                      }}
                      className="px-4 py-2 bg-[#F59E0B]/10 text-[#F59E0B] rounded-xl text-xs font-bold active:scale-95 transition-transform"
                    >
                      Promote
                    </button>
                  ) : (
                    <button
                      onClick={() => handleDemoteUser(user)}
                      className="px-4 py-2 bg-red-500/10 text-red-500 rounded-xl text-xs font-bold active:scale-95 transition-transform"
                    >
                      Demote
                    </button>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenUserMenuId(openUserMenuId === user.id ? null : user.id)}
                    onBlur={() => window.setTimeout(() => setOpenUserMenuId(null), 120)}
                    aria-expanded={openUserMenuId === user.id}
                    className="w-10 h-10 flex items-center justify-center text-[#AAA] hover:bg-[#333] rounded-xl active:scale-95 transition-transform outline-none focus:text-white"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                  {openUserMenuId === user.id && (
                    <div className="absolute right-0 bottom-full mb-2 w-36 bg-[#1A1A1F] border border-[#2A2A2F] rounded-xl shadow-2xl z-[60] overflow-hidden">
                      <button onMouseDown={(event) => event.preventDefault()} onClick={() => { handleViewUser(user); setOpenUserMenuId(null); }} className="w-full text-left px-4 py-3 text-xs text-[#AAA] active:bg-[#333]">View Details</button>
                      <button onMouseDown={(event) => event.preventDefault()} onClick={() => { void handleDeleteUser(user); setOpenUserMenuId(null); }} className="w-full text-left px-4 py-3 text-xs text-red-500 active:bg-red-500/10 border-t border-[#2A2A2F]">Delete User</button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {visibleUserCount < filteredUsers.length && !loading && (
        <div className="flex justify-center py-6">
          <button
            onClick={() => setVisibleUserCount(count => count + PAGE_SIZE)}
            className="px-6 py-3 bg-[#1A1A1F] border border-[#2A2A2F] rounded-xl text-sm font-medium text-[#AAA] hover:text-[#E5E5E5] hover:border-primary transition-all flex items-center gap-2"
          >
            Load More Users ({visibleUsers.length} of {filteredUsers.length} matching)
          </button>
        </div>
      )}

      <AnimatePresence>
        {/* Detail Modal */}
        {showDetailModal && selectedUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-5 border-b border-[#2A2A2F] flex items-center justify-between bg-[#15151A]">
                <h3 className="text-lg font-bold text-[#E5E5E5]">User Profile</h3>
                <button onClick={() => setShowDetailModal(false)} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[#333] transition-colors">
                  <X className="w-5 h-5 text-[#AAA]" />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div className="flex flex-col items-center text-center">
                  <UserAvatar
                    user={{ uid: selectedUser.id, name: selectedUser.name, avatar: selectedUser.avatar, photoURL: selectedUser.photoURL, avatarMode: selectedUser.avatarMode }}
                    size={80}
                    animate="hover"
                    pro={Boolean(selectedUser.isPremium)}
                    className="mb-4 shadow-inner"
                  />
                  <div className="text-xl font-black text-[#E5E5E5] leading-tight mb-1 flex items-center justify-center gap-2">
                    {selectedUser.name || 'Unknown User'}
                    {selectedUser.isPremium && <ProBadge />}
                  </div>
                  <div className="flex items-center justify-center gap-2 mb-3">
                    <span className="text-sm text-[#888] font-medium">{selectedUser.email}</span>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(selectedUser.email).then(() => {
                          toast.success('Email copied');
                        }).catch(() => {
                          toast.error('Could not copy email');
                        });
                        setCopiedEmail(true);
                        setTimeout(() => setCopiedEmail(false), 2000);
                      }}
                      className="text-[#666] hover:text-[#E5E5E5] transition-colors p-1 bg-[#222] rounded-md"
                      title="Copy email"
                    >
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="text-xs text-[#666] bg-[#222] px-3 py-1 rounded-full border border-[#333]">Joined {formatRelativeTime(selectedUser.createdAt)}</div>
                </div>

                <div className="bg-[#0F1115] rounded-2xl p-4 space-y-4">
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Current Role</span>
                    <span className="text-primary font-bold capitalize">{selectedUser.role || 'student'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">School</span>
                    <span className="text-[#E5E5E5] font-bold text-right">{schoolLabel(selectedUser)}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Department</span>
                    <span className="text-[#E5E5E5] font-bold">{selectedUser.department || selectedUser.departmentId || 'Unassigned'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Level/Year</span>
                    <span className="text-[#E5E5E5] font-bold">{selectedUser.level || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Total Downloads</span>
                    <span className="text-[#E5E5E5] font-bold">{selectedUser.downloadsCount || 0}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Registered On</span>
                    <span className="text-[#AAA] font-bold">{formatDate(selectedUser.createdAt)}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-white/5 pb-3">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Last sign-in</span>
                    <span className="text-[#AAA] font-bold text-right">{selectedUser.lastSignInAt ? formatDate(selectedUser.lastSignInAt) : 'Not recorded'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-[#666] font-semibold uppercase tracking-tighter">Last active</span>
                    <span className="text-[#AAA] font-bold text-right">{selectedUser.lastActiveAt ? formatDate(selectedUser.lastActiveAt) : 'Not yet'}</span>
                  </div>
                </div>
              </div>
              <div className="px-6 py-5 bg-[#15151A] border-t border-[#2A2A2F]">
                <button
                  onClick={() => setShowDetailModal(false)}
                  className="w-full bg-[#333] text-white py-3.5 rounded-2xl text-sm font-bold hover:bg-[#444] active:scale-[0.98] transition-all"
                >
                  Return
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Contributor Modal */}
        {showContributorModal && selectedUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-5 border-b border-[#2A2A2F] flex items-center justify-between bg-[#15151A]">
                <h3 className="text-lg font-bold text-[#E5E5E5]">Promote User</h3>
                <button onClick={() => setShowContributorModal(false)} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[#333] transition-colors">
                  <X className="w-5 h-5 text-[#AAA]" />
                </button>
              </div>
              <div className="p-6 space-y-5">
                <div className="bg-[#F59E0B]/10 p-4 rounded-2xl border border-[#F59E0B]/20">
                  <p className="text-sm text-[#F59E0B] font-medium leading-relaxed">
                    Promoting <strong>{selectedUser.name}</strong> will grant them contributor status and visibility in public sections.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#666] uppercase tracking-widest mb-2.5 ml-1">Badge Title</label>
                  <select
                    value={contributorForm.badge}
                    onChange={(e) => setContributorForm({ ...contributorForm, badge: e.target.value })}
                    className="w-full bg-[#0F1115] border border-[#333] rounded-2xl px-4 py-3.5 text-[#E5E5E5] font-bold outline-none focus:border-[#F59E0B] transition-colors appearance-none"
                  >
                    <option value="Rising Star">Rising Star</option>
                    <option value="Top Contributor">Top Contributor</option>
                    <option value="Verified Tutor">Verified Tutor</option>
                    <option value="Senior Editor">Senior Editor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#666] uppercase tracking-widest mb-2.5 ml-1">Papers Contributed</label>
                  <input
                    type="number"
                    value={contributorForm.contributionCount}
                    onChange={(e) => setContributorForm({ ...contributorForm, contributionCount: parseInt(e.target.value) || 0 })}
                    className="w-full bg-[#0F1115] border border-[#333] rounded-2xl px-4 py-3.5 text-[#E5E5E5] font-bold outline-none focus:border-[#F59E0B] transition-colors"
                    placeholder="0"
                    min="0"
                  />
                </div>
              </div>
              <div className="px-6 py-5 bg-[#15151A] border-t border-[#2A2A2F] flex gap-3">
                <button
                  onClick={() => setShowContributorModal(false)}
                  className="flex-1 px-4 py-3.5 text-sm font-bold text-[#AAA] hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handlePromoteToContributor}
                  disabled={isPromoting}
                  className="flex-[1.5] bg-[#F59E0B] text-black px-6 py-3.5 rounded-2xl text-sm font-bold hover:bg-[#D97706] disabled:opacity-50 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg"
                >
                  {isPromoting ? <Loader2 className="w-5 h-5 animate-spin" /> : "Confirm Promotion"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
