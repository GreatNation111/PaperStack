import type { ReactNode } from 'react';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/app/components/ui/drawer';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';

/**
 * Bottom sheet with the shared drag handle, dimmed backdrop, and swipe-to-dismiss.
 * Reduced motion drops the spring and leaves a plain sheet you can tap away.
 */
export function SpringSheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const body = (
    <div className="max-h-[80vh] overflow-y-auto overscroll-y-auto px-5 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );

  if (reduced) {
    if (!open) return null;
    return (
      <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55" role="presentation" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="spring-sheet-title"
          className="w-full max-w-xl rounded-t-2xl border border-border bg-background"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-muted" aria-hidden="true" />
          <h2 id="spring-sheet-title" className="sr-only">{title}</h2>
          <button type="button" data-ps-back-dismiss onClick={onClose} className="ml-auto mr-4 flex min-h-11 items-center px-3 text-sm font-semibold text-secondary">Close</button>
          {body}
        </div>
      </div>
    );
  }

  return (
    <Drawer open={open} onOpenChange={(next) => { if (!next) onClose(); }} shouldScaleBackground={false}>
      <DrawerContent className="mx-auto max-w-xl border-border bg-background shadow-none">
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        <DrawerDescription className="sr-only">{description || title}</DrawerDescription>
        {body}
      </DrawerContent>
    </Drawer>
  );
}
