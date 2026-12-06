import { useState } from 'react';
import { ExamReminderSheet } from '@/app/components/ExamReminderSheet';
import { PaymentReceipt } from '@/app/components/PaymentReceipt';
import type { ReceiptDetails } from '@/lib/receipt';

const SAMPLE: ReceiptDetails = {
    planName: 'Semester',
    amount: 2400,
    validUntil: '2026-06-30T21:00:00.000Z',
    reference: 'PSK4k9m2xq7n',
    method: 'Card ···· 4081',
    paidAt: '2026-12-06T04:05:00.000Z',
};

/** Dev-only stand-in so the receipt animation can be watched without a payment. */
export function ReceiptPreview() {
    const [run, setRun] = useState(0);
    const [reminders, setReminders] = useState(false);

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
