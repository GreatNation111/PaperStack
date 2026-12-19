import { StudentHeader } from './StudentHeader';

import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Bell, ChevronRight, Crown, Gift, GraduationCap, LogOut, Loader2, Moon, Upload, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { useUserProfile, updateUserProfile, useDepartments, useContributors, getPremiumExpiryDate, hasSavedCard, type NotificationSwipeAction } from '@/hooks/useData';
import { userFacingError } from '@/utils/userFacingError';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { lightHaptic } from '@/lib/haptics';
import { isNativeApp } from '@/native/platform';
import { DeleteAccountButton } from '@/native/DeleteAccountButton';
import { InviteFriends } from '@/app/components/InviteFriends';
import { claimReferral, fetchInvite, inviteMessage, nativeShare, openWhatsApp, type InviteLink } from '@/lib/growthClient';
import { updateDoc, doc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db } from '@/lib/firebase';
import { getDepartmentOptions } from '@/data/curriculum';
import { CommunityInviteCard } from './CommunityInviteCard';
import { ProfileExtras } from './ProfileExtras';
import { InstallPaperStackRow } from './InstallPaperStackSheet';
import { ProPlanSheet, proStatusCopy } from './ProPlanSheet';
import { SpringSheet } from './settings/SpringSheet';
import { SettingsRow, SettingsSection, SettingsToggleRow, SETTINGS_STROKE, settingsIconClass } from './settings/SettingsList';
import { LOG_OUT_LABEL } from '@/copy/logout';
import { isPhotoUrl, portraitSource } from '@/lib/avatar';
import { ProfilePhotoMenu } from './ProfilePhotoMenu';

import { useProSince } from '@/app/hooks/useProSince';
import { removeUserAvatar, uploadUserAvatar } from '@/lib/avatarUpload';
import { toast } from '@/lib/toast';
import { WHATSAPP_URL } from '@/lib/siteConfig';

const AvatarCropDialog = lazy(() => import('./AvatarCropDialog'));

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

