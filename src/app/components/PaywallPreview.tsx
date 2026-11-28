import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProPaywall } from '@/app/components/ProPaywall';
import { StackyBlob } from '@/features/ai/StackyBlob';
import { UserAvatar } from '@/app/components/UserAvatar';
import { ProBadge } from '@/app/components/ProBadge';
import { parsePaywallReason, preferExamWeek } from '@/lib/paywall';
import { DEFAULT_PRICING_CONFIG, type PlanId } from '@/lib/pricingPlans';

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
                isPremium={false}
                expiryLabel={null}
                payReady
                paying={false}
                success={false}
                payError={note}
                onPay={() => setNote('This preview does not charge.')}
                onAskSomeone={() => setNote('This preview does not open a real pay link.')}
                onDone={() => { window.location.href = '/'; }}
                onBack={() => { window.location.href = '/'; }}
            />
        </div>
    );
}
