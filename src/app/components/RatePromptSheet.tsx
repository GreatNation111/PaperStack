import { Star } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/app/components/ui/drawer';
import { Pressable } from '@/app/components/ui/pressable';
import { lightHaptic } from '@/lib/haptics';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import type { RateTarget } from '@/lib/platform';

function SheetBody({
  step,
  target,
  busy,
  onLove,
  onNotReally,
  onConfirm,
  onClose,
}: {
  step: 'enjoy' | 'rate';
  target: RateTarget;
  busy?: boolean;
  onLove: () => void;
  onNotReally: () => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const tap = (action: () => void) => {
    if (busy) return;
    lightHaptic();
    action();
  };

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">
      <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
        <Star className="h-5 w-5" strokeWidth={2.25} />
      </div>
      {step === 'enjoy' ? (
        <>
          <h2 id="rate-prompt-title" className="text-center text-lg font-black tracking-tight text-foreground">Enjoying PaperStack?</h2>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Pressable
              onClick={() => tap(onLove)}
              className="h-12 rounded-2xl bg-primary text-sm font-black text-primary-foreground"
            >
              Love it
            </Pressable>
            <Pressable
              onClick={() => tap(onNotReally)}
              className="h-12 rounded-2xl bg-muted text-sm font-bold text-foreground"
            >
              Not really
            </Pressable>
          </div>
          <Pressable type="button" data-ps-back-dismiss onClick={() => tap(onClose)} disabled={busy} className="mt-2 min-h-11 w-full text-sm font-semibold text-secondary">Not now</Pressable>
        </>
      ) : (
        <>
          <h2 id="rate-prompt-title" className="text-center text-lg font-black tracking-tight text-foreground">Mind rating us?</h2>
          <p className="mt-1 text-center text-sm text-secondary">It really helps.</p>
          <div className="mt-5 space-y-2">
            <Pressable
              onClick={() => tap(onConfirm)}
              disabled={busy}
              className="h-12 w-full rounded-2xl bg-primary text-sm font-black text-primary-foreground disabled:opacity-60"
            >
              {target === 'share' ? 'Share' : 'Rate us'}
            </Pressable>
            <Pressable
              onClick={() => tap(onClose)}
              data-ps-back-dismiss
              disabled={busy}
              className="h-12 w-full rounded-2xl bg-muted text-sm font-bold text-foreground"
            >
              Not now
            </Pressable>
          </div>
        </>
      )}
    </div>
  );
}

export function RatePromptSheet({
  step,
  target,
  busy,
  onLove,
  onNotReally,
  onConfirm,
  onClose,
}: {
  step: 'enjoy' | 'rate';
  target: RateTarget;
  busy?: boolean;
  onLove: () => void;
  onNotReally: () => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const title = step === 'enjoy' ? 'Enjoying PaperStack?' : 'Mind rating us?';
  const description = step === 'enjoy' ? 'Love it or not really.' : 'It really helps.';

  if (reduced) {
    return (
      <div className="fixed inset-0 z-[80] flex items-end bg-black/55" role="presentation" onClick={onClose}>
        <div
          className="w-full rounded-t-[1.75rem] border border-border bg-background shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rate-prompt-title"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-muted" />
          <SheetBody
            step={step}
            target={target}
            busy={busy}
            onLove={onLove}
            onNotReally={onNotReally}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        </div>
      </div>
    );
  }

  return (
    <Drawer open onOpenChange={(next) => { if (!next) onClose(); }} shouldScaleBackground={false}>
      <DrawerContent className="mx-auto max-w-xl border-border bg-background">
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        <DrawerDescription className="sr-only">{description}</DrawerDescription>
        <SheetBody
          step={step}
          target={target}
          busy={busy}
          onLove={onLove}
          onNotReally={onNotReally}
          onConfirm={onConfirm}
          onClose={onClose}
        />
      </DrawerContent>
    </Drawer>
  );
}
