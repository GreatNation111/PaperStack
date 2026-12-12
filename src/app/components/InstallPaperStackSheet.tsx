import { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { SpringSheet } from '@/app/components/settings/SpringSheet';
import { SettingsRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';

function getInstallPlatform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Install instructions, opened from the More list. Hidden by the caller on native builds. */
export function InstallPaperStackRow() {
  const [open, setOpen] = useState(false);
  const installPlatform = getInstallPlatform();

  return (
    <>
      <SettingsRow
        id="install-paperstack-btn"
        icon={<Smartphone className={settingsIconClass} strokeWidth={SETTINGS_STROKE} />}
        title="Install PaperStack"
        subtitle="Add it to your home screen"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      />
      <SpringSheet open={open} onClose={() => setOpen(false)} title="Install PaperStack" description="Add PaperStack to your home screen">
        <h2 className="text-base font-semibold text-foreground">Install PaperStack</h2>
        <p className="mt-1 text-sm leading-5 text-secondary">
          Add it to your home screen and your papers are one tap away.
        </p>

        {(installPlatform === 'ios' || installPlatform === 'desktop') && (
          <div className="mt-4">
            <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-secondary">iPhone / iPad</p>
            <ol className="mt-2 space-y-2 text-sm leading-5 text-secondary">
              <li className="flex gap-2"><span className="font-semibold text-primary">1.</span>Open PaperStack in <strong className="font-semibold text-foreground">Safari</strong>.</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">2.</span>Tap the <strong className="font-semibold text-foreground">Share</strong> icon.</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">3.</span>Tap <strong className="font-semibold text-foreground">Add to Home Screen</strong>.</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">4.</span>Tap <strong className="font-semibold text-foreground">Add</strong>.</li>
            </ol>
            <div className="mt-3 overflow-hidden rounded-xl border border-border">
              <img
                src="/ios-guide.png"
                alt="iOS install guide — Safari share menu showing Add to Home Screen"
                className="w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        )}

        {(installPlatform === 'android' || installPlatform === 'desktop') && (
          <div className={installPlatform === 'desktop' ? 'mt-4 border-t border-border pt-4' : 'mt-4'}>
            <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-secondary">Android</p>
            <ol className="mt-2 space-y-2 text-sm leading-5 text-secondary">
              <li className="flex gap-2"><span className="font-semibold text-primary">1.</span>Open PaperStack in <strong className="font-semibold text-foreground">Chrome</strong>.</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">2.</span>Tap the <strong className="font-semibold text-foreground">menu</strong> (three dots).</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">3.</span>Tap <strong className="font-semibold text-foreground">Install app</strong> or <strong className="font-semibold text-foreground">Add to Home screen</strong>.</li>
              <li className="flex gap-2"><span className="font-semibold text-primary">4.</span>Tap <strong className="font-semibold text-foreground">Install</strong>.</li>
            </ol>
            <div className="mt-3 overflow-hidden rounded-xl border border-border">
              <img
                src="/android-guide.png"
                alt="Android install guide — Chrome browser menu showing Install app"
                className="w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        )}
      </SpringSheet>
    </>
  );
}
