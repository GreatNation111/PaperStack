import {usePlatformFilter,PlatformFilter} from './PlatformFilter';
import { enrollment } from './PlatformFilter';
import { schoolPath,schoolOfProfile } from '@/lib/campus';
import { auth } from '@/lib/firebase';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { postAdminAct } from '@/lib/adminApi';
import { Crown, Loader2, RefreshCw, Bell, Plus, Ban, Search, UserPlus } from 'lucide-react';
import { db } from '@/lib/firebase';
import { UserAvatar } from '@/app/components/UserAvatar';
import { ProBadge } from '@/app/components/ProBadge';
import { toast } from '@/lib/toast';
import { usePricingConfig } from '@/hooks/useData';
import { format } from 'date-fns';
import { CountUp } from '@/app/components/CountUp';

type ProUser = {
  id: string;
  name?: string;
  displayName?: string;
  email?: string;
  departmentId?: string;
  department?: string;
  level?: string;
  isPremium?: boolean;
  autoRenew?: boolean;
  paystackCardLast4?: string;
  premiumStartedAt?: unknown;
  premiumExpiresAt?: { toDate?: () => Date };
  fcmTokens?: string[];
  notificationSettings?: { pushEnabled?: boolean };
  avatar?: string;
  avatarMode?: 'photo' | 'google' | 'blob';
};

function expiryDate(user: ProUser): Date | null {
  const value = user.premiumExpiresAt?.toDate?.();
  return value && !Number.isNaN(value.getTime()) ? value : null;
}

function isActive(user: ProUser): boolean {
  if (!user.isPremium) return false;
  const expiry = expiryDate(user);
  if (!expiry) return true;
  return expiry.getTime() > Date.now();
}


function displayName(user: ProUser): string {
  const named = (user.name || user.displayName || '').trim();
  if (named && named.toLowerCase() !== 'student') return named;
  const fromEmail = user.email?.split('@')[0]?.replace(/[._]/g, ' ');
  if (fromEmail) return fromEmail;
  return named || 'Unknown student';
}

