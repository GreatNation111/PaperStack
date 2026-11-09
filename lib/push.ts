import { adminMessaging } from './firebaseAdmin.js';
import { SITE_ORIGIN } from '../src/lib/siteConfig.js';

const TOKEN_CHUNK = 500;

export interface PushResult {
    successCount: number;
    failureCount: number;
    tokenCount: number;
    invalidTokens: string[];
}

export async function sendPushToTokens(
    tokens: string[],
    title: string,
    body: string,
    data: Record<string, string> = {}
): Promise<PushResult> {
    const unique = [...new Set(tokens.filter(Boolean))];
    let successCount = 0;
    let failureCount = 0;
    const invalidTokens: string[] = [];

    for (let i = 0; i < unique.length; i += TOKEN_CHUNK) {
        const chunk = unique.slice(i, i + TOKEN_CHUNK);
        const appUrl = (process.env.APP_URL || SITE_ORIGIN).replace(/\/$/, '');
        const response = await adminMessaging().sendEachForMulticast({
            tokens: chunk,
            notification: { title, body },
            data,
            webpush: {
                headers: {
                    Urgency: 'high',
                },
                notification: {
                    title,
                    body,
                    icon: '/pwa-192x192.png',
                    badge: '/pwa-192x192.png',
                },
                fcmOptions: { link: `${appUrl}/timetable` },
            },
        });
        successCount += response.successCount;
        failureCount += response.failureCount;

        response.responses.forEach((resp, idx) => {
            if (!resp.success) {
                const errorCode = resp.error?.code;
                if (
                    errorCode === 'messaging/invalid-registration-token' ||
                    errorCode === 'messaging/registration-token-not-registered'
                ) {
                    invalidTokens.push(chunk[idx]);
                }
            }
        });
    }

    return { successCount, failureCount, tokenCount: unique.length, invalidTokens };
}
