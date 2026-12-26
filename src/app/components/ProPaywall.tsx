import { lazy, Suspense, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Crown, Loader2, Minus } from 'lucide-react';
import { PaywallSkeleton } from './LoadingSkeleton';
import { PaymentStatusCard } from '@/app/components/PaymentStatusCard';
import type { ReceiptDetails } from '@/lib/receipt';

const PaymentReceipt = lazy(() => import('@/app/components/PaymentReceipt').then((module) => ({ default: module.PaymentReceipt })));
import { NairaAmount, NairaText } from '@/app/components/NairaSymbol';
import {
    nextExamLine,
    paywallIntro,
    type NextExamLineInput,
    type PaywallReason,
} from '@/lib/paywall';
import {
    planFallbackNote,
    planPeriodLabel,
    type PlanId,
    type ResolvedPricing,
} from '@/lib/pricingPlans';

export type { PaywallReason };

type PlanValue = { kind: 'yes' } | { kind: 'no' } | { kind: 'text'; text: string };

function comparisonRows(freeDaily: number, proDaily: number): { feature: string; free: PlanValue; pro: PlanValue }[] {
    return [
        { feature: 'Past questions', free: { kind: 'yes' }, pro: { kind: 'yes' } },
        { feature: 'Stacky explanations', free: { kind: 'text', text: `${freeDaily} a day` }, pro: { kind: 'text', text: `${proDaily} a day` } },
        { feature: 'Your exam schedule', free: { kind: 'no' }, pro: { kind: 'text', text: 'Yours only' } },
        { feature: 'Exam-morning reminder', free: { kind: 'no' }, pro: { kind: 'yes' } },
        { feature: 'Repeated questions', free: { kind: 'text', text: 'Preview' }, pro: { kind: 'text', text: 'Full groups' } },
        { feature: 'Saved courses', free: { kind: 'text', text: '3' }, pro: { kind: 'text', text: 'Unlimited' } },
        { feature: 'Offline papers', free: { kind: 'text', text: '3' }, pro: { kind: 'text', text: 'Unlimited' } },
        { feature: 'CGPA calculator', free: { kind: 'yes' }, pro: { kind: 'yes' } },
        { feature: 'Saved results', free: { kind: 'no' }, pro: { kind: 'yes' } },
        { feature: 'Target GPA plans', free: { kind: 'text', text: '3 / month' }, pro: { kind: 'text', text: 'Unlimited' } },
    ];
}


