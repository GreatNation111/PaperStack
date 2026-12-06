import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { NairaAmount } from '@/app/components/NairaSymbol';
import { PaymentStatusCard, type PaymentPhase } from '@/app/components/PaymentStatusCard';
import { Pressable } from '@/app/components/ui/pressable';
import { lightHaptic } from '@/lib/haptics';
import { toast } from '@/lib/toast';
import {
    barcodeBars,
    formatLagosDate,
    formatLagosWhen,
    paperFeedKeyframes,
    receiptShareText,
    type ReceiptDetails,
} from '@/lib/receipt';

const PRINT_MS = 2400;
const CONFIRM_MS = 520;

function ReceiptBarcode({ value }: { value: string }) {
    const bars = useMemo(() => barcodeBars(value), [value]);
    let cursor = 0;
    const width = bars.reduce((sum, bar) => sum + bar + 1, 0);
    return (
        <svg viewBox={`0 0 ${width} 40`} className="mx-auto h-10 w-[86%]" role="img" aria-label="Receipt barcode">
            {bars.map((bar, index) => {
                const x = cursor;
                cursor += bar + 1;
                return <rect key={index} x={x} y="0" width={bar} height="40" fill="#1c1917" />;
            })}
        </svg>
    );
}

function Tear() {
    const teeth = 20;
    const width = 280;
    const tooth = width / teeth;
    let d = `M0 0 H${width} V5`;
    for (let i = teeth; i >= 0; i -= 1) {
        d += ` L${i * tooth} ${i % 2 === 0 ? 12 : 5}`;
    }
    d += ' Z';
    return (
        <svg viewBox={`0 0 ${width} 12`} preserveAspectRatio="none" className="-mt-px block h-3 w-full" aria-hidden>
            <path d={d} fill="#FFFDF8" />
        </svg>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">{label}</span>
            <span className="text-right font-['JetBrains_Mono',ui-monospace,monospace] text-[12px] font-semibold text-stone-900">{children}</span>
        </div>
    );
}

