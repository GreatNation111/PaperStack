import { FieldPath, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { adminAuth, adminDb, adminPresenceDatabase, verifyActiveIdToken } from '../lib/firebaseAdmin.js';

const PAGE_SIZE = 500;
const AUTH_PAGE_SIZE = 1000;
const TIME_ZONE = 'Africa/Lagos';

async function readPresenceMetrics() {
    try {
        const presenceDatabase = adminPresenceDatabase();
        if (!presenceDatabase) {
            return { online: null, recentlyActive: null, configured: false, error: null };
        }

        const presenceSnapshot = await presenceDatabase.ref('presence').get();
        const presenceByUser = presenceSnapshot.val() as Record<string, {
            connections?: Record<string, { state?: string } | null> | null;
        } | null> | null;
        const online = Object.values(presenceByUser || {}).filter(user =>
            Object.values(user?.connections || {}).some(connection => connection?.state === 'online')
        ).length;
        return { online, recentlyActive: null, configured: true, error: null };
    } catch (error) {
        console.error('Could not read live presence metrics:', error);
        return {
            online: null,
            recentlyActive: null,
            configured: Boolean(process.env.FIREBASE_DATABASE_URL?.trim()),
            error: 'Live presence is temporarily unavailable.',
        };
    }
}

function getDateKey(date: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    const part = (type: string) => parts.find(value => value.type === type)?.value || '';
    return `${part('year')}-${part('month')}-${part('day')}`;
}

function calendarKey(offsetDays: number) {
    const today = getDateKey(new Date());
    const [year, month, day] = today.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
}

function calendarMonthKey(offsetMonths: number) {
    const today = getDateKey(new Date());
    const [year, month] = today.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1 + offsetMonths, 1)).toISOString().slice(0, 10);
}

