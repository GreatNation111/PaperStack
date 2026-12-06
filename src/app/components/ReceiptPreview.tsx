import { useState } from 'react';
import { ExamReminderSheet } from '@/app/components/ExamReminderSheet';
import { PaymentReceipt } from '@/app/components/PaymentReceipt';
import { computePlanExpiry, DEFAULT_PRICING_CONFIG, planById } from '@/lib/pricingPlans';
import type { ReceiptDetails } from '@/lib/receipt';

const paidAt = new Date('2026-12-06T04:05:00.000Z');
const semester = planById(DEFAULT_PRICING_CONFIG, 'semester');
const SAMPLE: ReceiptDetails = {
    planName: semester?.name || 'Semester',
    amount: semester?.amount || 2400,
    validUntil: semester
        ? computePlanExpiry({ plan: semester, now: paidAt, exams: [] }).toISOString()
        : null,
    reference: 'PSK4k9m2xq7n',
    method: 'Card ···· 4081',
    paidAt: paidAt.toISOString(),
};

/** Dev-only stand-in so the receipt animation can be watched without a payment. */
export function ReceiptPreview() {
    const [run, setRun] = useState(0);
    const [reminders, setReminders] = useState(false);
    if (import.meta.env?.DEV !== true) return null;

    return (
        <div className="min-h-screen bg-background px-6 pt-safe pb-safe">
            <div className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center py-10">
                <PaymentReceipt
                    key={run}
                    details={SAMPLE}
                    onStudy={() => { window.location.href = '/'; }}
                />
                <div className="mt-8 flex gap-3">
                    <button type="button" className="text-xs font-bold text-secondary" onClick={() => setRun((value) => value + 1)}>
                        Play again
                    </button>
                    <button type="button" className="text-xs font-bold text-secondary" onClick={() => setReminders(true)}>
                        Show reminder
                    </button>
                </div>
            </div>
            <ExamReminderSheet
                open={reminders}
                onNotNow={() => setReminders(false)}
                onTurnOn={() => setReminders(false)}
            />
        </div>
    );
}
