import { adminMessaging } from './firebaseAdmin.js';

const TOKEN_CHUNK = 500;

export async function sendPushToTokens(
    tokens: string[],
    title: string,
    body: string,
    data: Record<string, string> = {}
) {
    const unique = [...new Set(tokens.filter(Boolean))];
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < unique.length; i += TOKEN_CHUNK) {
        const chunk = unique.slice(i, i + TOKEN_CHUNK);
        const appUrl = process.env.APP_URL || 'https://paperstack.com.ng';
        const response = await adminMessaging().sendEachForMulticast({
            tokens: chunk,
            notification: { title, body },
            data,
            webpush: {
                fcmOptions: { link: `${appUrl}/timetable` },
            },
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
    }

    return { successCount, failureCount, tokenCount: unique.length };
}