export default async function handler(req: any, res: any) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed. Use GET.' });
    }

    const authorization = String(req.headers?.authorization || '');
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Authentication is required.' });

    try {
        const caller = await verifyActiveIdToken(token);
        const database = adminDb();
        const actorAdmin = await database.collection('admins').doc(caller.uid).get();
        if (!actorAdmin.exists) {
            return res.status(403).json({ error: 'Administrator access is required.' });
        }

        const presence = await readPresenceMetrics();
        if (req.query?.presenceOnly === '1') {
            return res.status(200).json({ presence });
        }

        const today = getDateKey(new Date());
        const todayDate = new Date(`${today}T00:00:00Z`);
        const weekday = todayDate.getUTCDay();
        const monthStart = calendarMonthKey(0);
        const weekStart = calendarKey(-weekday);
        const profilesRef = database.collection('users');
        const profileCountPromise = profilesRef.count().get();
        const adminDocsPromise = database.collection('admins').select().get();

        const adminIds = new Set<string>();
        const adminDocs = await adminDocsPromise;
        adminDocs.docs.forEach(snapshot => adminIds.add(snapshot.id));

        let authAccountCount = 0;
        let adminAccountCount = 0;
        let missingProfileCount = 0;
        let newToday = 0;
        let newThisWeek = 0;
        let newThisMonth = 0;
        let signedInLast30Days = 0;
        const chartDays = Array.from({ length: 14 }, (_, index) => {
            const date = calendarKey(index - 13);
            return { date, count: 0 };
        });
        const chartCounts = new Map(chartDays.map(day => [day.date, day]));
        let pageToken: string | undefined;

        do {
            const page = await adminAuth().listUsers(AUTH_PAGE_SIZE, pageToken);
            authAccountCount += page.users.length;
            const profileRefs = page.users.map(user => profilesRef.doc(user.uid));
            const profileSnapshots = profileRefs.length ? await database.getAll(...profileRefs) : [];
            missingProfileCount += profileSnapshots.filter(snapshot => !snapshot.exists).length;

            for (const account of page.users) {
                if (adminIds.has(account.uid)) adminAccountCount++;
                const created = new Date(account.metadata.creationTime);
                const createdKey = getDateKey(created);
                if (createdKey === today) newToday++;
                if (createdKey >= weekStart && createdKey <= today) newThisWeek++;
                if (createdKey >= monthStart && createdKey <= today) newThisMonth++;
                const chartDay = chartCounts.get(createdKey);
                if (chartDay) chartDay.count++;
                if (account.metadata.lastSignInTime
                    && Date.now() - new Date(account.metadata.lastSignInTime).getTime() <= 30 * 24 * 60 * 60 * 1000) {
                    signedInLast30Days++;
                }
            }
            pageToken = page.pageToken;
        } while (pageToken);

        let pushSettingsEnabled = 0;
        let storedTokenProfiles = 0;
        let pushCandidateProfiles = 0;
        const storedTokens = new Set<string>();
        let contributorProfiles = 0;
        const departmentCounts: Record<string, number> = {};
        const levelCounts: Record<string, number> = {};
        let lastProfile: QueryDocumentSnapshot | undefined;
        while (true) {
            let query = profilesRef.orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
            if (lastProfile) query = query.startAfter(lastProfile);
            const page = await query.select(
                'notificationSettings',
                'fcmTokens',
                'role',
                'department',
                'departmentId',
                'level',
            ).get();
            if (page.empty) break;

            for (const profile of page.docs) {
                // Admin accounts are operational identities, not student audience.
                if (adminIds.has(profile.id)) continue;
                const data = profile.data();
                if (data.role === 'contributor') contributorProfiles++;
                const department = data.department || data.departmentId || 'Unassigned';
                departmentCounts[department] = (departmentCounts[department] || 0) + 1;
                const level = data.level || 'Unknown';
                levelCounts[level] = (levelCounts[level] || 0) + 1;
                const tokens = Array.isArray(data.fcmTokens)
                    ? data.fcmTokens.filter((value: unknown): value is string => typeof value === 'string' && value.length > 0)
                    : [];
                if (data.notificationSettings?.pushEnabled === true) pushSettingsEnabled++;
                if (tokens.length) storedTokenProfiles++;
                if (data.notificationSettings?.pushEnabled === true && tokens.length) pushCandidateProfiles++;
                tokens.forEach((value: string) => storedTokens.add(value));
            }

            lastProfile = page.docs[page.docs.length - 1];
            if (page.size < PAGE_SIZE) break;
        }

        const installationQuery = database.collection('pwa_installations');
        let installationCount = 0;
        let confirmedInstallationCount = 0;
        let detectedInstallationCount = 0;
        const installedUserIds = new Set<string>();
        let lastInstallation: QueryDocumentSnapshot | undefined;
        while (true) {
            let query = installationQuery.orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
            if (lastInstallation) query = query.startAfter(lastInstallation);
            const page = await query.select('userId', 'status').get();
            if (page.empty) break;

            for (const installation of page.docs) {
                const data = installation.data();
                if (data.status !== 'confirmed' && data.status !== 'detected') continue;
                if (typeof data.userId !== 'string' || adminIds.has(data.userId)) continue;
                installationCount++;
                if (data.status === 'confirmed') confirmedInstallationCount++;
                else detectedInstallationCount++;
                installedUserIds.add(data.userId);
            }

            lastInstallation = page.docs[page.docs.length - 1];
            if (page.size < PAGE_SIZE) break;
        }

        // Aggregate privacy-safe Academic Features adoption metrics
        const academicActiveUsers = new Set<string>();
        let cgpaUsers = 0;
        let cgpaTotalUses = 0;
        let semesterGpaUsers = 0;
        let semesterGpaTotalUses = 0;
        let resultImportUsers = 0;
        let resultImportTotalUses = 0;
        const plannerUserSet = new Set<string>();
        let plannerTotalUses = 0;
        let academicSpaceUsers = 0;
        let academicSpaceTotalViews = 0;
        let savedRecordUsers = 0;

        try {
            const [usageSnap, plannerSnap, recordsSnap] = await Promise.all([
                database.collection('academic_feature_usage').get(),
                database.collection('academic_planner_usage').select('uid', 'used').get(),
                database.collection('academic_records').select().get(),
            ]);

            for (const docSnap of usageSnap.docs) {
                if (adminIds.has(docSnap.id)) continue;
                const d = docSnap.data();
                academicActiveUsers.add(docSnap.id);

                const cgpaCount = Number(d.cgpaCalculations) || 0;
                if (cgpaCount > 0) {
                    cgpaUsers++;
                    cgpaTotalUses += cgpaCount;
                }

                const semCount = Number(d.semesterGpaCalculations) || 0;
                if (semCount > 0) {
                    semesterGpaUsers++;
                    semesterGpaTotalUses += semCount;
                }

                const impCount = Number(d.resultImports) || 0;
                if (impCount > 0) {
                    resultImportUsers++;
                    resultImportTotalUses += impCount;
                }

                const planCount = Number(d.targetPlannerRuns) || 0;
                if (planCount > 0) {
                    plannerUserSet.add(docSnap.id);
                    plannerTotalUses += planCount;
                }

                const spaceCount = Number(d.academicSpaceViews) || 0;
                if (spaceCount > 0) {
                    academicSpaceUsers++;
                    academicSpaceTotalViews += spaceCount;
                }
            }

            let serverPlannerTotal = 0;
            for (const docSnap of plannerSnap.docs) {
                const d = docSnap.data();
                const uid = typeof d.uid === 'string' ? d.uid : docSnap.id.split('_')[0];
                if (!uid || adminIds.has(uid)) continue;
                const usedCount = Number(d.used) || 0;
                if (usedCount > 0) {
                    academicActiveUsers.add(uid);
                    plannerUserSet.add(uid);
                    serverPlannerTotal += usedCount;
                }
            }
            if (serverPlannerTotal > plannerTotalUses) {
                plannerTotalUses = serverPlannerTotal;
            }

            for (const docSnap of recordsSnap.docs) {
                if (adminIds.has(docSnap.id)) continue;
                academicActiveUsers.add(docSnap.id);
                savedRecordUsers++;
            }
        } catch (academicMetricsError) {
            console.warn('Could not read academic feature usage metrics:', academicMetricsError);
        }

        const profileCount = (await profileCountPromise).data().count;
        return res.status(200).json({
            authenticationAccounts: authAccountCount,
            studentAccounts: authAccountCount - adminAccountCount,
            administratorAccounts: adminAccountCount,
            firestoreProfiles: profileCount,
            authenticationAccountsWithoutProfiles: missingProfileCount,
            newAccounts: { today: newToday, thisWeek: newThisWeek, thisMonth: newThisMonth },
            signedInLast30Days,
            profileAnalytics: {
                contributors: contributorProfiles,
                departments: Object.entries(departmentCounts).sort((a, b) => b[1] - a[1]),
                levels: Object.entries(levelCounts).sort((a, b) => b[1] - a[1]),
                chartData: chartDays.map(day => ({
                    date: day.date,
                    count: day.count,
                    label: new Intl.DateTimeFormat('en-GB', {
                        timeZone: TIME_ZONE,
                        day: 'numeric',
                        month: 'short',
                    }).format(new Date(`${day.date}T12:00:00Z`)),
                })),
            },
            notificationMetrics: {
                pushSettingsEnabled,
                profilesWithStoredTokens: storedTokenProfiles,
                distinctStoredTokens: storedTokens.size,
                pushCandidateProfiles,
                browserPermission: null,
                verifiedValidTokens: null,
            },
            presence,
            pwaInstallations: {
                uniqueUsers: installedUserIds.size,
                totalRecorded: installationCount,
                confirmed: confirmedInstallationCount,
                detected: detectedInstallationCount,
            },
            academicMetrics: {
                uniqueActiveUsers: academicActiveUsers.size,
                totalInteractions:
                    cgpaTotalUses +
                    semesterGpaTotalUses +
                    resultImportTotalUses +
                    plannerTotalUses +
                    academicSpaceTotalViews,
                cgpaCalculator: { uniqueUsers: cgpaUsers, totalUses: cgpaTotalUses },
                semesterGpaCalculator: { uniqueUsers: semesterGpaUsers, totalUses: semesterGpaTotalUses },
                resultImport: { uniqueUsers: resultImportUsers, totalUses: resultImportTotalUses },
                targetPlanner: { uniqueUsers: plannerUserSet.size, totalUses: plannerTotalUses },
                academicSpace: { uniqueUsers: academicSpaceUsers, totalViews: academicSpaceTotalViews },
                savedRecordsUsers: savedRecordUsers,
            },
        });
    } catch (error: any) {
        console.error('Admin user metrics failed:', error);
        if (error.code?.startsWith('auth/')) {
            return res.status(401).json({ error: 'Your administrator session is no longer valid.' });
        }
        return res.status(500).json({ error: 'Could not load user metrics.' });
    }
}
