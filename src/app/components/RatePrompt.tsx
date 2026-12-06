import { useEffect, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { RatePromptSheet } from '@/app/components/RatePromptSheet';
import { fetchInvite } from '@/lib/growthClient';
import { rateTarget, runRateTarget, shareMessageFor, type RateTarget } from '@/lib/platform';
import {
  acknowledgeAutoPrompt,
  bootRatePrompt,
  hasPendingAutoPrompt,
  RATE_PROMPT_EVENT,
  rememberRated,
} from '@/lib/ratePrompt';
import { openReportIssue } from '@/lib/reportIssue';
import { toast } from '@/lib/toast';

export function RatePromptHost() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'enjoy' | 'rate'>('enjoy');
  const [target, setTarget] = useState<RateTarget>('share');
  const [busy, setBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  useEffect(() => {
    bootRatePrompt();
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void user.getIdToken().then((token) => fetchInvite(token)).then((invite) => {
      if (!cancelled && invite?.url) setInviteUrl(invite.url);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const isAuto = (event as CustomEvent<{ auto?: boolean }>).detail?.auto === true;
      if (isAuto) acknowledgeAutoPrompt();
      setStep('enjoy');
      setOpen(true);
    };
    window.addEventListener(RATE_PROMPT_EVENT, onOpen);
    if (hasPendingAutoPrompt()) {
      onOpen(new CustomEvent(RATE_PROMPT_EVENT, { detail: { auto: true } }));
    }
    return () => window.removeEventListener(RATE_PROMPT_EVENT, onOpen);
  }, []);

  if (!open) return null;

  const close = () => {
    setOpen(false);
    setStep('enjoy');
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const message = shareMessageFor(inviteUrl);
    try {
      const result = await runRateTarget(target, message.text, message.url);
      if (result === 'cancelled') return;
      if (result === 'failed') {
        toast.error('Could not open that just now.');
        return;
      }
      if (result === 'copied') toast.success('Link copied');
      else if (target !== 'share') toast.success('Thanks. That really helps.');
      if (target === 'review' || target === 'store') rememberRated();
      setOpen(false);
      setStep('enjoy');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RatePromptSheet
      step={step}
      target={target}
      busy={busy}
      onLove={() => {
        setTarget(rateTarget());
        setStep('rate');
      }}
      onNotReally={() => {
        setOpen(false);
        setStep('enjoy');
        openReportIssue();
      }}
      onConfirm={() => void confirm()}
      onClose={close}
    />
  );
}