function PlanCell({ value, emphasize }: { value: PlanValue; emphasize?: boolean }) {
    if (value.kind === 'yes') {
        return (
            <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${emphasize ? 'bg-primary text-primary-foreground' : 'bg-muted text-secondary'}`}>
                <Check className="w-4 h-4" strokeWidth={3} />
            </span>
        );
    }
    if (value.kind === 'no') {
        return <Minus className="w-5 h-5 text-secondary/35 mx-auto" strokeWidth={2.5} />;
    }
    return <span className={`text-xs font-bold ${emphasize ? 'text-primary' : 'text-secondary'}`}>{value.text}</span>;
}

export function ProPaywall({
    pricing,
    loading = false,
    loadError = '',
    reason = 'general',
    nextExam = null,
    selectedPlanId,
    onSelectPlan,
    autoRenew,
    onAutoRenew,
    isPremium,
    expiryLabel,
    savedCardLast4,
    payReady,
    paying,
    success,
    receipt = null,
    giftPaid = false,
    onReceiptSettled,
    payError,
    onPay,
    onAskSomeone,
    askingSomeone = false,
    onDone,
    onBack,
    proof,
    extra,
}: {
    pricing: ResolvedPricing | null;
    loading?: boolean;
    loadError?: string;
    reason?: PaywallReason;
    nextExam?: NextExamLineInput | null;
    selectedPlanId: PlanId;
    onSelectPlan: (planId: PlanId) => void;
    autoRenew: boolean;
    onAutoRenew: (value: boolean) => void;
    isPremium: boolean;
    expiryLabel: string | null;
    savedCardLast4?: string;
    payReady: boolean;
    paying: boolean;
    success: boolean;
    receipt?: ReceiptDetails | null;
    giftPaid?: boolean;
    onReceiptSettled?: () => void;
    payError: string;
    onPay: () => void;
    onAskSomeone?: () => void;
    askingSomeone?: boolean;
    onDone: () => void;
    onBack: () => void;
    proof?: ReactNode;
    extra?: ReactNode;
}) {
    const freeDaily = pricing?.stacky.freeDailyLimit ?? 3;
    const proDaily = pricing?.stacky.proDailyLimit ?? 30;
    const examLine = nextExamLine(nextExam);
    const intro = paywallIntro(reason, freeDaily, proDaily, examLine);
    const selected = pricing?.plans.find((plan) => plan.id === selectedPlanId) || pricing?.plans.find((plan) => plan.highlight) || null;
    const displayPlans = [...(pricing?.plans || [])].sort((a, b) => {
        if (a.highlight !== b.highlight) return a.highlight ? -1 : 1;
        if (a.id === 'exam_week') return -1;
        if (b.id === 'exam_week') return 1;
        return 0;
    });
    const rows = comparisonRows(freeDaily, proDaily);

    return (
        <div className="min-h-screen bg-background pb-12">
            <div className="px-6 py-8 flex items-center gap-4 border-b border-border sticky top-0 bg-background/80 backdrop-blur-md z-30">
                <button type="button" onClick={onBack} className="p-2 -ml-2 hover:bg-muted rounded-full transition-colors" aria-label="Back">
                    <ArrowLeft className="w-6 h-6 text-foreground" strokeWidth={2.5} />
                </button>
                <h1 className="text-xl font-black text-foreground uppercase tracking-widest">PaperStack Pro</h1>
            </div>

            <div className="px-5 py-8 max-w-xl mx-auto">
                <div className="mb-6">
                    <p className="text-[11px] font-black text-primary uppercase tracking-[0.25em] mb-3">{intro.kicker}</p>
                    <h2 className="text-3xl font-black text-foreground tracking-tight mb-3 leading-tight">{intro.title}</h2>
                    <p className="text-secondary text-sm font-medium leading-relaxed">{intro.body}</p>
                    {examLine && reason !== 'countdown' && (
                        <p className="mt-3 text-sm font-semibold text-foreground">{examLine}</p>
                    )}
                    {proof}
                </div>

                {loading ? (
                    <div role="status" aria-busy="true">
                        <span className="sr-only">Loading Pro plans</span>
                        <PaywallSkeleton />
                    </div>
                ) : loadError || !pricing || !selected ? (
                    <div className="bg-card border border-border rounded-[1.75rem] p-6 text-center">
                        <h3 className="text-lg font-black text-foreground">Pro is temporarily unavailable</h3>
                        <p className="mt-2 text-sm font-medium leading-relaxed text-secondary">{loadError || 'Please try again shortly.'}</p>
                    </div>
                ) : success && receipt ? (
                    <Suspense fallback={<PaymentStatusCard phase="confirming" />}>
                        <PaymentReceipt
                            details={receipt}
                            onStudy={onDone}
                            onSettled={onReceiptSettled}
                        />
                    </Suspense>
                ) : success ? (
                    <div className="bg-card border border-border rounded-[1.75rem] p-6 text-center">
                        <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Check className="w-8 h-8" strokeWidth={3} />
                        </div>
                        <h3 className="text-xl font-black text-foreground mb-2">{giftPaid ? 'Gift paid' : "You're on Pro"}</h3>
                        <p className="text-secondary text-sm font-medium px-2 mb-6">
                            {giftPaid
                                ? 'Send them the link. Their Pro starts when they open it.'
                                : (expiryLabel ? `You're covered until ${expiryLabel}.` : 'Your timetable, reminders, and extra Stacky explanations are ready.')}
                        </p>
                        <button type="button" onClick={onDone} className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em]">
                            {giftPaid ? 'Done' : 'Start studying'}
                        </button>
                        {extra && <div className="mt-4 text-left">{extra}</div>}
                    </div>
                ) : (
                    <div className="space-y-3">
                        {displayPlans.map((plan) => {
                            const chosen = plan.id === selected.id;
                            const fallback = planFallbackNote(plan);
                            return (
                                <button
                                    key={plan.id}
                                    type="button"
                                    aria-pressed={chosen}
                                    onClick={() => onSelectPlan(plan.id)}
                                    className={`w-full text-left rounded-[1.75rem] border p-5 transition-colors ${chosen ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20' : 'bg-card text-foreground border-border'}`}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-black uppercase tracking-widest">{plan.name}</span>
                                                {plan.highlight && (
                                                    <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${chosen ? 'bg-white/15 text-primary-foreground' : 'bg-primary/10 text-primary'}`}>
                                                        Most students pick this
                                                    </span>
                                                )}
                                            </div>
                                            <p className={`text-xs font-medium mt-2 leading-relaxed ${chosen ? 'text-primary-foreground/80' : 'text-secondary'}`}>
                                                <NairaText text={plan.detail} />
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className="text-2xl font-black tracking-tight">
                                                <NairaAmount amount={plan.amount} />
                                            </div>
                                            <div className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${chosen ? 'text-primary-foreground/70' : 'text-secondary'}`}>{planPeriodLabel(plan)}</div>
                                        </div>
                                    </div>
                                    {fallback && (
                                        <p className={`text-[11px] font-medium mt-3 leading-relaxed ${chosen ? 'text-primary-foreground/70' : 'text-secondary'}`}>
                                            <NairaText text={fallback} />
                                        </p>
                                    )}
                                </button>
                            );
                        })}

                        <div className="bg-card border border-border rounded-[1.75rem] p-5 mt-2">
                            {isPremium && expiryLabel && (
                                <p className="text-secondary text-sm font-medium leading-relaxed mb-4">
                                    Pro is active until {expiryLabel}. Paying again extends it.
                                </p>
                            )}
                            <label className="flex items-start gap-3 mb-4 bg-muted/30 border border-border rounded-2xl p-4">
                                <input
                                    type="checkbox"
                                    checked={autoRenew}
                                    onChange={(event) => onAutoRenew(event.target.checked)}
                                    className="mt-1"
                                />
                                <span className="text-xs text-secondary font-medium leading-relaxed">
                                    Renew {selected.name} when it ends. You can turn this off in Profile. Needs a card.
                                </span>
                            </label>
                            {savedCardLast4 && (
                                <p className="text-xs text-secondary font-medium mb-4">A card ending in {savedCardLast4} is saved for renewals.</p>
                            )}
                            {payError && <p className="text-red-500 text-xs font-bold mb-4">{payError}</p>}
                            {!payReady && (
                                <p className="text-amber-600 text-xs font-bold mb-4">Payments are not live in this environment yet.</p>
                            )}
                            <button
                                type="button"
                                disabled={paying || !payReady}
                                onClick={onPay}
                                className="w-full h-14 bg-primary text-primary-foreground rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {paying ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crown className="w-4 h-4" />}
                                <span>
                                    {isPremium ? (
                                        <>Extend · {selected.name} · <NairaAmount amount={selected.amount} /></>
                                    ) : (
                                        <>Pay <NairaAmount amount={selected.amount} /> · {selected.name}</>
                                    )}
                                </span>
                            </button>
                            {onAskSomeone && (
                                <button
                                    type="button"
                                    disabled={paying || askingSomeone || !payReady}
                                    onClick={onAskSomeone}
                                    className="w-full h-12 mt-3 bg-muted text-foreground rounded-2xl font-bold text-xs uppercase tracking-[0.15em] disabled:opacity-50"
                                >
                                    {askingSomeone ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Ask someone to pay'}
                                </button>
                            )}
                            {extra}
                            <p className="text-[11px] text-secondary/80 text-center mt-4 leading-relaxed">
                                Paid through Paystack. Past questions stay free either way.{' '}
                                <Link to="/terms" className="underline">Terms</Link>
                                {' · '}
                                <Link to="/refunds" className="underline">Refunds</Link>
                            </p>
                        </div>
                    </div>
                )}

                <div className="rounded-[1.75rem] border border-border overflow-hidden bg-card mt-8">
                    <div className="grid grid-cols-[minmax(0,1.4fr)_0.8fr_0.9fr] items-end px-4 pt-5 pb-4 gap-2">
                        <div className="text-[11px] font-bold text-secondary uppercase tracking-widest pb-1">What you get</div>
                        <div className="text-center text-[11px] font-bold text-secondary uppercase tracking-widest pb-1">Free</div>
                        <div className="text-center">
                            <div className="rounded-2xl bg-primary text-primary-foreground px-3 py-2 shadow-lg shadow-primary/20">
                                <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-widest">
                                    <Crown className="w-3.5 h-3.5" />
                                    Pro
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="divide-y divide-border/70">
                        {rows.map((row) => (
                            <div key={row.feature} className="grid grid-cols-[minmax(0,1.4fr)_0.8fr_0.9fr] items-center px-4 py-3.5 gap-2">
                                <div className="text-sm font-semibold text-foreground leading-snug pr-2">{row.feature}</div>
                                <div className="flex justify-center"><PlanCell value={row.free} /></div>
                                <div className="flex justify-center bg-primary/5 -my-3.5 py-3.5"><PlanCell value={row.pro} emphasize /></div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