async function shareReceipt(details: ReceiptDetails) {
    const text = receiptShareText(details);
    if (typeof navigator.share === 'function') {
        try {
            await navigator.share({ title: 'PaperStack receipt', text });
            return;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(text);
        toast.success({ title: 'Receipt copied' });
    } catch {
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'paperstack-receipt.txt';
        link.click();
        URL.revokeObjectURL(url);
        toast.success({ title: 'Receipt saved' });
    }
}

export function PaymentReceipt({
    details,
    confirming = false,
    onStudy,
    onSettled,
}: {
    details: ReceiptDetails | null;
    confirming?: boolean;
    onStudy: () => void;
    onSettled?: () => void;
}) {
    const reduced = useReducedMotion();
    const paperRef = useRef<HTMLDivElement>(null);
    const settled = useRef(false);
    const paperHeightRef = useRef(0);
    const [paperHeight, setPaperHeight] = useState(0);
    const [feedHeight, setFeedHeight] = useState(0);
    const [phase, setPhase] = useState<PaymentPhase>('confirming');
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const hasDetails = Boolean(details);
    const measured = paperHeight > 0;
    paperHeightRef.current = paperHeight;

    useEffect(() => {
        const node = paperRef.current;
        if (!node) return;
        const measure = () => {
            const next = Math.ceil(node.getBoundingClientRect().height);
            if (next > 0) setPaperHeight((current) => (current === next ? current : next));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [details?.reference, details?.planName, details?.amount, details?.method, details?.validUntil]);

    useEffect(() => {
        if (confirming) {
            setPhase('confirming');
            setFeedHeight(0);
            return;
        }
        if (reduced || !hasDetails) {
            setPhase('done');
            return;
        }
        if (!measured) return;
        setPhase('confirming');
        const printAt = window.setTimeout(() => {
            setFeedHeight(paperHeightRef.current);
            setPhase('printing');
        }, CONFIRM_MS);
        const doneAt = window.setTimeout(() => setPhase('done'), CONFIRM_MS + PRINT_MS);
        return () => {
            window.clearTimeout(printAt);
            window.clearTimeout(doneAt);
        };
    }, [confirming, reduced, hasDetails, measured]);

    useEffect(() => {
        if (phase !== 'done' || settled.current) return;
        settled.current = true;
        lightHaptic(12);
        onSettled?.();
    }, [phase, onSettled]);

    const frames = useMemo(() => paperFeedKeyframes(feedHeight), [feedHeight]);
    const showPaper = Boolean(details) && phase !== 'confirming';

    return (
        <div className="mx-auto w-full max-w-[280px]" data-testid="payment-receipt">
            <PaymentStatusCard phase={phase} />
            <div className="relative z-0 -mt-3 px-2">
                <motion.div
                    className="overflow-hidden [filter:drop-shadow(0_14px_16px_rgba(28,25,23,0.16))]"
                    initial={false}
                    animate={{
                        height: phase === 'printing' && frames.height.length > 1
                            ? frames.height
                            : phase === 'confirming'
                                ? 0
                                : 'auto',
                    }}
                    transition={
                        phase === 'printing' && !reduced
                            ? { duration: PRINT_MS / 1000, ease: 'linear', times: frames.times }
                            : { duration: 0 }
                    }
                >
                    <div ref={paperRef}>
                        {details && (
                            <article
                                className="px-4 pb-1 pt-6 text-stone-900"
                                style={{
                                    backgroundColor: '#FFFDF8',
                                    backgroundImage: 'radial-gradient(rgba(90, 70, 40, 0.045) 0.55px, transparent 0.6px)',
                                    backgroundSize: '3px 3px',
                                }}
                                aria-hidden={!showPaper}
                            >
                                <div className="flex flex-col items-center">
                                    <PaperStackLogo className="h-8 w-8" title="PaperStack" />
                                    <p className="mt-1 text-[11px] font-black tracking-[0.22em] text-[#0A2540]">PAPERSTACK</p>
                                </div>
                                <div className="my-3 border-t border-dashed border-stone-300" />
                                <div className="space-y-1.5">
                                    <Row label="Plan">{details.planName}</Row>
                                    <Row label="Amount"><NairaAmount amount={details.amount} /></Row>
                                    {details.validUntil && <Row label="Valid until">{formatLagosDate(details.validUntil)}</Row>}
                                </div>
                                <div className="my-3 border-t border-dashed border-stone-300" />
                                <div className="space-y-1.5">
                                    <Row label="Reference">{details.reference}</Row>
                                    {details.method && <Row label="Method">{details.method}</Row>}
                                    {details.paidAt && <Row label="Paid">{formatLagosWhen(details.paidAt)}</Row>}
                                </div>
                                <div className="my-3 border-t border-dashed border-stone-300" />
                                <ReceiptBarcode value={details.reference} />
                                <p className="mt-1 truncate text-center font-['JetBrains_Mono',ui-monospace,monospace] text-[9px] tracking-[0.14em] text-stone-500">
                                    {details.reference}
                                </p>
                                <p className="mt-2 text-center text-[11px] font-semibold text-stone-600">Thank you</p>
                            </article>
                        )}
                        {details && <Tear />}
                    </div>
                </motion.div>
            </div>

            {phase === 'done' && (
                <div className="mt-4 flex flex-col gap-2">
                    {details && (
                        <Pressable
                            onClick={() => void shareReceipt(details)}
                            className="h-11 w-full rounded-2xl bg-muted text-xs font-bold uppercase tracking-[0.14em] text-foreground"
                        >
                            {canShare ? 'Share' : 'Save receipt'}
                        </Pressable>
                    )}
                    <Pressable
                        onClick={onStudy}
                        className="h-12 w-full rounded-2xl bg-primary text-xs font-black uppercase tracking-[0.16em] text-primary-foreground"
                    >
                        Start studying
                    </Pressable>
                </div>
            )}
        </div>
    );
}
