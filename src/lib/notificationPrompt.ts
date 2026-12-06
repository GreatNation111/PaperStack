const SNOOZE_KEY = 'paperstack_reminder_snooze_until';
const DAY_MS = 24 * 60 * 60 * 1000;

export function notificationPermission(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
}

/** True only when the browser can still show its own prompt and the student has not snoozed ours. */
export function canAskNotificationSoftPrompt(now = Date.now()): boolean {
    if (notificationPermission() !== 'default') return false;
    try {
        const until = Number(localStorage.getItem(SNOOZE_KEY) || 0);
        if (Number.isFinite(until) && until > now) return false;
    } catch {
        return false;
    }
    return true;
}

/** "Not now" waits this long before we ask again. It does not call the browser prompt. */
export function snoozeNotificationPrompt(now = Date.now(), days = 7): void {
    try {
        localStorage.setItem(SNOOZE_KEY, String(now + days * DAY_MS));
    } catch {
        // Private mode can block storage. Closing the sheet is enough.
    }
}
