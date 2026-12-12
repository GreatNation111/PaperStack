import { format } from 'date-fns';
import { Check, Crown, RefreshCw } from 'lucide-react';
import { SpringSheet } from '@/app/components/settings/SpringSheet';
import { SettingsToggleRow, SETTINGS_STROKE, settingsIconClass } from '@/app/components/settings/SettingsList';
import { Pressable } from '@/app/components/ui/pressable';

export const PRO_BENEFITS = [
  'Your exams, organized automatically',
  'Never forget what you\'re writing today',
  'See questions that keep appearing across papers',
  'Keep your entire semester in one place',
  'Save papers for offline reading',
];

export type ProStatusKind = 'active' | 'expired' | 'free';

export function proStatusCopy(isPremium: boolean, expiry: Date | null, now = Date.now()): {
  kind: ProStatusKind;
  subtitle: string;
  accent: boolean;
} {
  if (isPremium) {
    return {
      kind: 'active',
      subtitle: expiry ? `Active until ${format(expiry, 'd MMM yyyy')}` : 'Active',
      accent: false,
    };
  }
  if (expiry && expiry.getTime() <= now) {
    return { kind: 'expired', subtitle: 'Expired', accent: true };
  }
  return { kind: 'free', subtitle: 'Upgrade', accent: true };
}

export function ProPlanSheet({
  open,
  onClose,
  kind,
  planName,
  expiry,
  showBilling,
  autoRenew,
  savingAutoRenew,
  savedCardLast4,
  onToggleAutoRenew,
  onContinue,
}: {
  open: boolean;
  onClose: () => void;
  kind: ProStatusKind;
  planName: string;
  expiry: Date | null;
  showBilling: boolean;
  autoRenew: boolean;
  savingAutoRenew: boolean;
  savedCardLast4: string | null;
  onToggleAutoRenew: () => void;
  onContinue: () => void;
}) {
  const plan = planName.trim() || 'Pro';
  const when = expiry ? format(expiry, 'd MMM yyyy') : null;
  const expiryLine = kind === 'active'
    ? (when ? `Active until ${when}` : 'Active')
    : kind === 'expired'
      ? (when ? `Ended ${when}` : 'Expired')
      : 'Not on Pro yet';
  const action = kind === 'free' ? 'Upgrade' : 'Renew';
  const cardLine = savedCardLast4
    ? `Saved card ending in ${savedCardLast4}. Auto-renew charges ${plan} again when it ends.`
    : 'Auto-renew needs a card. Pay once with a card, then you can turn it on.';

  return (
    <SpringSheet open={open} onClose={onClose} title="PaperStack Pro" description={expiryLine}>
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
          <Crown className={settingsIconClass} strokeWidth={SETTINGS_STROKE} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-5 text-foreground">PaperStack Pro</h2>
          <p className="text-sm leading-5 text-secondary">{plan}</p>
          <p className="text-sm leading-5 text-secondary">{expiryLine}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {PRO_BENEFITS.map((benefit) => (
          <li key={benefit} className="flex items-start gap-2.5 text-sm leading-5 text-foreground">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={SETTINGS_STROKE} />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      {showBilling ? (
        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">
          <SettingsToggleRow
            icon={<RefreshCw className={settingsIconClass} strokeWidth={SETTINGS_STROKE} />}
            title="Auto-renew"
            subtitle={autoRenew ? 'On' : 'Off'}
            checked={autoRenew}
            disabled={savingAutoRenew}
            onCheckedChange={() => onToggleAutoRenew()}
          />
          <p className="px-4 pb-3 text-sm leading-5 text-secondary">{cardLine}</p>
        </div>
      ) : null}

      <Pressable
        onClick={onContinue}
        className="mt-5 flex h-12 w-full items-center justify-center rounded-2xl bg-primary text-base font-semibold text-primary-foreground"
      >
        {action}
      </Pressable>
    </SpringSheet>
  );
}
