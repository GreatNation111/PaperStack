import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { IconClose } from './icons';

type Detent = 'half' | 'full';

interface StudySheetProps {
  title: string;
  onClose: () => void;
  pinned?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
  initialDetent?: Detent;
}

export function StudySheet({
  title,
  onClose,
  pinned,
  footer,
  children,
  testId = 'study-sheet',
  initialDetent = 'half',
}: StudySheetProps) {
  const [detent, setDetent] = useState<Detent>(initialDetent);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const origin = useRef(0);
  const dragRef = useRef(0);
  const draggingRef = useRef(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    draggingRef.current = true;
    origin.current = event.clientY;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const delta = event.clientY - origin.current;
    const capped = detent === 'full' ? Math.max(-28, delta) : Math.max(-140, delta);
    dragRef.current = capped;
    setDrag(capped);
  };

  const onPointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    const delta = dragRef.current;
    dragRef.current = 0;
    setDrag(0);
    if (Math.abs(delta) < 8) {
      setDetent((current) => (current === 'half' ? 'full' : 'half'));
      return;
    }
    if (delta > 120) {
      onClose();
      return;
    }
    if (detent === 'half' && delta < -48) setDetent('full');
    else if (detent === 'full' && delta > 64) setDetent('half');
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center" data-testid={testId}>
      <button
        type="button"
        className="absolute inset-0 bg-[#0A2540]/55"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-sheet-title"
        className={`ai-sheet-panel relative flex w-full max-w-xl flex-col rounded-t-[28px] bg-[#FBF7EF] text-[#0A2540] shadow-2xl dark:bg-[#16130F] dark:text-[#F6F1E7] ${detent === 'full' ? 'ai-sheet-full' : 'ai-sheet-half'}`}
        style={{
          transform: drag ? `translate3d(0, ${drag}px, 0)` : undefined,
          transition: dragging ? 'none' : 'height 240ms ease, transform 240ms ease',
        }}
      >
        <div
          className="shrink-0 touch-none px-4 pt-3"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-current/25" data-testid="sheet-handle" />
          <span className="sr-only">Drag to expand or close. Tap to change height.</span>
          <div className="flex items-start gap-2 pb-2">
            <h2 id="ai-sheet-title" className="min-w-0 flex-1 text-base font-black leading-tight">
              {title}
            </h2>
            <button
              ref={closeRef}
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-black/5 dark:bg-white/10"
              aria-label="Close"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onClose}
            >
              <IconClose className="size-5" />
            </button>
          </div>
        </div>
        {pinned && <div className="shrink-0 overflow-x-auto px-4 pb-3">{pinned}</div>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-[#E7D7B8] px-4 pt-3 dark:border-[#3A3228]" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
