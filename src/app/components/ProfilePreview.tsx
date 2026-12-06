import { useLayoutEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { ProfileExtras } from '@/app/components/ProfileExtras';
import { RatePromptSheet } from '@/app/components/RatePromptSheet';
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

/** Dev-only stand-in for the profile sections. No Firebase. */
export function ProfilePreview() {
  const [params] = useSearchParams();
  const dark = params.get('theme') === 'dark';
  const native = params.get('native') === '1';
  const demo = params.get('demo') === '1';
  const sheet = params.get('sheet');
  const dialog = params.get('dialog') === 'logout';
  const target: RateTarget = params.get('action') === 'store' ? 'store' : 'share';

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    return () => document.documentElement.classList.remove('dark');
  }, [dark]);

  return (
    <div data-testid="profile-preview" className="min-h-screen bg-background text-foreground">
      <div className="mx-auto min-h-screen w-full max-w-xl px-6 py-8 pb-28">
        <ProfileExtras
          native={native}
          links={demo ? DEMO_LINKS : undefined}
          inviteUrl="https://paperstack.ng/signup?ref=preview"
          onRate={() => undefined}
          onReport={() => undefined}
        />
        <div className="space-y-3">
          <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/20 bg-card p-4">
            <LogOut className="h-5 w-5 text-destructive" strokeWidth={2} />
            <span className="font-medium text-destructive">{LOG_OUT_LABEL}</span>
          </div>
        </div>
      </div>
      {sheet === 'enjoy' && (
        <RatePromptSheet step="enjoy" target="share" onLove={() => undefined} onNotReally={() => undefined} onConfirm={() => undefined} onClose={() => undefined} />
      )}
      {sheet === 'rate' && (
        <RatePromptSheet step="rate" target={target} onLove={() => undefined} onNotReally={() => undefined} onConfirm={() => undefined} onClose={() => undefined} />
      )}
      <AlertDialog open={dialog}>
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
