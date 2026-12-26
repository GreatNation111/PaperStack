import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { setNativeNotificationPermission } from '@/lib/notificationPrompt';
import type { PluginListenerHandle } from '@capacitor/core';
import { isNativeApp, nativePlatform } from './platform';

const CHANNEL_ID = 'paperstack';
let activeUid: string | null = null;

export function setNativePushUid(uid: string | null): void {
    activeUid = uid;
}

async function saveFcmToken(userId: string, token: string): Promise<string> {
    await updateDoc(doc(db, 'users', userId), {
        fcmTokens: arrayUnion(token),
    });
    return token;
}

/**
 * Registers the FCM device token on the same `users.fcmTokens` array the server
 * already reads. Android and iOS both go through Firebase Messaging so the
 * token is an FCM token, not a raw APNs token.
 */
export async function registerNativePush(userId: string, options: { requestPermission?: boolean } = {}): Promise<string | null> {
    if (!isNativeApp()) return null;
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    const permission = options.requestPermission === true
        ? await FirebaseMessaging.requestPermissions()
        : await FirebaseMessaging.checkPermissions();
    if (setNativeNotificationPermission(permission.receive) !== 'granted') return null;
    if (nativePlatform() === 'android') {
        await FirebaseMessaging.createChannel({
            id: CHANNEL_ID,
            name: 'PaperStack',
            description: 'Exam reminders and study alerts',
            importance: 5,
            visibility: 1,
        }).catch(() => undefined);
    }
    const result = await FirebaseMessaging.getToken();
    if (!result.token || auth.currentUser?.uid !== userId) return null;
    return saveFcmToken(userId, result.token);
}

export async function listenForNativePush(onOpen: (data: unknown) => void): Promise<() => Promise<void>> {
    const handles: PluginListenerHandle[] = [];
    const cleanup = async () => {
        await Promise.allSettled(handles.map((handle) => handle.remove()));
    };
    if (!isNativeApp()) return cleanup;
    try {
        const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
        handles.push(await FirebaseMessaging.addListener('notificationActionPerformed', (event) => {
            onOpen(event.notification?.data);
        }));
        handles.push(await FirebaseMessaging.addListener('tokenReceived', (event) => {
            const token = event.token;
            const uid = activeUid;
            if (!token || !uid || auth.currentUser?.uid !== uid) return;
            void saveFcmToken(uid, token).catch(() => undefined);
        }));
    } catch {
        await cleanup();
    }
    return cleanup;
}
