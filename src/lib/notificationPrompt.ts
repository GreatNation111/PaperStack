import { useEffect, useSyncExternalStore } from 'react';
import { isNativeApp } from '@/native/platform';

type Permission = NotificationPermission | 'unsupported';
let nativePermission: Permission = 'unsupported';
const subscribers = new Set<() => void>();
const subscribe = (listener: () => void) => {
    subscribers.add(listener);
    return () => { subscribers.delete(listener); };
};

export function setNativeNotificationPermission(value: string): Permission {
    const next = value === 'granted' || value === 'denied' ? value
        : value === 'prompt' || value === 'prompt-with-rationale' ? 'default' : 'unsupported';
    if (nativePermission !== next) {
        nativePermission = next;
        subscribers.forEach((listener) => listener());
    }
    return next;
}

export async function refreshNativeNotificationPermission(): Promise<Permission> {
    if (!isNativeApp()) return notificationPermission();
    try {
        const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
        return setNativeNotificationPermission((await FirebaseMessaging.checkPermissions()).receive);
    } catch { return nativePermission; }
}

/** Native WebViews may not implement the browser Notification API. */
export function useNotificationPermission(): Permission {
    const permission = useSyncExternalStore(subscribe, notificationPermission, () => 'unsupported' as Permission);
    useEffect(() => {
        if (isNativeApp()) void refreshNativeNotificationPermission();
    }, []);
    return permission;
}

const SNOOZE_KEY = 'paperstack_reminder_snooze_until';
const DAY_MS = 24 * 60 * 60 * 1000;

export function notificationPermission(): NotificationPermission | 'unsupported' {
    if (isNativeApp()) return nativePermission;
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
