import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin.js';

const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const CACHE_MS = 60 * 60 * 1000;

export interface ActivityWeek {
    weekStart: string;
    active: number;
    returning: number | null;
    newUsers: number;
    recorded: boolean;
}

export interface ActivityStats {
    weeklyActive: number;
    weeklyReturning: number | null;
    newThisWeek: number;
    weekStart: string;
    trend: ActivityWeek[];
    computedAt: string | null;
}

function lagosDateKey(date: Date): string {
    const shifted = new Date(date.getTime() + LAGOS_OFFSET_MS);
    return shifted.toISOString().slice(0, 10);
}

function lagosMidnight(dateKey: string): Date {
    return new Date(`${dateKey}T00:00:00+01:00`);
}

/** Monday of the Lagos week that contains `date`, as YYYY-MM-DD. */
export function lagosMondayKey(date: Date): string {
    const key = lagosDateKey(date);
    const [year, month, day] = key.split('-').map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day));
    const weekday = utc.getUTCDay();
    const delta = weekday === 0 ? 6 : weekday - 1;
    utc.setUTCDate(utc.getUTCDate() - delta);
    return utc.toISOString().slice(0, 10);
}

function addDays(dateKey: string, days: number): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day + days));
    return utc.toISOString().slice(0, 10);
}

async function countWhere(field: string, op: '>=' | '<', value: Date): Promise<number> {
    const snap = await adminDb().collection('users').where(field, op, value).count().get();
    return snap.data().count;
}

async function countReturning(weekStart: Date): Promise<number | null> {
    try {
        const snap = await adminDb().collection('users')
            .where('lastActiveAt', '>=', weekStart)
            .where('createdAt', '<', weekStart)
            .count()
            .get();
        return snap.data().count;
    } catch (error) {
        console.error('Returning-student count needs the users lastActiveAt+createdAt index:', error);
        return null;
    }
}

function asIso(value: unknown): string | null {
    if (value instanceof Timestamp) return value.toDate().toISOString();
    if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
        const date = (value as { toDate: () => Date }).toDate();
        return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
    }
    return null;
}

async function computeActivity(now = new Date()): Promise<ActivityStats> {
    const weekStart = lagosMondayKey(now);
    const weekStartDate = lagosMidnight(weekStart);
    const [weeklyActive, newThisWeek, weeklyReturning] = await Promise.all([
        countWhere('lastActiveAt', '>=', weekStartDate),
        countWhere('createdAt', '>=', weekStartDate),
        countReturning(weekStartDate),
    ]);

    const database = adminDb();
    const trend: ActivityWeek[] = [];
    for (let ago = 7; ago >= 0; ago -= 1) {
        const key = addDays(weekStart, -7 * ago);
        if (ago === 0) {
            trend.push({
                weekStart: key,
                active: weeklyActive,
                returning: weeklyReturning,
                newUsers: newThisWeek,
                recorded: true,
            });
            continue;
        }
        const saved = await database.doc(`activityRollup/${key}`).get();
        const data = saved.data() || {};
        trend.push({
            weekStart: key,
            active: typeof data.active === 'number' ? data.active : 0,
            returning: typeof data.returning === 'number' ? data.returning : null,
            newUsers: typeof data.newUsers === 'number' ? data.newUsers : 0,
            recorded: saved.exists,
        });
    }

    return {
        weeklyActive,
        weeklyReturning,
        newThisWeek,
        weekStart,
        trend,
        computedAt: now.toISOString(),
    };
}

export async function getActivityStats(force = false): Promise<ActivityStats> {
    const database = adminDb();
    const cacheRef = database.doc('adminStats/activity');
    if (!force) {
        const cache = await cacheRef.get();
        const data = cache.data();
        const computedAt = data?.computedAt?.toDate?.() as Date | undefined;
        if (data?.trend && computedAt && Date.now() - computedAt.getTime() < CACHE_MS) {
            return {
                weeklyActive: Number(data.weeklyActive) || 0,
                weeklyReturning: typeof data.weeklyReturning === 'number' ? data.weeklyReturning : null,
                newThisWeek: Number(data.newThisWeek) || 0,
                weekStart: String(data.weekStart || ''),
                trend: Array.isArray(data.trend) ? data.trend as ActivityWeek[] : [],
                computedAt: asIso(data.computedAt),
            };
        }
    }

    const fresh = await computeActivity();
    const current = fresh.trend[fresh.trend.length - 1];
    await database.doc(`activityRollup/${fresh.weekStart}`).set({
        weekStart: fresh.weekStart,
        active: fresh.weeklyActive,
        returning: fresh.weeklyReturning,
        newUsers: fresh.newThisWeek,
        recorded: true,
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await cacheRef.set({
        ...fresh,
        trend: fresh.trend,
        computedAt: FieldValue.serverTimestamp(),
    });
    if (current) current.recorded = true;
    return fresh;
}