export function ProUsersManagement() {
  const directory = usePlatformFilter();
  const { pricingConfig } = usePricingConfig();
  const semesterDays = pricingConfig?.plans.find((plan) => plan.id === 'semester')?.durationDays || 120;
  const [accounts, setUsers] = useState<ProUser[]>([]);
  const users = useMemo(() => accounts.filter(u=>!directory.filter || (enrollment(u)||':none')===directory.filter), [accounts,directory.filter]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [giftEmail, setGiftEmail] = useState('');
  const [giftCode, setGiftCode] = useState('');
  const [voidCode, setVoidCode] = useState('');
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<ProUser[]>([]);

  const departmentName = useCallback((user: ProUser) => {
    if (user.department?.trim()) return user.department.trim();
    return user.departmentId?.split(':').pop() || 'No department';
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [snap, admins] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('isPremium', '==', true))),
        getDocs(collection(db,'admins')),
      ]);
      const staff = new Set(admins.docs.map(d => d.id));
      setUsers(snap.docs.filter(d => !staff.has(d.id)).map(userDoc => ({ ...userDoc.data(), id: userDoc.id } as ProUser)));
    } catch (error) {
      console.error('Error loading Pro users:', error);
      setMessage('Could not load Pro students.');
      toast.error('Could not load Pro students.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const stats = useMemo(() => {
    const active = users.filter(isActive);
    const expiring = active.filter((user) => {
      const expiry = expiryDate(user);
      if (!expiry) return false;
      const days = (expiry.getTime() - Date.now()) / 86400000;
      return days <= 7;
    });
    return {
      total: users.length,
      active: active.length,
      expiring: expiring.length,
      autoRenew: users.filter((user) => user.autoRenew).length,
    };
  }, [users]);

  const handleSearch = async () => {
    const queryText = search.trim().toLowerCase();
    if (queryText.length < 2) {
      setMessage('Type at least 2 letters of their name or email.');
      return;
    }
    setSearching(true);
    setMessage('');
    try {
      const snap = await getDocs(collection(db, 'users'));
      const found = snap.docs
        .map(userDoc => ({ id: userDoc.id, ...userDoc.data() } as ProUser))
        .filter((user) => {
          const haystack = `${user.name || ''} ${user.displayName || ''} ${user.email || ''}`.toLowerCase();
          return haystack.includes(queryText);
        })
        .slice(0, 8);
      setMatches(found);
      if (!found.length) setMessage('No account matched that name or email.');
    } catch (error) {
      console.error(error);
      setMessage('Could not search accounts.');
    } finally {
      setSearching(false);
    }
  };

  const handleGrant = async (user: ProUser) => {
    const label = `${displayName(user)}${user.email ? ` (${user.email})` : ''}`;
    if (!confirm(`Give ${label} Semester Pro for ${semesterDays} days?\n\nThis does not charge them. It does not change students who already have Pro.`)) return;
    setWorkingId(user.id);
    setMessage('');
    try {
      const result = await postAdminAct('grant-pro', { userId: user.id });
      const nextExpiry = new Date(String(result.expiresAt || ''));
      setMessage(`${displayName(user)} is on Pro until ${format(nextExpiry, 'MMM d, yyyy')}.`);
      toast.success(`${displayName(user)} is on Pro`);
      setMatches(prev => prev.map(item => item.id === user.id ? { ...item, isPremium: true, premiumExpiresAt: { toDate: () => nextExpiry } } : item));
      await loadUsers();
    } catch (error) {
      console.error(error);
      setMessage('Could not upgrade this account.');
      toast.error('Could not upgrade this account.');
    } finally {
      setWorkingId(null);
    }
  };

  const handleExtend = async (user: ProUser) => {
    setWorkingId(user.id);
    setMessage('');
    try {
      const result = await postAdminAct('extend-pro', { userId: user.id });
      const nextExpiry = new Date(String(result.expiresAt || ''));
      setMessage(`Pro now runs until ${format(nextExpiry, 'MMM d, yyyy')} for ${displayName(user)}.`);
      toast.success(`Added ${semesterDays} days for ${displayName(user)}`);
      await loadUsers();
    } catch (error) {
      console.error(error);
      setMessage('Could not extend Pro.');
      toast.error('Could not extend Pro.');
    } finally {
      setWorkingId(null);
    }
  };

  const handleRevoke = async (user: ProUser) => {
    const label = `${displayName(user)}${user.email ? ` (${user.email})` : ''}`;
    if (!confirm(`Remove Pro from ${label}?\n\nThey go back to the free plan. Their account stays. Auto-renew turns off, so they will not be charged again.`)) {
      return;
    }
    setWorkingId(user.id);
    setMessage('');
    try {
      await postAdminAct('revoke-pro', { userId: user.id });
      setMessage(`${displayName(user)} is back on the free plan.`);
      toast.success(`${displayName(user)} is back on the free plan`);
      await loadUsers();
    } catch (error) {
      console.error(error);
      setMessage('Could not remove Pro.');
      toast.error('Could not remove Pro.');
    } finally {
      setWorkingId(null);
    }
  };

  const handleRemind = async (user: ProUser) => {
    setWorkingId(user.id);
    setMessage('');
    try {
      await addDoc(collection(db, schoolPath(schoolOfProfile(user),'notifications')), {
        title: 'Time to renew PaperStack Pro',
        body: 'Your exam timetable and reminders stay on if you renew. Open Profile and tap Renew Pro.',
        type: 'alert',
        target: 'user',
        targetId: user.id,
        createdAt: serverTimestamp(),
        source: 'admin-renew',
        status: 'sent',
      });

      const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens : [];
      if (tokens.length && user.notificationSettings?.pushEnabled !== false) {
        await fetch('/api/send-push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` },
          body: JSON.stringify({
            title: 'Time to renew PaperStack Pro',
            body: 'Keep your exam timetable and reminders. Open Profile to renew.',
            tokens,
            data: { route: '/premium', kind: 'renew' },
          }),
        });
      }

      setMessage(`Renew reminder sent to ${displayName(user)}.`);
      toast.success(`Renew reminder sent to ${displayName(user)}`);
    } catch (error) {
      console.error(error);
      setMessage('Could not send reminder.');
      toast.error('Could not send reminder.');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-24">
      <PlatformFilter directory={directory} unknown="No school selected" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Crown className="w-7 h-7 text-primary" />
            <h1 className="text-3xl font-black text-foreground">Pro students</h1>
          </div>
          <p className="text-secondary text-sm">The school filter applies to the Pro list and totals. Account search covers all schools.</p>
        </div>
        <button
          onClick={() => void loadUsers()}
          className="h-12 px-5 rounded-xl border border-border text-xs font-bold uppercase tracking-widest flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Pro students', stats.total],
          ['Active now', stats.active],
          ['Ending in 7 days', stats.expiring],
          ['Auto-renew on', stats.autoRenew],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-card border border-border rounded-2xl p-5">
            <div className="text-2xl font-black text-foreground"><CountUp value={Number(value) || 0} /></div>
            <div className="text-[10px] font-bold text-secondary uppercase tracking-widest mt-1">{label}</div>
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-[2rem] p-6 space-y-4">
        <h2 className="text-lg font-black text-foreground">Gift code</h2>
        <p className="text-sm text-secondary">Create a Semester code, or void one that has not been used.</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={giftEmail} onChange={(event) => setGiftEmail(event.target.value)} placeholder="Recipient email, optional" className="flex-1 h-12 px-4 bg-muted/30 border border-border rounded-xl text-sm outline-none" />
          <button type="button" className="pressable h-12 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold" onClick={() => void postAdminAct('create-gift', { planId: 'semester', recipientEmail: giftEmail }).then((result) => setGiftCode(String(result.code || ''))).catch(() => toast.error('Could not create a gift code.'))}>Create code</button>
        </div>
        {giftCode && <p className="text-sm font-semibold text-foreground">Code: {giftCode}</p>}
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={voidCode} onChange={(event) => setVoidCode(event.target.value)} placeholder="Code to void" className="flex-1 h-12 px-4 bg-muted/30 border border-border rounded-xl text-sm outline-none" />
          <button type="button" className="pressable h-12 px-4 rounded-xl bg-muted text-sm font-bold" onClick={() => void postAdminAct('void-gift', { code: voidCode }).then(() => { setVoidCode(''); toast.success('Gift code voided'); }).catch(() => toast.error('Could not void that code.'))}>Void code</button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-[2rem] p-6 space-y-4">
        <div className="flex items-center gap-2 text-foreground">
          <UserPlus className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-black">Upgrade an existing student</h2>
        </div>
        <p className="text-sm text-secondary">Search by name or email. This gives them {semesterDays} days of Semester Pro without charging them. A paid Semester lasts until their exams when those dates exist.</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void handleSearch(); }}
            placeholder="Name or email"
            className="flex-1 h-12 px-4 bg-muted/30 border border-border rounded-xl text-sm font-medium outline-none focus:border-primary/40"
          />
          <button
            type="button"
            onClick={() => void handleSearch()}
            disabled={searching}
            className="h-12 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Find
          </button>
        </div>
        {matches.length > 0 && (
          <div className="space-y-3">
            {matches.map((user) => (
              <div key={user.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border rounded-2xl p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar user={{ uid: user.id, name: displayName(user), avatar: user.avatar, avatarMode: user.avatarMode }} size={36} pro={isActive(user)} />
                  <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-black text-foreground truncate">{displayName(user)}</span>
                    {isActive(user) && <ProBadge />}
                  </div>
                  <div className="text-xs text-secondary truncate">{user.email || 'No email'}</div>
                  <div className="text-[11px] text-secondary font-bold mt-1">
                    {directory.label(enrollment(user))} · {departmentName(user)} · {user.level || 'No level'} · {isActive(user) ? 'Already Pro' : 'Free'}
                  </div>
                </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGrant(user)}
                  disabled={workingId === user.id}
                  className="h-10 px-4 rounded-xl bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-widest disabled:opacity-50"
                >
                  {isActive(user) ? `Add ${semesterDays} days` : 'Make Pro'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {message && (
        <div className="bg-primary/5 border border-primary/10 text-primary text-xs font-bold rounded-2xl px-4 py-3">
          {message}
        </div>
      )}

      {loading ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : users.length === 0 ? (
        <div className="py-20 text-center border border-dashed border-border rounded-[2rem]">
          <p className="text-secondary text-sm">No Pro students right now. They show up here after a payment or a grant.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {users.map((user) => {
            const expiry = expiryDate(user);
            const active = isActive(user);
            const busy = workingId === user.id;
            return (
              <div key={user.id} className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <UserAvatar user={{ uid: user.id, name: displayName(user), avatar: user.avatar, avatarMode: user.avatarMode }} size={40} pro={active} />
                  <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-black text-foreground truncate">{displayName(user)}</span>
                    {active && <ProBadge />}
                  </div>
                  <div className="text-xs text-secondary truncate">{user.email || 'No email'}</div>
                  <div className="text-[11px] text-secondary mt-2 font-bold">
                    {directory.label(enrollment(user))} · {departmentName(user)} · {user.level || 'No level'} · {active ? 'Active' : 'Ended'}
                    {expiry ? ` · until ${format(expiry, 'MMM d, yyyy')}` : ''}
                    {user.autoRenew ? ' · Auto-renew on' : ''}
                    {user.paystackCardLast4 ? ` · Card ${user.paystackCardLast4}` : ''}
                  </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void handleExtend(user)}
                    disabled={busy}
                    className="h-10 px-4 rounded-xl bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add {semesterDays} days
                  </button>
                  <button
                    onClick={() => void handleRemind(user)}
                    disabled={busy}
                    className="h-10 px-4 rounded-xl border border-border text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Remind to renew
                  </button>
                  <button
                    onClick={() => void handleRevoke(user)}
                    disabled={busy}
                    className="h-10 px-4 rounded-xl border border-red-500/30 text-red-600 bg-red-500/10 text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Remove Pro
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
