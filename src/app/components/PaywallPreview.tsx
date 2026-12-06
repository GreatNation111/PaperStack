import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProPaywall } from '@/app/components/ProPaywall';
import { StackyBlob } from '@/features/ai/StackyBlob';
import { UserAvatar } from '@/app/components/UserAvatar';
import { ProBadge } from '@/app/components/ProBadge';
import { parsePaywallReason, preferExamWeek } from '@/lib/paywall';
import { DEFAULT_PRICING_CONFIG, type PlanId } from '@/lib/pricingPlans';
import { InviteFriends } from '@/app/components/InviteFriends';
import { ExamReminderSheet } from '@/app/components/ExamReminderSheet';

/** Dev-only stand-in so the paywall can be checked without a signed-in student. */
export function PaywallPreview() {
    const [params] = useSearchParams();
    const reason = parsePaywallReason(params.get('reason'));
    const days = Number(params.get('days'));
    const course = params.get('course');
    const nextExam = course && Number.isInteger(days) && days >= 0
        ? { courseCode: course, daysAway: days }
        : null;
    const [chosenPlanId, setChosenPlanId] = useState<PlanId | null>(null);
    const [autoRenew, setAutoRenew] = useState(false);
    const [note, setNote] = useState('');
    const [giftOpen, setGiftOpen] = useState(false);
    const [recipient, setRecipient] = useState('');
    const [pushOn, setPushOn] = useState(params.get('push') === '1');
    const proPreview = params.get('pro') === '1';
    const selectedPlanId = chosenPlanId
        ?? (preferExamWeek(nextExam?.daysAway ?? null) ? 'exam_week' : DEFAULT_PRICING_CONFIG.defaultPlanId);

    return (
        <div>
            {params.get('fixtures') === '1' && (
                <div className="flex items-center gap-4 px-6 pt-6">
                    <UserAvatar user={{ name: 'Ada' }} size={44} pro />
                    <UserAvatar user={{ name: 'Ada' }} size={44} />
                    <StackyBlob size={44} pro />
                    <StackyBlob size={44} />
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">Ada <ProBadge /></span>
                </div>
            )}
            <ProPaywall
                pricing={DEFAULT_PRICING_CONFIG}
                reason={reason}
                nextExam={nextExam}
                selectedPlanId={selectedPlanId}
                onSelectPlan={setChosenPlanId}
                autoRenew={autoRenew}
                onAutoRenew={setAutoRenew}
                isPremium={proPreview}
                expiryLabel={proPreview ? 'Jun 30, 2026' : null}
                payReady
                paying={false}
                success={false}
                payError={note}
                onPay={() => setNote('This preview does not charge.')}
                onAskSomeone={() => setNote('This preview does not open a real pay link.')}
                onDone={() => { window.location.href = '/'; }}
                onBack={() => { window.location.href = '/'; }}
                extra={(
                    <div className="mt-3 space-y-2">
                        <ExamReminderSheet
                            open={pushOn}
                            onNotNow={() => setPushOn(false)}
                            onTurnOn={() => setPushOn(false)}
                        />
                        {giftOpen ? (
                            <div className="flex gap-2">
                                <input
                                    value={recipient}
                                    onChange={(event) => setRecipient(event.target.value)}
                                    placeholder="Email, phone, or leave blank"
                                    className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-background px-3 text-sm"
                                />
                                <button type="button" onClick={() => setNote('This preview does not charge.')} className="h-12 shrink-0 rounded-2xl bg-foreground px-4 text-xs font-black uppercase tracking-wider text-background">
                                    Pay
                                </button>
                            </div>
                        ) : (
                            <button type="button" onClick={() => setGiftOpen(true)} className="h-12 w-full rounded-2xl border border-border text-xs font-bold uppercase tracking-[0.15em]">
                                Gift this plan
                            </button>
                        )}
                        <InviteFriends
                            joined={0}
                            code="k7m2pqrx"
                            pro={proPreview}
                            onWhatsApp={() => setNote('Invite link')}
                            onShare={() => setNote('Share sheet')}
                        />
                    </div>
                )}
            />
        </div>
    );
}
