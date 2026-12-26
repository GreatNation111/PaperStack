import { getMessaging, getToken } from 'firebase/messaging';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db, app } from '../lib/firebase';
import { isNativeApp } from '@/native/platform';

export const requestNotificationPermissionAndSaveToken = async (userId: string) => {
    if (isNativeApp()) {
        const { registerNativePush } = await import('@/native/push');
        const token = await registerNativePush(userId, { requestPermission: true });
        if (token) {
            await updateDoc(doc(db, 'users', userId), {
                'notificationSettings.pushEnabled': true,
                'notificationSettings.remindersEnabled': true,
            });
        }
        return token;
    }
    try {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
            const messaging = getMessaging(app);

            const targetToken = await getToken(messaging, {
                vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY
            });

            if (targetToken) {
                // Save the FMC token to the user document
                await updateDoc(doc(db, 'users', userId), {
                    fcmTokens: arrayUnion(targetToken),
                    'notificationSettings.pushEnabled': true,
                    'notificationSettings.remindersEnabled': true,
                });
                if (import.meta.env.DEV) console.log('Push notifications enabled and token registered.');
                return targetToken;
            } else {
                console.warn('No registration token available. Request permission to generate one.');
            }
        } else {
            console.warn('Notification permission not granted.');
        }
    } catch (error) {
        console.error('An error occurred while setting up Push Notifications:', error);
    }
    return null;
};
