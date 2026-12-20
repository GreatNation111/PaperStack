import {schoolPath,schoolOfProfile} from '../src/lib/campus.js';
import { adminDb } from './firebaseAdmin.js';
import { sendPushToTokens } from './push.js';
import { inQuietHours, lagosDateKey, pickStudyCampaign } from '../src/lib/growth.js';

function textList(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
}

export function studyPushesAllowed(user: {
    notificationSettings?: { pushEnabled?: boolean; remindersEnabled?: boolean };
} | null | undefined, now = new Date()): boolean {
    if (!user) return false;
    if (user.notificationSettings?.pushEnabled === false) return false;
    if (user.notificationSettings?.remindersEnabled === false) return false;
    return !inQuietHours(now);
}

export async function sendDueStudyPush(
    userId: string,
    user: Record<string, unknown>,
    nextExam: { courseCode: string; daysAway: number } | null,
    now = new Date(),
): Promise<boolean> {
    if (!studyPushesAllowed(user as { notificationSettings?: { pushEnabled?: boolean; remindersEnabled?: boolean } }, now)) {
        return false;
    }
    const today = lagosDateKey(now);
    if (user.lastStudyPushOn === today) return false;
    const createdAt = typeof (user.createdAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
        ? (user.createdAt as { toDate: () => Date }).toDate()
        : null;
    const sentIds = textList(user.studyPushIds);
    const campaign = pickStudyCampaign({
        now,
        createdAt,
        nextExam,
        sentIds,
        alreadyPushedToday: false,
        remindersEnabled: (user.notificationSettings as { remindersEnabled?: boolean } | undefined)?.remindersEnabled,
        pushEnabled: (user.notificationSettings as { pushEnabled?: boolean } | undefined)?.pushEnabled,
    });
    if (!campaign) return false;

    const tokens = textList(user.fcmTokens);
    if (!tokens.length) return false;
    const result = await sendPushToTokens(tokens, campaign.title, campaign.body, {
        type: 'study',
        link: campaign.path,
    }, campaign.path);
    if (result.successCount < 1) return false;

    const db = adminDb();
    const nextTokens = result.invalidTokens.length
        ? tokens.filter((token) => !result.invalidTokens.includes(token))
        : null;
    await db.doc(`users/${userId}`).set({
        lastStudyPushOn: today,
        studyPushIds: [...sentIds, campaign.id].slice(-24),
        ...(nextTokens ? { fcmTokens: nextTokens } : {}),
    }, { merge: true });
    await db.collection(schoolPath(schoolOfProfile(user),'notifications')).add({
        title: campaign.title,
        body: campaign.body,
        message: campaign.body,
        type: 'info',
        target: 'user',
        targetId: userId,
        source: 'study_campaign',
        createdAt: now,
    });
    return true;
}

export async function markStudyPushDay(userId: string, now = new Date()): Promise<void> {
    await adminDb().doc(`users/${userId}`).set({
        lastStudyPushOn: lagosDateKey(now),
    }, { merge: true });
}
