import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Flag, Share2 } from 'lucide-react';
import { SCAN_REASONS, type ScanReason } from '@/lib/paperShare';

function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z" />
        </svg>
    );
}

export function PaperToolButtons({
    onWhatsApp,
    onShare,
    onReport,
    onCrop,
    cropping,
}: {
    onWhatsApp: () => void;
    onShare?: (() => void) | null;
    onReport: () => void;
    onCrop?: () => void;
    cropping?: boolean;
}) {
    return (
        <>
            <button type="button" onClick={onWhatsApp} aria-label="Share on WhatsApp" className="p-2 text-emerald-600 hover:bg-emerald-500/10 rounded-full">
                <WhatsAppIcon />
            </button>
            {onShare && (
                <button type="button" onClick={onShare} aria-label="Share" className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full">
                    <Share2 className="w-5 h-5" />
                </button>
            )}
            <button type="button" onClick={onReport} aria-label="Report bad scan" className="p-2 text-secondary hover:text-foreground hover:bg-foreground/10 rounded-full">
                <Flag className="w-5 h-5" />
            </button>
            {onCrop && (
                <button
                    type="button"
                    onClick={onCrop}
                    aria-pressed={cropping}
                    aria-label="Snap a question"
                    className={`p-2 rounded-full ${cropping ? 'bg-primary text-primary-foreground' : 'text-secondary hover:text-foreground hover:bg-foreground/10'}`}
                >
                    <span className="block text-[10px] font-black leading-none w-5 h-5 grid place-items-center">Q</span>
                </button>
            )}
        </>
    );
}

export function ScanReasonChips({
    onPick,
    busy,
}: {
    onPick: (reason: ScanReason, note: string) => void;
    busy?: boolean;
}) {
    const [other, setOther] = useState(false);
    const [note, setNote] = useState('');
    return (
        <div className="flex items-center gap-2 overflow-x-auto px-3 py-2 border-b border-border bg-card">
            {SCAN_REASONS.map((reason) => (
                <button
                    key={reason.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        if (reason.id === 'other') {
                            setOther(true);
                            return;
                        }
                        onPick(reason.id, '');
                    }}
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-50"
                >
                    {reason.label}
                </button>
            ))}
            {other && (
                <form
                    className="flex shrink-0 items-center gap-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        onPick('other', note.trim());
                    }}
                >
                    <input
                        value={note}
                        onChange={(event) => setNote(event.target.value.slice(0, 280))}
                        placeholder="What is wrong?"
                        className="h-8 w-36 rounded-full border border-border bg-background px-3 text-xs"
                    />
                    <button type="submit" disabled={busy} className="h-8 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground">
                        Send
                    </button>
                </form>
            )}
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
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
        };
    };

    return (
        <div
            className="absolute inset-0 z-10 touch-none"
            onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest('button')) return;
                const next = point(event);
                start.current = next;
                event.currentTarget.setPointerCapture(event.pointerId);
                setBox({ x: next.x, y: next.y, width: 0, height: 0 });
            }}
            onPointerMove={(event) => {
                if (!start.current) return;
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
            onPointerUp={() => {
                start.current = null;
            }}
        >
            {box && box.width > 16 && box.height > 16 && (
                <>
                    <div
                        className="absolute border-2 border-primary bg-primary/15"
                        style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
                    />
                    <button
                        type="button"
                        onClick={() => onConfirm(box)}
                        className="absolute rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                        style={{ left: box.x, top: box.y + box.height + 8 }}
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