export function Profile({ userName: initialName, isDarkMode, onToggleDarkMode, onSignOut }: ProfileProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const { departments } = useDepartments();
  const { contributors } = useContributors();

  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savingNotificationSettings, setSavingNotificationSettings] = useState(false);
  const [savingAutoRenew, setSavingAutoRenew] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [proSheetOpen, setProSheetOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoBusyRef = useRef(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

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

  const closeCrop = () => {
    setCropSrc((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  };

  const openCropFromFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a photo.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error('That photo is too large. Try a smaller one.');
      return;
    }
    setCropSrc((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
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
      try {
        const idToken = await user.getIdToken();
        void claimReferral(idToken);
      } catch {
        // The profile is saved. The invite reward can be claimed next time.
      }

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
      toast.success('Profile updated');
    } catch (e: any) {
      console.error('Error saving profile details:', e);
      const message = userFacingError(e, 'Could not save your department and option. Sign in again and try once more.');
      setSaveError(message);
      toast.error({ title: 'Could not save profile', description: message });
    } finally {
      setSaving(false);
    }
  };

  const currentDepartmentName = departments.find(d => d.id === profile?.departmentId)?.name || 'Select Department';
  const selectedDepartmentName = departments.find(d => d.id === formData.departmentId)?.name;
  const curriculumChoices = getDepartmentOptions(selectedDepartmentName, formData.programme || null);
  const displayName = profile?.name || user?.displayName || initialName;
  const proSince = useProSince(user?.uid, Boolean(profile?.isPremium), profile?.premiumStartedAt);
  const notificationSettings = {
    pushEnabled: profile?.notificationSettings?.pushEnabled !== false,
    remindersEnabled: profile?.notificationSettings?.remindersEnabled !== false,
    swipeRightAction: profile?.notificationSettings?.swipeRightAction || 'markRead',
    swipeLeftAction: profile?.notificationSettings?.swipeLeftAction || 'delete',
  };
  const [invite, setInvite] = useState<InviteLink | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void user.getIdToken().then((token) => fetchInvite(token)).then((next) => {
      if (!cancelled && next) setInvite(next);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  const shareInvite = (kind: 'whatsapp' | 'native') => {
    if (!invite?.url) return;
    const message = inviteMessage(invite.url);
    if (kind === 'whatsapp') {
      openWhatsApp(message);
      return;
    }
    void nativeShare('PaperStack', message, invite.url);
  };

  const userContributor = contributors.find(c => (user?.uid && c.id === user.uid) || c.name === displayName);

  useEffect(() => {
    if (!userContributor?.id) return;
    const subject = {
      uid: user?.uid,
      avatar: profile?.avatar,
      photoURL: user?.photoURL,
      avatarMode: profile?.avatarMode,
    };
    const next = portraitSource(subject) === 'upload' && isPhotoUrl(profile?.avatar) ? profile.avatar.trim() : '';
    const current = isPhotoUrl(userContributor.avatar) ? userContributor.avatar.trim() : '';
    if (next === current || (!next && !current)) return;

    updateDoc(doc(db, 'contributors', userContributor.id), {
      avatar: next
    }).catch(error => {
      console.error('Error syncing contributor avatar:', error);
    });
  }, [profile?.avatar, profile?.avatarMode, user?.photoURL, user?.uid, userContributor?.avatar, userContributor?.id]);

  const handleBecomeContributor = () => {
    const msg = `Hello, I'd like to become a contributor on PaperStack.%0A%0AName: ${displayName}%0ADepartment: ${currentDepartmentName}%0ALevel: ${formData.level || 'Not set'}`;
    window.open(`${WHATSAPP_URL}?text=${msg}`, '_blank');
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
    lightHaptic();
    setSavingNotificationSettings(true);

    try {
      if (nextPushEnabled) {
        if (!isNativeApp() && !('Notification' in window)) {
          toast.error('Push notifications are not supported on this browser.');
          return;
        }

        const token = await requestNotificationPermissionAndSaveToken(user.uid);
        if (!token && (isNativeApp() || Notification.permission !== 'granted')) {
          toast.error(isNativeApp()
            ? 'Notifications are blocked in your device settings.'
            : 'Notifications are blocked in your browser settings.');
          return;
        }

        localStorage.removeItem('hideNotificationBanner');
      }

      await saveNotificationSettings({
        ...notificationSettings,
        pushEnabled: nextPushEnabled,
      });

      toast.success(nextPushEnabled ? 'Push notifications are on' : 'Push notifications are off');
    } catch (error) {
      console.error('Error updating notification settings:', error);
      toast.error('Could not update notification settings.');
    } finally {
      setSavingNotificationSettings(false);
    }
  };

  const handleUpdateSwipeGesture = async (key: 'swipeRightAction' | 'swipeLeftAction', action: NotificationSwipeAction) => {
    if (!user || savingNotificationSettings) return;

    setSavingNotificationSettings(true);

    try {
      await saveNotificationSettings({
        ...notificationSettings,
        [key]: action,
      });
      toast.success('Notification gestures updated');
    } catch (error) {
      console.error('Error updating notification gestures:', error);
      toast.error('Could not update notification gestures.');
    } finally {
      setSavingNotificationSettings(false);
    }
  };

  const portrait = {
    uid: user?.uid,
    name: displayName,
    avatar: profile?.avatar,
    photoURL: user?.photoURL,
    avatarMode: profile?.avatarMode,
  };
  const source = portraitSource(portrait);
  const hasUploadedPhoto = isPhotoUrl(profile?.avatar);
  const hasGooglePhoto = isPhotoUrl(user?.photoURL);

  const runPhotoChange = async (work: () => Promise<void>, messages: { loading: string; success: string }) => {
    if (!user || photoBusyRef.current) return;
    photoBusyRef.current = true;
    setPhotoMenuOpen(false);
    setPhotoBusy(true);
    try {
      await toast.promise(work, {
        loading: messages.loading,
        success: messages.success,
        error: () => "Couldn't update your photo. Try again.",
      });
    } catch (error) {
      console.error(error);
    } finally {
      photoBusyRef.current = false;
      setPhotoBusy(false);
    }
  };

  const handleConfirmCrop = async (blob: Blob) => {
    if (!user) return;
    const previous = profile?.avatar;
    closeCrop();
    await runPhotoChange(
      async () => { await uploadUserAvatar(user.uid, blob, previous); },
      { loading: 'Saving your photo…', success: 'Profile photo updated' },
    );
  };

  const handleUseAvatar = () => {
    if (!user) return;
    const clearUpload = hasUploadedPhoto;
    void runPhotoChange(async () => {
      if (clearUpload) {
        await removeUserAvatar(user.uid, profile?.avatar, 'blob');
        return;
      }
      await updateUserProfile(user.uid, { avatarMode: 'blob' });
    }, { loading: 'Updating your photo…', success: 'Using your avatar' });
  };

  const handleUseGoogle = () => {
    if (!user) return;
    void runPhotoChange(
      () => updateUserProfile(user.uid, { avatarMode: 'google' }),
      { loading: 'Updating your photo…', success: 'Using your Google photo' },
    );
  };

  const handleRemovePhoto = () => {
    if (!user || !hasUploadedPhoto) return;
    void runPhotoChange(
      () => removeUserAvatar(user.uid, profile?.avatar, hasGooglePhoto ? 'google' : 'blob'),
      { loading: 'Removing your photo…', success: 'Photo removed' },
    );
  };

  const expiryDate = getPremiumExpiryDate(profile);
  const savedCard = hasSavedCard(profile);

  const handleToggleAutoRenew = async () => {
    if (!user || savingAutoRenew) return;
    if (!savedCard && !profile?.autoRenew) {
      toast.info({ title: 'Card needed', description: 'Pay once with a card, then you can turn auto-renew on.' });
      return;
    }
    setSavingAutoRenew(true);
    try {
      await updateUserProfile(user.uid, { autoRenew: !profile?.autoRenew });
      toast.success(profile?.autoRenew
        ? 'Auto-renew is off'
        : 'Auto-renew is on');
    } catch (error) {
      console.error('Error updating auto-renew:', error);
      toast.error('Could not update auto-renew.');
    } finally {
      setSavingAutoRenew(false);
    }
  };

  const proCopy = proStatusCopy(Boolean(profile?.isPremium), expiryDate);
  const schoolLine = `${profile?.departmentId ? currentDepartmentName : 'No department'} • ${profile?.level || 'No level'}`;
  const icon = { className: settingsIconClass, strokeWidth: SETTINGS_STROKE };

  return (
    <div className="min-h-screen ps-screen ps-profile">
      <StudentHeader title="Profile">
        <button type="button" className="ps-title-action px-4" aria-haspopup="dialog"
          aria-expanded={isEditingDetails} onClick={() => setIsEditingDetails(true)}>
          Edit
        </button>
      </StudentHeader>
      <div className="px-[18px] pb-4">
        <div className="mt-3 mb-6 flex items-center gap-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="sr-only"
            onChange={(event) => {
              openCropFromFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              openCropFromFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <ProfilePhotoMenu
            open={photoMenuOpen}
            onOpenChange={setPhotoMenuOpen}
            portrait={portrait}
            displayName={displayName}
            pro={Boolean(profile?.isPremium)}
            busy={photoBusy}
            showUseAvatar={source !== 'blobatar'}
            showUseGoogle={source === 'blobatar' && hasGooglePhoto}
            showRemove={source === 'upload' && hasUploadedPhoto && hasGooglePhoto}
            googlePhotoUrl={hasGooglePhoto ? user?.photoURL : null}
            onTakePhoto={() => {
              cameraInputRef.current?.click();
              setPhotoMenuOpen(false);
            }}
            onChooseGallery={() => {
              galleryInputRef.current?.click();
              setPhotoMenuOpen(false);
            }}
            onUseAvatar={handleUseAvatar}
            onUseGoogle={handleUseGoogle}
            onRemove={handleRemovePhoto}
          />
          <div className="min-w-0">
            <h2 className="text-[23px] font-bold tracking-tight text-foreground [overflow-wrap:anywhere]">{displayName}</h2>
            <p className="text-sm text-[var(--muted-copy)]">{schoolLine}</p>
          </div>
        </div>

        <button
          className="ps-pass"
          type="button"
          aria-haspopup={proCopy.kind === 'free' ? undefined : 'dialog'}
          aria-expanded={proCopy.kind === 'free' ? undefined : proSheetOpen}
          onClick={() => {
            if (proCopy.kind === 'free') navigate('/premium');
            else setProSheetOpen(true);
          }}
        >
          <svg viewBox="0 0 360 135" preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: 32 }, (_, i) => (
              <path key={i} fill="none" stroke="#edc072" strokeOpacity=".46" strokeWidth=".8"
                d={`M${76 + i * 5} 170 C${280 + i * 7} 88 ${165 + i * 4} ${22 + i * 3} 402 ${-36 + i * 4}`} />
            ))}
          </svg>
          <span className="flex items-center gap-2 text-[19px] font-semibold tracking-tight">
            <Crown size={21} /> PaperStack Pro <ChevronRight size={18} className="ml-auto" />
          </span>
          <span className="mt-6 block text-sm font-semibold text-amber-50">{proCopy.subtitle}</span>
          {proSince && <span className="block text-xs mt-1">{proSince}</span>}
        </button>

        <SettingsSection title="Study">
          <SettingsRow
            icon={<GraduationCap {...icon} />}
            title="Academic space"
            subtitle="Results, GPA, and study progress"
            onClick={() => navigate('/academic')}
          />
          {userContributor ? (
            <SettingsRow
              icon={<Upload {...icon} />}
              title="Your contributions"
              subtitle={userContributor.department || 'Uploads'}
              chevron={false}
              trailing={(
                <span className="text-sm font-semibold tabular-nums text-primary">
                  {userContributor.contributionCount || 0}
                </span>
              )}
            />
          ) : (
            <SettingsRow
              icon={<Upload {...icon} />}
              title="Become a contributor"
              subtitle="Upload papers, earn badges"
              onClick={handleBecomeContributor}
            />
          )}
          {invite && (
            <SettingsRow
              icon={<Gift {...icon} />}
              title="Invite friends"
              subtitle={invite.joined > 0 ? `${invite.joined} joined` : 'Share your link, earn Pro days'}
              aria-haspopup="dialog"
              aria-expanded={inviteOpen}
              onClick={() => setInviteOpen(true)}
            />
          )}
        </SettingsSection>

        <SettingsSection title="Account">
          <SettingsToggleRow
            icon={<Moon {...icon} />}
            title="Dark mode"
            checked={isDarkMode}
            onCheckedChange={() => onToggleDarkMode()}
          />
          <SettingsRow
            icon={<Bell {...icon} />}
            title="Notifications"
            subtitle={notificationSettings.pushEnabled ? 'Push alerts on' : 'Push alerts off'}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen(true)}
          />
          <SettingsRow
            icon={<User {...icon} />}
            title="Edit profile"
            subtitle="Name, department, and level"
            aria-haspopup="dialog"
            aria-expanded={isEditingDetails}
            onClick={() => setIsEditingDetails(true)}
          />
        </SettingsSection>

        <ProfileExtras
          inviteUrl={invite?.url ?? null}
          afterWeb={isNativeApp() ? null : <InstallPaperStackRow />}
          afterStores={<CommunityInviteCard userId={user?.uid} />}
        />

        <SettingsSection>
          <DeleteAccountButton />
          <SettingsRow
            tone="destructive"
            icon={<LogOut {...icon} />}
            title={LOG_OUT_LABEL}
            onClick={onSignOut}
          />
        </SettingsSection>
      </div>

      <SpringSheet
        open={isEditingDetails}
        onClose={() => {
          if (saving) return;
          setIsEditingDetails(false);
          setSaveError('');
        }}
        title="Edit profile"
        description="Name, department, and level"
      >
        <h2 className="text-base font-semibold text-foreground">Edit profile</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-secondary">Display name</label>
            <div className="relative">
              <User className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-secondary" strokeWidth={SETTINGS_STROKE} />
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
                className="w-full rounded-lg border border-border bg-muted/50 py-2 pr-3 pl-9 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            {displayName.trim().toLowerCase() === 'student' && (
              <p className="mt-1.5 text-[11px] font-medium text-amber-500">Your name is showing as Student. Update it here.</p>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-secondary">Department</label>
            <select
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value, programme: '', option: '' })}
              className="w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Select department</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          {curriculumChoices.programmes.length > 1 && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-secondary">Programme</label>
              <select
                value={formData.programme}
                onChange={(e) => setFormData({ ...formData, programme: e.target.value, option: '' })}
                className="w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Select programme</option>
                {curriculumChoices.programmes.map(programme => <option key={programme} value={programme}>{programme}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-secondary">Level</label>
            <select
              value={formData.level}
              onChange={(e) => setFormData({ ...formData, level: e.target.value })}
              className="w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              <option value="">Select level</option>
              {['100L', '200L', '300L', '400L'].map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          {curriculumChoices.options.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-secondary">Option</label>
              <select
                value={formData.option}
                onChange={(e) => setFormData({ ...formData, option: e.target.value })}
                className="w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Select option</option>
                {curriculumChoices.options.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-secondary">Only choose an option if it applies to your programme.</p>
            </div>
          )}
          {saveError && (
            <p className="text-xs font-medium text-red-500">{saveError}</p>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsEditingDetails(false);
                setSaveError('');
              }}
              className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveDetails}
              disabled={saving}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-70"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      </SpringSheet>

      <SpringSheet
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="Notifications"
        description="Push alerts, exam reminders, and swipe gestures"
      >
        <h2 className="mb-3 text-base font-semibold text-foreground">Notifications</h2>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <SettingsToggleRow
            icon={<Bell {...icon} />}
            title="Push alerts"
            subtitle={notificationSettings.pushEnabled ? 'On' : 'Off'}
            checked={notificationSettings.pushEnabled}
            disabled={savingNotificationSettings}
            onCheckedChange={() => { void handleTogglePushNotifications(); }}
          />
          <div className="ml-[60px] h-px bg-border" aria-hidden="true" />
          <SettingsToggleRow
            icon={<Bell {...icon} />}
            title="Exam reminders"
            subtitle={notificationSettings.remindersEnabled ? 'On' : 'Off'}
            checked={notificationSettings.remindersEnabled}
            disabled={savingNotificationSettings}
            onCheckedChange={() => {
              void saveNotificationSettings({
                ...notificationSettings,
                remindersEnabled: !notificationSettings.remindersEnabled,
              });
            }}
          />
        </div>
        <div className="mt-4 space-y-4">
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
      </SpringSheet>

      <SpringSheet
        open={inviteOpen && Boolean(invite)}
        onClose={() => setInviteOpen(false)}
        title="Invite friends"
        description="Share your link and earn Pro days"
      >
        <h2 className="mb-3 text-base font-semibold text-foreground">Invite friends</h2>
        {invite && (
          <InviteFriends
            embedded
            joined={invite.joined}
            code={invite.code}
            pro={Boolean(profile?.isPremium)}
            onWhatsApp={() => shareInvite('whatsapp')}
            onShare={typeof navigator.share === 'function' ? () => shareInvite('native') : null}
          />
        )}
      </SpringSheet>

      <ProPlanSheet
        open={proSheetOpen}
        onClose={() => setProSheetOpen(false)}
        kind={proCopy.kind}
        planName={profile?.premiumPlanName || 'Pro'}
        expiry={expiryDate}
        showBilling={Boolean(profile?.isPremium) && !isNativeApp()}
        autoRenew={Boolean(profile?.autoRenew)}
        savingAutoRenew={savingAutoRenew}
        savedCardLast4={savedCard ? (profile?.paystackCardLast4 || null) : null}
        onToggleAutoRenew={() => { void handleToggleAutoRenew(); }}
        onContinue={() => {
          setProSheetOpen(false);
          navigate('/premium');
        }}
      />

      {cropSrc && (
        <Suspense fallback={
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 text-sm font-medium text-white">
            Preparing crop…
          </div>
        }>
          <AvatarCropDialog imageSrc={cropSrc} onCancel={closeCrop} onConfirm={handleConfirmCrop} />
        </Suspense>
      )}
    </div>
  );
}

