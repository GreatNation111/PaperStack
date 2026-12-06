import { useRef, useState } from 'react';
import { ExamReminderSheet } from '@/app/components/ExamReminderSheet';
import { lightHaptic } from '@/lib/haptics';
import { snoozeNotificationPrompt } from '@/lib/notificationPrompt';
import { requestNotificationPermissionAndSaveToken } from '@/services/messaging';
import { toast } from '@/lib/toast';

export function ExamReminderPrompt({
    open,
    userId,
    onClose,
    onGranted,
}: {
    open: boolean;
    userId: string | null;
    onClose: () => void;
    onGranted?: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const granted = useRef(false);
    const unsupported = typeof Notification === 'undefined';
    const blocked = unsupported || Notification.permission !== 'default';

    if (!open || blocked) return null;

    const dismiss = () => {
        if (granted.current) {
            granted.current = false;
            onClose();
            return;
        }
        snoozeNotificationPrompt();
        onClose();
    };

    const turnOn = async () => {
        if (!userId || busy) return;
        setBusy(true);
        try {
            const token = await requestNotificationPermissionAndSaveToken(userId);
            const allowed = Boolean(token) || (typeof Notification !== 'undefined' && Notification.permission === 'granted');
            if (allowed) {
                granted.current = true;
                lightHaptic(12);
                toast.success({ title: 'Reminders are on' });
                onGranted?.();
                onClose();
                return;
            }
            if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
                granted.current = true;
                toast.info({ title: 'Reminders stay off until you allow them in your phone settings.' });
                onClose();
                return;
            }
            onClose();
        } finally {
            setBusy(false);
        }
    };

    return (
        <ExamReminderSheet
            open={open}
            busy={busy}
            onNotNow={dismiss}
            onTurnOn={() => void turnOn()}
        />
    );
}
