import { useEffect, useState } from 'react';
import { RatePromptSheet } from '@/app/components/RatePromptSheet';
import { useInvite } from '@/app/hooks/useInvite';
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
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'enjoy' | 'rate'>('enjoy');
  const [target, setTarget] = useState<RateTarget>('share');
  const [busy, setBusy] = useState(false);
  const { invite } = useInvite(open);

  useEffect(() => {
    bootRatePrompt();
  }, []);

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
    const message = shareMessageFor(invite?.url);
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
