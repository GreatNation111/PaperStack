import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCAN_REASONS, type ScanReason } from '@/lib/paperShare';

export function ScanReasonChips({
    onPick,
    busy,
}: {
    onPick: (reason: ScanReason, note: string) => void;
    busy?: boolean;
}) {
    const [other, setOther] = useState(false);
    const [note, setNote] = useState('');
    const field = useRef<HTMLInputElement>(null);
    return (
        <div className="shrink-0 border-b border-border bg-card text-foreground px-3 py-2">
            <div className="flex items-center gap-2 overflow-x-auto">
                {SCAN_REASONS.map(reason => (
                    <button key={reason.id} type="button" disabled={busy}
                        aria-pressed={reason.id === 'other' ? other : undefined}
                        onClick={() => {
                            if (reason.id !== 'other') return onPick(reason.id, '');
                            // Focus during the tap so iOS can open the keyboard.
                            setOther(true);
                            if (field.current) {
                                field.current.hidden = false;
                                field.current.focus();
                            }
                        }}
                        className="min-h-11 shrink-0 rounded-full border border-border px-3 text-sm font-semibold active:scale-95 aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-60">
                        {reason.label}
                    </button>
                ))}
            </div>
            <form className="flex items-center gap-2" onSubmit={event => {
                event.preventDefault();
                if (!busy && note.trim()) onPick('other', note.trim());
            }}>
                <input ref={field} hidden={!other} aria-label="Describe the problem"
                    value={note} maxLength={280} disabled={busy} placeholder="What’s wrong with the scan?"
                    onChange={event => setNote(event.target.value)}
                    className="mt-2 h-12 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-base" />
                {other && <button type="submit" disabled={busy || !note.trim()}
                    className="mt-2 h-12 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50">Send</button>}
            </form>
            {busy && <p role="status" className="pt-2 text-sm">Sending report…</p>}
        </div>
    );
}

export interface CropBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function QuestionCrop({ onConfirm }: { onConfirm: (box: CropBox) => void }) {
    const [box, setBox] = useState<CropBox | null>(null);
    const start = useRef<{ x: number; y: number } | null>(null);

    const point = (event: ReactPointerEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
            y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
        };
    };

    return (
        <div
            className="absolute inset-0 z-10 touch-none select-none cursor-crosshair ring-2 ring-inset ring-indigo-500 bg-indigo-500/5"
            onPointerDown={(event) => {
                if (!event.isPrimary || (event.target as HTMLElement).closest('button')) return;
                const next = point(event);
                start.current = next;
                event.currentTarget.setPointerCapture(event.pointerId);
                setBox({ x: next.x, y: next.y, width: 0, height: 0 });
            }}
            onPointerMove={(event) => {
                if (!event.isPrimary || !start.current) return;
                const next = point(event);
                const x = Math.min(start.current.x, next.x);
                const y = Math.min(start.current.y, next.y);
                setBox({
                    x,
                    y,
                    width: Math.abs(next.x - start.current.x),
                    height: Math.abs(next.y - start.current.y),
                });
            }}
            onPointerCancel={() => { start.current = null; setBox(null); }}
            onPointerUp={event => {
                if (!event.isPrimary || !start.current) return;
                const end = point(event);
                const rect = event.currentTarget.getBoundingClientRect();
                if (Math.abs(start.current.x - end.x) <= 16 || Math.abs(start.current.y - end.y) <= 16) {
                    // A single tap selects a question-sized band. Dragging refines the area.
                    const height = Math.min(rect.height, 112);
                    setBox({ x: 0, y: Math.min(rect.height - height, Math.max(0, end.y - height / 2)), width: rect.width, height });
                }

                start.current = null;
            }}
        >
            {box && box.width > 16 && box.height > 16 && (
                <>
                    <div
                        className="pointer-events-none absolute border-2 border-indigo-600 bg-indigo-500/20"
                        style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
                    />
                    <button
                        type="button"
                        onClick={() => onConfirm(box)}
                        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-xl"
                    >
                        Ask Stacky
                    </button>
                </>
            )}
        </div>
    );
}

export function cropCanvasJpeg(
    canvas: HTMLCanvasElement,
    box: CropBox,
): { mimeType: 'image/jpeg'; data: string } | null {
    const view = canvas.getBoundingClientRect();
    if (!view.width || !view.height) return null;
    const scaleX = canvas.width / view.width;
    const scaleY = canvas.height / view.height;
    const sx = Math.max(0, Math.round(box.x * scaleX));
    const sy = Math.max(0, Math.round(box.y * scaleY));
    const sw = Math.max(1, Math.min(canvas.width - sx, Math.round(box.width * scaleX)));
    const sh = Math.max(1, Math.min(canvas.height - sy, Math.round(box.height * scaleY)));
    const maxWidth = 1000;
    const ratio = Math.min(1, maxWidth / sw);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * ratio));
    out.height = Math.max(1, Math.round(sh * ratio));
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    for (const quality of [0.72, 0.5, 0.35]) {
        const url = out.toDataURL('image/jpeg', quality);
        const match = url.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return null;
        if (match[1].length * 0.75 <= 900_000) return { mimeType: 'image/jpeg', data: match[1] };
    }
    return null;
}
