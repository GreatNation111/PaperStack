import { useLayoutEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, Crown, Gift, GraduationCap, LogOut, MessageCircle, Moon, Trash2, Upload, User } from 'lucide-react';
import { ProfileExtras } from '@/app/components/ProfileExtras';
import { InstallPaperStackRow } from '@/app/components/InstallPaperStackSheet';
import { ProPlanSheet, proStatusCopy } from '@/app/components/ProPlanSheet';
import { RatePromptSheet } from '@/app/components/RatePromptSheet';
import { SettingsRow, SettingsSection, SettingsToggleRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';
import { UserAvatar } from '@/app/components/UserAvatar';
import { ProBadge } from '@/app/components/ProBadge';
import { LOG_OUT_BODY, LOG_OUT_LABEL, LOG_OUT_TITLE } from '@/copy/logout';
import type { StoreAndSocialLinks } from '@/config/links';
import type { RateTarget } from '@/lib/platform';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/app/components/ui/alert-dialog';

/** Sample destinations for the dev preview only. Config defaults stay empty. */
const DEMO_LINKS: StoreAndSocialLinks = {
  playStore: 'https://play.google.com/store/apps/details?id=ng.paperstack.app',
  ios: 'https://apps.apple.com/app/paperstack',
  instagram: 'https://www.instagram.com/paperstack',
  tiktok: 'https://www.tiktok.com/@paperstack',
  x: 'https://x.com/paperstack',
  whatsappChannel: 'https://www.whatsapp.com/channel/paperstack',
};

const EXPIRY = new Date(2027, 0, 25);

/** Dev-only stand-in for the profile screen. No Firebase. */
export function ProfilePreview() {
  const [params] = useSearchParams();
  const native = params.get('native') === '1';
  const demo = params.get('demo') === '1';
  const plan = params.get('plan') === 'free' ? 'free' : params.get('plan') === 'expired' ? 'expired' : 'pro';
  const contributor = params.get('contributor') === '1';
  const [dark, setDark] = useState(params.get('theme') === 'dark');
  const [sheet, setSheet] = useState(params.get('sheet'));
  const [logoutOpen, setLogoutOpen] = useState(params.get('dialog') === 'logout');
  const [autoRenew, setAutoRenew] = useState(false);
  const target: RateTarget = params.get('action') === 'store' ? 'store' : 'share';
  const expiry = plan === 'expired' ? new Date(2026, 0, 2) : EXPIRY;
  const proCopy = proStatusCopy(plan === 'pro', plan === 'free' ? null : expiry);
  const icon = { className: settingsIconClass, strokeWidth: SETTINGS_STROKE };
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    return () => document.documentElement.classList.remove('dark');
  }, [dark]);

  return (
    <div data-testid="profile-preview" className="min-h-screen bg-background text-foreground">
      <div className="mx-auto min-h-screen w-full max-w-xl px-4 pt-5 pb-28">
        <div className="mb-4 flex flex-col items-center">
          <UserAvatar user={{ uid: 'preview-student', name: 'Adaeze Okonkwo' }} size={64} pro={plan === 'pro'} />
          <h2 className="mt-2 mb-0.5 flex items-center justify-center gap-1.5 text-xl font-semibold text-foreground">
            <span>Adaeze Okonkwo</span>
            {plan === 'pro' && <ProBadge />}
          </h2>
          {plan === 'pro' && <p className="mb-0.5 text-xs font-medium text-amber-800 dark:text-amber-200">Pro since Jan 2026</p>}
          <p className="text-sm text-secondary">Computer Science • 300L</p>
        </div>

        <SettingsSection>
          <SettingsRow
            icon={<Crown {...icon} />}
            title="PaperStack Pro"
            subtitle={proCopy.subtitle}
            subtitleClassName={proCopy.accent ? 'text-accent' : undefined}
            onClick={() => {
              if (proCopy.kind === 'free') return;
              setSheet('pro');
            }}
          />
        </SettingsSection>

        <SettingsSection title="Your account">
          <SettingsRow icon={<User {...icon} />} title="Edit profile" subtitle="Name, department, and level" onClick={() => undefined} />
          <SettingsToggleRow icon={<Moon {...icon} />} title="Dark mode" checked={dark} onCheckedChange={setDark} />
          <SettingsRow icon={<Bell {...icon} />} title="Notifications" subtitle="Push alerts on" onClick={() => undefined} />
        </SettingsSection>

        <SettingsSection title="Study">
          <SettingsRow icon={<GraduationCap {...icon} />} title="Academic space" subtitle="Results, GPA, and study progress" onClick={() => undefined} />
          {contributor ? (
            <SettingsRow
              icon={<Upload {...icon} />}
              title="Your contributions"
              subtitle="Computer Science"
              chevron={false}
              trailing={<span className="text-sm font-semibold tabular-nums text-primary">12</span>}
            />
          ) : (
            <SettingsRow icon={<Upload {...icon} />} title="Become a contributor" subtitle="Upload papers, earn badges" onClick={() => undefined} />
          )}
          <SettingsRow icon={<Gift {...icon} />} title="Invite friends" subtitle="Share your link, earn Pro days" onClick={() => undefined} />
        </SettingsSection>

        <ProfileExtras
          native={native}
          links={demo ? DEMO_LINKS : undefined}
          inviteUrl="https://paperstack.ng/signup?ref=preview"
          onRate={() => setSheet('enjoy')}
          onReport={() => undefined}
          afterWeb={native ? null : <InstallPaperStackRow />}
          afterStores={(
            <SettingsRow
              icon={<MessageCircle {...icon} />}
              title="Student community on WhatsApp"
              subtitle="Join other students"
              onClick={() => undefined}
            />
          )}
        />

        <SettingsSection>
          <SettingsRow tone="destructive" icon={<Trash2 {...icon} />} title="Delete account" onClick={() => undefined} />
          <SettingsRow tone="destructive" icon={<LogOut {...icon} />} title={LOG_OUT_LABEL} onClick={() => setLogoutOpen(true)} />
        </SettingsSection>
      </div>

      <ProPlanSheet
        open={sheet === 'pro'}
        onClose={() => setSheet(null)}
        kind={proCopy.kind}
        planName="Semester"
        expiry={plan === 'free' ? null : expiry}
        showBilling={plan === 'pro' && !native}
        autoRenew={autoRenew}
        savingAutoRenew={false}
        savedCardLast4={plan === 'pro' ? '4081' : null}
        onToggleAutoRenew={() => setAutoRenew((value) => !value)}
        onContinue={() => setSheet(null)}
      />
      {sheet === 'enjoy' && (
        <RatePromptSheet step="enjoy" target="share" onLove={() => undefined} onNotReally={() => undefined} onConfirm={() => undefined} onClose={() => setSheet(null)} />
      )}
      {sheet === 'rate' && (
        <RatePromptSheet step="rate" target={target} onLove={() => undefined} onNotReally={() => undefined} onConfirm={() => undefined} onClose={() => setSheet(null)} />
      )}
      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{LOG_OUT_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>{LOG_OUT_BODY}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90"
            >
              {LOG_OUT_LABEL}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
