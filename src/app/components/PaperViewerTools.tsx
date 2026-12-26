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

type Point = { x: number; y: number };
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

// Keep coordinates relative to the page so rotation and resizing preserve the selection.
function band(center: Point, height: number): CropBox {
    return { x: 0.06, y: clamp(center.y - height / 2, 0, 1 - height), width: 0.88, height };
}

export function QuestionCrop({ onConfirm, initialPoint }: {
    onConfirm: (box: CropBox) => void;
    initialPoint?: Point;
}) {
    const [box, setBox] = useState<CropBox | null>(() => initialPoint ? band(initialPoint, 0.23) : null);
    const overlay = useRef<HTMLDivElement>(null);
    const drag = useRef<{ start: Point; original: CropBox | null; mode: string; id: number } | null>(null);

    function point(event: ReactPointerEvent<HTMLDivElement>) {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
            y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
        };
    }

    function update(event: ReactPointerEvent<HTMLDivElement>, end = false) {
        const gesture = drag.current;
        if (!gesture || gesture.id !== event.pointerId) return;
        const { start, original, mode } = gesture;
        const { width, height } = event.currentTarget.getBoundingClientRect();
        const next = point(event);
        const dx = next.x - start.x;
        const dy = next.y - start.y;
        if (end) drag.current = null;
        if (mode === 'draw' || !original) {
            if (Math.abs(dx * width) < 24 || Math.abs(dy * height) < 24) {
                if (end) setBox(band(next, Math.min(1, 112 / height)));
                return;
            }
            setBox({ x: Math.min(start.x, next.x), y: Math.min(start.y, next.y), width: Math.abs(dx), height: Math.abs(dy) });
            return;
        }
        if (mode === 'move') {
            setBox({ ...original, x: clamp(original.x + dx, 0, 1 - original.width), y: clamp(original.y + dy, 0, 1 - original.height) });
            return;
        }
        let { x, y } = original;
        let right = x + original.width;
        let bottom = y + original.height;
        const minWidth = Math.min(40 / width, original.width);
        const minHeight = Math.min(40 / height, original.height);
        if (mode.includes('left')) x = clamp(x + dx, 0, right - minWidth);
        if (mode.includes('right')) right = clamp(right + dx, x + minWidth, 1);
        if (mode.includes('top')) y = clamp(y + dy, 0, bottom - minHeight);
        if (mode.includes('bottom')) bottom = clamp(bottom + dy, y + minHeight, 1);
        setBox({ x, y, width: right - x, height: bottom - y });
    }

    return (
        <div ref={overlay} className="absolute inset-0 z-10 touch-none select-none cursor-crosshair ring-2 ring-inset ring-indigo-500 bg-indigo-500/5"
            onPointerDown={event => {
                if (!event.isPrimary || (event.target as HTMLElement).closest('button')) return;
                const mode = (event.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle || 'draw';
                drag.current = { id: event.pointerId, original: box, start: point(event), mode };
                event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => update(event)}
            onPointerUp={event => update(event, true)}
            onPointerCancel={() => { drag.current = null; }}
        >
            {box && (
                <>
                    <div data-handle="move" className="absolute cursor-move border-2 border-indigo-600 bg-indigo-500/20"
                        style={{ left: box.x * 100 + '%', top: box.y * 100 + '%', width: box.width * 100 + '%', height: box.height * 100 + '%' }}>
                        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map(corner => (
                            <span key={corner} data-handle={corner} aria-hidden
                                className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
                                style={{
                                    left: corner.includes('left') ? 0 : '100%',
                                    top: corner.includes('top') ? 0 : '100%',
                                    cursor: corner === 'top-left' || corner === 'bottom-right' ? 'nwse-resize' : 'nesw-resize',
                                }}>
                                <span className="size-4 rounded-full border-2 border-white bg-indigo-600 shadow-md" />
                            </span>
                        ))}
                    </div>
                    <button type="button" onClick={() => {
                        const rect = overlay.current?.getBoundingClientRect();
                        if (rect) onConfirm({ x: box.x * rect.width, y: box.y * rect.height, width: box.width * rect.width, height: box.height * rect.height });
                    }} className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-xl">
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
