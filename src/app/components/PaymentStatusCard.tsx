import { Check, Loader2 } from 'lucide-react';

export type PaymentPhase = 'confirming' | 'printing' | 'done';

const LABEL: Record<PaymentPhase, string> = {
    confirming: 'Confirming your payment',
    printing: 'Printing your receipt',
    done: "You're on Pro",
};

export function PaymentStatusCard({ phase }: { phase: PaymentPhase }) {
    const done = phase === 'done';
    return (
        <div
            className="relative z-10 flex items-center gap-3 rounded-[1.35rem] bg-[#0A2540] px-4 py-3.5 text-white shadow-lg shadow-[#0A2540]/25"
            role="status"
            aria-live="polite"
        >
            <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${done ? 'bg-emerald-400/20 text-emerald-300' : 'bg-white/10 text-white'}`}>
                {done ? <Check className="h-5 w-5" strokeWidth={2.75} /> : <Loader2 className="h-5 w-5 animate-spin" />}
            </div>
            <p className="text-sm font-bold leading-tight">{LABEL[phase]}</p>
            <span className="pointer-events-none absolute inset-x-8 -bottom-px h-px bg-black/40" aria-hidden />
        </div>
    );
}
