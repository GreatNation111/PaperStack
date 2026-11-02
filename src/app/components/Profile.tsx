
import { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, Edit, Moon, Sun, Crown, LogOut, Loader2, MessageCircle, Bell, BellOff, User, Smartphone, Check, GraduationCap } from 'lucide-react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { useUserProfile, updateUserProfile, useDepartments, useContributors, getPremiumExpiryDate, hasSavedCard, type NotificationSwipeAction } from '@/hooks/useData';
import { userFacingError } from '@/utils/userFacingError';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { updateDoc, doc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db } from '@/lib/firebase';
import { getDepartmentOptions } from '@/data/curriculum';
import { CommunityInviteCard } from './CommunityInviteCard';

interface ProfileProps {
  userName: string;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onSignOut: () => void;
}

const notificationActionOptions: { value: NotificationSwipeAction; label: string }[] = [
  { value: 'markRead', label: 'Mark as read' },
  { value: 'delete', label: 'Delete' },
  { value: 'none', label: 'No action' },
];

function GestureControl({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: NotificationSwipeAction;
  disabled: boolean;
  onChange: (action: NotificationSwipeAction) => void;
}) {
  return (
    <div>
      <div className="text-xs font-semibold text-secondary mb-2">{label}</div>
      <div className="grid grid-cols-3 gap-2">
        {notificationActionOptions.map(option => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            disabled={disabled || value === option.value}
            className={`h-10 rounded-lg border px-2 text-xs font-semibold transition-all ${
              value === option.value
                ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                : 'border-border bg-muted/30 text-secondary hover:text-foreground hover:border-primary/40'
            } disabled:opacity-100`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Detect iOS (Safari-based) vs Android/other */
function getInstallPlatform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

export function Profile({ userName: initialName, isDarkMode, onToggleDarkMode, onSignOut }: ProfileProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const { departments } = useDepartments();
  const { contributors } = useContributors();

  const [isEditingAvatar, setIsEditingAvatar] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savingNotificationSettings, setSavingNotificationSettings] = useState(false);
  const [savingAutoRenew, setSavingAutoRenew] = useState(false);
  const [subscriptionMessage, setSubscriptionMessage] = useState('');
  const [isNotificationSettingsOpen, setIsNotificationSettingsOpen] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [isInstallOpen, setIsInstallOpen] = useState(false);
  const installPlatform = getInstallPlatform();

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    departmentId: '',
    level: '',
    programme: '',
    option: '',
  });

  // Init form when profile loads, preserving unsaved keystrokes if currently editing
  useEffect(() => {
    if (profile && !isEditingDetails) {
      setFormData({
        name: profile.name || user?.displayName || '',
        departmentId: profile.departmentId || '',
        level: profile.level || '',
        programme: profile.programme || '',
        option: profile.option || '',
      });
    }
  }, [profile, isEditingDetails, user?.displayName]);

  // Avatars - Using DiceBear API for Memoji-style avatars
  const avatarSeeds = ['Leo', 'Willow', 'Max', 'Bella', 'Charlie', 'Daisy'];

  // Legacy support: if avatar is one of the old icon names, it will just generate a unique avatar based on that string, 
  // which works fine.
  const selectedAvatar = profile?.avatar || 'Leo';
  const avatarUrl = (seed: string) => `https://api.dicebear.com/9.x/avataaars/svg?seed=${seed}&backgroundColor=b6e3f4,c0aede,d1d4f9`;

  const handleUpdateAvatar = async (key: string) => {
    if (!user) return;
    try {
      await updateUserProfile(user.uid, { avatar: key });
      if (userContributor?.id) {
        try {
          await updateDoc(doc(db, 'contributors', userContributor.id), {
            avatar: key
          });
        } catch (error) {
          console.error('Error syncing contributor avatar:', error);
        }
      }
      setIsEditingAvatar(false);
    } catch (error) {
      console.error('Error updating avatar:', error);
      setSaveError(userFacingError(error, 'Could not update your avatar. Try again.'));
    }
  };

  const handleSaveDetails = async () => {
    if (!user || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const trimmedName = formData.name.trim();
      const updates: Record<string, any> = {
        departmentId: formData.departmentId,
        department: departments.find(d => d.id === formData.departmentId)?.name || '',
        level: formData.level,
        programme: formData.programme || '',
        option: formData.option || '',
        profileIncomplete: false,
      };

      if (trimmedName) {
        updates.name = trimmedName;
      }

      // 1. Immediately write to Firestore so local onSnapshot listeners fire instantly
      await updateUserProfile(user.uid, updates);

      // 2. Concurrently sync to Firebase Auth user in background without blocking UI
      if (trimmedName && trimmedName !== user.displayName) {
        updateProfile(user, { displayName: trimmedName }).catch((err) => {
          console.warn('Could not sync displayName to Firebase Auth user:', err);
        });
      }

      // 3. Concurrently sync to contributors collection if user is a contributor
      if (userContributor?.id && trimmedName && trimmedName !== userContributor.name) {
        updateDoc(doc(db, 'contributors', userContributor.id), {
          name: trimmedName
        }).catch((err) => {
          console.warn('Could not sync contributor name:', err);
        });
      }

      // 4. Smoothly close the edit panel and provide immediate native feedback
      setIsEditingDetails(false);
      setSaveSuccess('Profile updated successfully');
      window.setTimeout(() => setSaveSuccess(''), 2500);
    } catch (e: any) {
      console.error('Error saving profile details:', e);
      setSaveError(userFacingError(e, 'Could not save your department and option. Sign in again and try once more.'));
    } finally {
      setSaving(false);
    }
  };

  const currentDepartmentName = departments.find(d => d.id === profile?.departmentId)?.name || 'Select Department';
  const selectedDepartmentName = departments.find(d => d.id === formData.departmentId)?.name;
  const curriculumChoices = getDepartmentOptions(selectedDepartmentName, formData.programme || null);
  const displayName = profile?.name || user?.displayName || initialName;
  const notificationSettings = {
    pushEnabled: profile?.notificationSettings?.pushEnabled !== false,
    swipeRightAction: profile?.notificationSettings?.swipeRightAction || 'markRead',
    swipeLeftAction: profile?.notificationSettings?.swipeLeftAction || 'delete',
  };

  const userContributor = contributors.find(c => (user?.uid && c.id === user.uid) || c.name === displayName);

  useEffect(() => {
    if (!userContributor?.id || !profile?.avatar || userContributor.avatar === profile.avatar) return;

    updateDoc(doc(db, 'contributors', userContributor.id), {
      avatar: profile.avatar
    }).catch(error => {
      console.error('Error syncing contributor avatar:', error);
    });
  }, [profile?.avatar, userContributor?.avatar, userContributor?.id]);

  const handleBecomeContributor = () => {
    const msg = `Hello, I'd like to become a contributor on PaperStack.%0A%0AName: ${displayName}%0ADepartment: ${currentDepartmentName}%0ALevel: ${formData.level || 'Not set'}`;
    window.open(`https://wa.me/2349151782993?text=${msg}`, '_blank');
  };

  const saveNotificationSettings = async (nextSettings: typeof notificationSettings) => {
    if (!user) return;
    await updateUserProfile(user.uid, {
      notificationSettings: {
        ...profile?.notificationSettings,
        ...nextSettings,
      },
    });
  };

  const handleTogglePushNotifications = async () => {
    if (!user || savingNotificationSettings) return;

    const nextPushEnabled = !notificationSettings.pushEnabled;
    setSavingNotificationSettings(true);
    setNotificationMessage('');

    try {
      if (nextPushEnabled) {
        if (!('Notification' in window)) {
          setNotificationMessage('Push notifications are not supported on this browser.');
          return;
        }

        const token = await requestNotificationPermissionAndSaveToken(user.uid);
        if (!token && Notification.permission !== 'granted') {
          setNotificationMessage('Notifications are blocked in your browser settings.');
          return;
        }

        localStorage.removeItem('hideNotificationBanner');
      }

      await saveNotificationSettings({
        ...notificationSettings,
        pushEnabled: nextPushEnabled,
      });

      setNotificationMessage(nextPushEnabled ? 'Push notifications are on.' : 'Push notifications are off.');
      window.setTimeout(() => setNotificationMessage(''), 2200);
    } catch (error) {
      console.error('Error updating notification settings:', error);
      setNotificationMessage('Could not update notification settings.');
    } finally {
      setSavingNotificationSettings(false);
    }
  };

  const handleUpdateSwipeGesture = async (key: 'swipeRightAction' | 'swipeLeftAction', action: NotificationSwipeAction) => {
    if (!user || savingNotificationSettings) return;

    setSavingNotificationSettings(true);
    setNotificationMessage('');

    try {
      await saveNotificationSettings({
        ...notificationSettings,
        [key]: action,
      });
      setNotificationMessage('Notification gestures updated.');
      window.setTimeout(() => setNotificationMessage(''), 1800);
    } catch (error) {
      console.error('Error updating notification gestures:', error);
      setNotificationMessage('Could not update notification gestures.');
    } finally {
      setSavingNotificationSettings(false);
    }
  };

  const premiumFeatures = [
    'Your exams, organized automatically',
    'Never forget what you\'re writing today',
    'See questions that keep appearing across papers',
    'Keep your entire semester in one place',
    'Save papers for offline reading',
  ];

  const expiryDate = getPremiumExpiryDate(profile);
  const savedCard = hasSavedCard(profile);

  const handleToggleAutoRenew = async () => {
    if (!user || savingAutoRenew) return;
    if (!savedCard && !profile?.autoRenew) {
      setSubscriptionMessage('Pay once with a card, then you can turn auto-renew on.');
      return;
    }
    setSavingAutoRenew(true);
    setSubscriptionMessage('');
    try {
      await updateUserProfile(user.uid, { autoRenew: !profile?.autoRenew });
      setSubscriptionMessage(profile?.autoRenew ? 'Auto-renew is off. You can still renew from here.' : 'Auto-renew is on. We will charge your saved card every 3 months.');
      window.setTimeout(() => setSubscriptionMessage(''), 2500);
    } catch (error) {
      console.error('Error updating auto-renew:', error);
      setSubscriptionMessage('Could not update auto-renew.');
    } finally {
      setSavingAutoRenew(false);
    }
  };



  return (
    <div className="pb-24 min-h-screen">
      <div className="px-6 py-8">
        {/* Profile Header */}
        <div className="relative mb-8">
          <div className="flex flex-col items-center">
            <div className="relative mb-4">
              <div className="w-24 h-24 rounded-full bg-muted border-4 border-background shadow-xl overflow-hidden">
                <img
                  src={avatarUrl(selectedAvatar)}
                  alt="Profile Avatar"
                  className="w-full h-full object-cover"
                />
              </div>
              <button
                onClick={() => setIsEditingAvatar(!isEditingAvatar)}
                className="absolute bottom-0 right-0 w-8 h-8 bg-card border-2 border-background rounded-full flex items-center justify-center shadow-lg"
              >
                <Edit className="w-4 h-4 text-foreground" strokeWidth={2} />
              </button>
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-1">{displayName}</h2>
            <p className="text-base text-secondary">{profile?.departmentId ? currentDepartmentName : 'No Department'} • {profile?.level || 'No Level'}</p>
          </div>

          <AnimatePresence>
            {isEditingAvatar && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-6 bg-card border border-border rounded-2xl p-5"
              >
                <h3 className="text-sm font-semibold text-foreground mb-3">Choose Avatar</h3>
                <div className="flex gap-3 justify-center flex-wrap">
                  {avatarSeeds.map((seed) => {
                    return (
                      <button
                        key={seed}
                        onClick={() => handleUpdateAvatar(seed)}
                        className={`w-14 h-14 rounded-full flex items-center justify-center transition-all overflow-hidden border-2 ${selectedAvatar === seed
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-transparent hover:border-border'
                          }`}
                      >
                        <img
                          src={avatarUrl(seed)}
                          alt={seed}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Edit Details Logic */}
        <AnimatePresence>
          {isEditingDetails && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-8 overflow-hidden"
            >
              <div className="bg-card border border-border rounded-xl p-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-secondary mb-1.5 block">Display Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary" strokeWidth={1.5} />
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveDetails();
                        }
                      }}
                      placeholder="Your name"
                      className="w-full bg-muted/50 border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                  {displayName.trim().toLowerCase() === 'student' && (
                    <p className="text-[11px] text-amber-500 mt-1.5 font-medium">Your name is showing as "Student" — update it here!</p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary mb-1.5 block">Department</label>
                  <select
                    value={formData.departmentId}
                    onChange={(e) => setFormData({ ...formData, departmentId: e.target.value, programme: '', option: '' })}
                    className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="">Select Department</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                {curriculumChoices.programmes.length > 1 && (
                  <div>
                    <label className="text-xs font-semibold text-secondary mb-1.5 block">Programme</label>
                    <select
                      value={formData.programme}
                      onChange={(e) => setFormData({ ...formData, programme: e.target.value, option: '' })}
                      className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                    >
                      <option value="">Select programme</option>
                      {curriculumChoices.programmes.map(programme => <option key={programme} value={programme}>{programme}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-xs font-semibold text-secondary mb-1.5 block">Level</label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                    className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="">Select Level</option>
                    {['100L', '200L', '300L', '400L'].map(l => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                {curriculumChoices.options.length > 0 && (
                  <div>
                    <label className="text-xs font-semibold text-secondary mb-1.5 block">Option</label>
                    <select
                      value={formData.option}
                      onChange={(e) => setFormData({ ...formData, option: e.target.value })}
                      className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                    >
                      <option value="">Select option</option>
                      {curriculumChoices.options.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                    <p className="mt-1 text-[11px] text-secondary">Only choose an option if it applies to your programme.</p>
                  </div>
                )}
                {saveError && (
                  <p className="text-xs text-red-500 font-medium">{saveError}</p>
                )}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingDetails(false);
                      setSaveError('');
                    }}
                    className="flex-1 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDetails}
                    disabled={saving}
                    className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {saving && <Loader2 className="w-3 h-3 animate-spin" />}
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Success toast notification */}
        <AnimatePresence>
          {saveSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -6, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -6, height: 0 }}
              className="mb-4 overflow-hidden"
            >
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-500 flex-shrink-0" strokeWidth={2.5} />
                <span>{saveSuccess}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Settings List */}
        <div className="space-y-3 mb-8">
          {!isEditingDetails && (
            <button
              onClick={() => setIsEditingDetails(true)}
              className="w-full bg-card border border-border rounded-xl p-4 flex items-center justify-between hover:border-primary transition-all"
            >
              <div className="text-left">
                <span className="font-medium text-foreground block">Profile Details</span>
                <span className="text-xs text-secondary">Name, department, and level</span>
              </div>
              <ChevronRight className="w-5 h-5 text-secondary" strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/academic')}
            className="w-full bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-4 text-left hover:border-primary transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-5 h-5 text-primary" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <span className="font-medium text-foreground block">Academic Space</span>
                <span className="text-xs text-secondary">Results, GPA, CGPA, and study progress</span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-secondary flex-shrink-0" strokeWidth={2} />
          </button>

          <div className="w-full bg-card border border-border rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isDarkMode ? (
                <Moon className="w-5 h-5 text-foreground" strokeWidth={2} />
              ) : (
                <Sun className="w-5 h-5 text-foreground" strokeWidth={2} />
              )}
              <span className="font-medium text-foreground">Dark Mode</span>
            </div>
            <button
              onClick={onToggleDarkMode}
              className={`relative w-12 h-7 rounded-full transition-colors ${isDarkMode ? 'bg-primary' : 'bg-border'
                }`}
            >
              <div
                className={`absolute top-1 w-5 h-5 bg-card rounded-full transition-transform ${isDarkMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
              />
            </button>
          </div>

          <div className="w-full bg-card border border-border rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setIsNotificationSettingsOpen(open => !open)}
              className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-muted/30 transition-colors"
              aria-expanded={isNotificationSettingsOpen}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {notificationSettings.pushEnabled ? (
                    <Bell className="w-5 h-5 text-primary" strokeWidth={2} />
                  ) : (
                    <BellOff className="w-5 h-5 text-secondary" strokeWidth={2} />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="font-medium text-foreground block">Notifications</span>
                  <span className="text-xs text-secondary">
                    {notificationSettings.pushEnabled ? 'Push alerts enabled' : 'Push alerts paused'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <div className="w-px h-7 bg-border" />
                <ChevronDown
                  className={`w-4 h-4 text-secondary transition-transform ${isNotificationSettingsOpen ? 'rotate-180' : ''}`}
                  strokeWidth={2}
                />
                <span
                  role="switch"
                  aria-checked={notificationSettings.pushEnabled}
                  tabIndex={0}
                  onClick={(event) => {
                    event.stopPropagation();
                    void handleTogglePushNotifications();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      event.stopPropagation();
                      void handleTogglePushNotifications();
                    }
                  }}
                  className={`relative w-12 h-7 rounded-full transition-colors flex-shrink-0 ${
                    notificationSettings.pushEnabled ? 'bg-primary' : 'bg-border'
                  } ${savingNotificationSettings ? 'opacity-60' : ''}`}
                >
                  <span
                    className={`absolute top-1 w-5 h-5 bg-card rounded-full transition-transform flex items-center justify-center ${
                      notificationSettings.pushEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  >
                    {savingNotificationSettings && <Loader2 className="w-3 h-3 animate-spin text-secondary" />}
                  </span>
                </span>
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isNotificationSettingsOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="overflow-hidden border-t border-border"
                >
                  <div className="p-4 space-y-4">
                    <div className="space-y-3">
                      <GestureControl
                        label="Swipe right"
                        value={notificationSettings.swipeRightAction}
                        disabled={savingNotificationSettings}
                        onChange={(action) => handleUpdateSwipeGesture('swipeRightAction', action)}
                      />
                      <GestureControl
                        label="Swipe left"
                        value={notificationSettings.swipeLeftAction}
                        disabled={savingNotificationSettings}
                        onChange={(action) => handleUpdateSwipeGesture('swipeLeftAction', action)}
                      />
                    </div>

                    {notificationMessage && (
                      <p className="text-xs text-secondary">{notificationMessage}</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Install PaperStack */}
        <div className="w-full bg-card border border-border rounded-xl overflow-hidden mb-3">
          <button
            type="button"
            id="install-paperstack-btn"
            onClick={() => setIsInstallOpen(open => !open)}
            className="w-full p-4 flex items-center justify-between gap-4 text-left hover:bg-muted/30 transition-colors"
            aria-expanded={isInstallOpen}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Smartphone className="w-5 h-5 text-primary" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <span className="font-medium text-foreground block">Install PaperStack</span>
                <span className="text-xs text-secondary">
                  One tap to your past questions — always
                </span>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-secondary flex-shrink-0 transition-transform ${isInstallOpen ? 'rotate-180' : ''}`}
              strokeWidth={2}
            />
          </button>

          <AnimatePresence initial={false}>
            {isInstallOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="overflow-hidden border-t border-border"
              >
                <div className="p-4 space-y-5">
                  <p className="text-sm text-secondary leading-relaxed">
                    Install PaperStack as an app and it's always one tap away — no searching, no browser, straight to your papers.
                  </p>

                  {/* iOS Instructions */}
                  {(installPlatform === 'ios' || installPlatform === 'desktop') && (
                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">🍎</span>
                        <p className="text-xs font-black text-foreground uppercase tracking-widest">iPhone / iPad</p>
                      </div>
                      <ol className="space-y-2 text-sm text-secondary mb-4">
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">1.</span>Open PaperStack in <strong className="text-foreground">Safari</strong>.</li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">2.</span>Tap the <strong className="text-foreground">Share</strong> icon (the square with the arrow pointing up).</li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">3.</span>Scroll down and tap <strong className="text-foreground">"Add to Home Screen."</strong></li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">4.</span>Tap <strong className="text-foreground">Add</strong> — done.</li>
                      </ol>
                      <div className="rounded-xl overflow-hidden border border-border">
                        <img
                          src="/ios-guide.png"
                          alt="iOS install guide — Safari share menu showing Add to Home Screen"
                          className="w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    </div>
                  )}

                  {/* Android Instructions */}
                  {(installPlatform === 'android' || installPlatform === 'desktop') && (
                    <div className={installPlatform === 'desktop' ? 'pt-4 border-t border-border' : ''}>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base">🤖</span>
                        <p className="text-xs font-black text-foreground uppercase tracking-widest">Android</p>
                      </div>
                      <ol className="space-y-2 text-sm text-secondary mb-4">
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">1.</span>Open PaperStack in <strong className="text-foreground">Chrome</strong> (or your browser).</li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">2.</span>Tap the <strong className="text-foreground">menu</strong> (three dots, top-right).</li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">3.</span>Select <strong className="text-foreground">"Install app"</strong> or <strong className="text-foreground">"Add to Home screen."</strong></li>
                        <li className="flex gap-2"><span className="text-primary font-bold flex-shrink-0">4.</span>Tap <strong className="text-foreground">Install</strong> — done.</li>
                      </ol>
                      <div className="rounded-xl overflow-hidden border border-border">
                        <img
                          src="/android-guide.png"
                          alt="Android install guide — Chrome browser menu showing Install app"
                          className="w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-secondary/70 leading-relaxed">
                    Once installed, PaperStack opens full-screen like a native app. Notifications work where your device supports them.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Premium Card */}
        <div className="bg-gradient-to-br from-primary to-accent rounded-[2.5rem] p-8 mb-8 text-primary-foreground relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-8 opacity-20 rotate-12 group-hover:rotate-0 transition-transform duration-500">
            <Crown className="w-16 h-16" />
          </div>
          <div className="relative z-10">
            <div className="flex items-start gap-3 mb-6">
              <Crown className="w-8 h-8 flex-shrink-0" strokeWidth={2.5} />
              <div>
                <h3 className="text-xl font-black mb-1 uppercase tracking-tight">PaperStack Pro</h3>
                <p className="text-xs text-primary-foreground/80 font-bold uppercase tracking-widest">
                  {profile?.isPremium
                    ? (expiryDate ? `Active until ${format(expiryDate, 'MMM d, yyyy')}` : 'Active')
                    : 'Your personal exam assistant'}
                </p>
              </div>
            </div>
            <ul className="space-y-3 mb-8">
              {premiumFeatures.map((feature, index) => (
                <li key={index} className="text-xs font-bold uppercase tracking-wider flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary-foreground" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            {profile?.isPremium && (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={handleToggleAutoRenew}
                  disabled={savingAutoRenew}
                  className="w-full h-12 bg-white/10 border border-white/20 text-primary-foreground rounded-2xl font-bold text-xs uppercase tracking-widest disabled:opacity-60"
                >
                  {savingAutoRenew ? 'Saving…' : profile.autoRenew ? 'Turn auto-renew off' : 'Turn auto-renew on'}
                </button>
                <p className="text-[11px] text-primary-foreground/75 mt-3 leading-relaxed">
                  {savedCard
                    ? `Saved card ending in ${profile.paystackCardLast4}. Auto-renew charges every 3 months.`
                    : 'Auto-renew needs a card. Pay once with a card, then you can switch it on.'}
                </p>
                {subscriptionMessage && (
                  <p className="text-[11px] text-primary-foreground mt-2">{subscriptionMessage}</p>
                )}
              </div>
            )}
            <button
              onClick={() => navigate('/premium')}
              className="w-full h-14 bg-card text-primary rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-black/10"
            >
              {profile?.isPremium ? 'Renew Pro' : 'Get Pro'}
            </button>
          </div>
        </div>

        {/* Contributions */}
        <div className="mb-8">
          <h2 className="text-xl font-bold text-foreground mb-4">Your Contributions</h2>

          {/* Explanation Text */}
          {!userContributor && (
            <div className="bg-primary/5 rounded-xl p-4 mb-4 border border-primary/10">
              <p className="text-sm text-secondary leading-relaxed">
                Contributors are students who help upload past questions and solutions.
                Join our team to help others study and earn badges!
              </p>
            </div>
          )}

          {userContributor ? (
            <div className="space-y-3 mb-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-card border border-border rounded-xl p-4 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-foreground mb-1">Total Uploads</div>
                  <div className="text-sm text-secondary">
                    {userContributor.department}
                  </div>
                </div>
                <div className="px-3 py-1 bg-accent/10 text-accent text-sm font-medium rounded-lg">
                  {userContributor.contributionCount || 0}
                </div>
              </motion.div>
            </div>
          ) : (
            <button
              onClick={handleBecomeContributor}
              className="w-full h-12 border-2 border-primary text-primary rounded-xl font-semibold hover:bg-primary/5 transition-all flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-5 h-5" />
              Become a Contributor
            </button>
          )}
        </div>

        {/* WhatsApp Student Community Invitation Card */}
        <CommunityInviteCard userId={user?.uid} />

        {/* Footer Links */}
        <div className="space-y-3">
          <button
            onClick={() => navigate('/help')}
            className="w-full bg-card border border-border rounded-xl p-4 flex items-center justify-between hover:border-primary transition-all"
          >
            <span className="font-medium text-foreground">Help & Support</span>
            <ChevronRight className="w-5 h-5 text-secondary" strokeWidth={2} />
          </button>

          <button
            onClick={() => navigate('/terms')}
            className="w-full bg-card border border-border rounded-xl p-4 flex items-center justify-between hover:border-primary transition-all"
          >
            <span className="font-medium text-foreground">Terms & Privacy</span>
            <ChevronRight className="w-5 h-5 text-secondary" strokeWidth={2} />
          </button>

          <button
            onClick={onSignOut}
            className="w-full bg-card border border-destructive/20 rounded-xl p-4 flex items-center justify-center gap-2 hover:bg-destructive/5 transition-all"
          >
            <LogOut className="w-5 h-5 text-destructive" strokeWidth={2} />
            <span className="font-medium text-destructive">Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
