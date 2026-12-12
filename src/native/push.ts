import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { isNativeApp, nativePlatform } from './platform';

const CHANNEL_ID = 'paperstack';
let listening = false;
let activeUid: string | null = null;

export function setNativePushUid(uid: string | null): void {
    activeUid = uid;
}

async function saveFcmToken(userId: string, token: string): Promise<string> {
    await updateDoc(doc(db, 'users', userId), {
        fcmTokens: arrayUnion(token),
        'notificationSettings.pushEnabled': true,
        'notificationSettings.remindersEnabled': true,
    });
    return token;
}

/**
 * Registers the FCM device token on the same `users.fcmTokens` array the server
 * already reads. Android and iOS both go through Firebase Messaging so the
 * token is an FCM token, not a raw APNs token.
 */
export async function registerNativePush(userId: string): Promise<string | null> {
    if (!isNativeApp()) return null;
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    const permission = await FirebaseMessaging.requestPermissions();
    if (permission.receive !== 'granted') return null;
    if (nativePlatform() === 'android') {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        await PushNotifications.createChannel({
            id: CHANNEL_ID,
            name: 'PaperStack',
            description: 'Exam reminders and study alerts',
            importance: 5,
            visibility: 1,
        }).catch(() => undefined);
    }
    const result = await FirebaseMessaging.getToken();
    if (!result.token) return null;
    return saveFcmToken(userId, result.token);
}

export async function listenForNativePush(onOpen: (data: unknown) => void): Promise<void> {
    if (!isNativeApp() || listening) return;
    listening = true;
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    await FirebaseMessaging.addListener('notificationActionPerformed', (event) => {
        onOpen(event.notification?.data);
    });
    await FirebaseMessaging.addListener('tokenReceived', (event) => {
        const token = event.token;
        if (!token || !activeUid) return;
        void saveFcmToken(activeUid, token).catch(() => undefined);
    });
}
