import { useMemo } from 'react';
import {currentPolicy} from '@/lib/currentSchool';
import {effectivePricing} from '@/lib/schoolPolicy';
import { currentSchool } from '@/lib/currentSchool';
import { schoolOfProfile } from '@/lib/campus';
import { campusPath, personalPath } from '@/lib/currentSchool';
import { useState, useEffect } from 'react';
import {
    collection,
    getDocs,
    getDoc,
    query,
    where,
    orderBy,
    limit,
    onSnapshot,
    doc,
    setDoc,
    updateDoc,
    addDoc,
    deleteDoc,
    documentId,
    or
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { User } from 'firebase/auth';
import { createSessionDisplayCache, isAccessDenied } from '@/lib/sessionDisplayCache';
import { resolveAvatarPhoto } from '@/lib/avatar';
import { resolvePricingConfig, type ResolvedPricing } from '@/lib/pricingPlans';
import { getPaperAcademicYear, normalizePaperSemester } from '@/utils/academicYear';
import { isPaperPublished } from '@/utils/paperStatus';

export interface Department {
    levels?: string[];
    // The department ID is the stored campus + department selection.
    schoolName?: string;
    options?: string[];
    id: string;
    name: string;
    code?: string;
    icon?: string;
    iconUrl?: string;
    backgroundUrl?: string;
}

export interface Course {
    id: string;
    code: string;
    title: string;
    departmentId: string;
    departmentIds?: string[];
    level: string;
    semester?: string;
    academicYear?: string;
    academicYearKey?: string;
    paperAcademicYearKeys?: string[];
    papers?: number;
    paperCount?: number;
    units?: number | null;
    unitsVerified?: boolean;
    option?: string | null;
    programme?: string | null;
    source?: string;
    lecturer?: string;
    driveFolderUrl?: string; // MVP: Google Drive folder containing papers
}

export interface Contributor {
    id?: string;
    name: string;
    course: string;
    count: number;
    date: string;
    department?: string;
    contributionCount?: number;
    levelOrYear?: string;
    badge?: string;
    avatar?: string;
    isPremium?: boolean;
}

export interface Paper {
    id: string;
    title: string;
    code: string;
    year: string;
    academicYear?: string;
    academicYearKey?: string;
    semester: string;
    type: string;
    pdfUrl?: string;
    richTextContent?: string;
    driveFolderUrl?: string;
    thumbnailUrl?: string;
    pageCount?: number;
    downloads: number;
    isBookmarked?: boolean;
    courseId?: string;
    departmentId?: string;
    departmentIds?: string[];
}

function getPaperAcademicFields(data: any) {
    const academicYear = getPaperAcademicYear(data);
    return {
        year: data.year || academicYear.label,
        academicYear: data.academicYear || academicYear.label,
        academicYearKey: data.academicYearKey || academicYear.key,
        semester: normalizePaperSemester(data.semester),
    };
}

export interface UserProfile {
    name?: string;
    email?: string;
    departmentId?: string;
    department?: string;
    level?: string;
    programme?: string;
    option?: string;
    avatar?: string;
    avatarMode?: 'photo' | 'google' | 'blob';
    notificationSettings?: NotificationSettings;
    savedPapers?: string[]; // Array of paper IDs
    downloadsCount?: number; // Track PDF downloads
    isPremium: boolean;
    premiumExpiresAt?: any; // Firestore Timestamp
    premiumReference?: string;
    premiumPlanId?: string;
    premiumPlanName?: string;
    premiumStartedAt?: any;
    autoRenew?: boolean;
    paystackAuthReusable?: boolean;
    paystackCardLast4?: string;
    paystackCardBank?: string;
    createdAt?: any;
    // WhatsApp Student Community Invitation state
    communityInviteDismissed?: boolean;
    communityInviteClicked?: boolean;
    communityInviteClickedAt?: any;
    communityInviteDismissedAt?: any;
    communityInviteSeen?: boolean;
    communityInviteSeenAt?: any;
}

function toJsDate(value: any): Date | null {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    if (typeof value === 'object' && typeof value.seconds === 'number') {
        return new Date(value.seconds * 1000);
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function isPremiumActive(profile: UserProfile | null | undefined): boolean {
    if (!profile?.isPremium) return false;
    const expiry = toJsDate(profile.premiumExpiresAt);
    if (!expiry) return true;
    return expiry.getTime() > Date.now();
}

export function getPremiumExpiryDate(profile: UserProfile | null | undefined): Date | null {
    return toJsDate(profile?.premiumExpiresAt);
}

export function hasSavedCard(profile: UserProfile | null | undefined): boolean {
    return Boolean(profile?.paystackAuthReusable && profile?.paystackCardLast4);
}

export { formatNaira } from '@/lib/pricingPlans';

export type NotificationSwipeAction = 'markRead' | 'delete' | 'none';

export interface NotificationSettings {
    pushEnabled?: boolean;
    remindersEnabled?: boolean;
    swipeRightAction?: NotificationSwipeAction;
    swipeLeftAction?: NotificationSwipeAction;
}

export interface Notification {
    id: string;
    title: string;
    body: string; // Changed from message to body to match Admin
    message?: string; // Backwards compatibility
    type: 'info' | 'alert' | 'warning' | 'success';
    target?: 'global' | 'department' | 'user';
    targetId?: string;
    createdAt: any;
    isRead: boolean;
}

export interface StudentFeedback {
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
    userAvatar?: string;
    departmentId?: string;
    departmentName?: string;
    level?: string;
    rating: number;
    message?: string;
    contextPath?: string;
    createdAt: any;
    updatedAt?: any;
}

const WELCOME_NOTIFICATION_ID = 'paperstack_welcome';
const WELCOME_NOTIFICATION_TITLE = 'Welcome to PaperStack';
const WELCOME_NOTIFICATION_BODY = 'Your study hub is ready. Set your department and level in Profile, explore past questions by course, save useful papers to your Library, and check Notifications for new uploads and important academic updates.';

let departmentsCache: Department[] | null = null;
const coursesCache: Record<string, Course[]> = {};
let allCoursesCache: Course[] | null = null;
let contributorsCache: Contributor[] | null = null;
const bookmarkedCoursesCache: Record<string, Course[]> = {};
const recentCoursesCache: Record<string, Course[]> = {};
const downloadedPapersCache: Record<string, Paper[]> = {};
const userProfileCache: Record<string, UserProfile> = {};
let globalConfigCache: GlobalConfig | null = null;
let pricingConfigCache: ResolvedPricing | null | undefined = undefined;
const timetableCache: Record<string, Timetable | null> = {};
const repeatedQuestionsCache: Record<string, RepeatedQuestionsData | null> = {};
let catalogCoursesCache: CatalogCourse[] | null = null;
let curriculumAssociationsCache: CurriculumAssociationRecord[] | null = null;
const personalEventsCache: Record<string, PersonalTimetableEvent[]> = {};
const personalOverridesCache: Record<string, Record<string, PersonalExamOverride>> = {};

function readStoredUserProfile(userId: string | undefined): UserProfile | null {
    if (!userId) return null;
    if (userProfileCache[userId]) {
        const cached = userProfileCache[userId];
        return { ...cached, isPremium: isPremiumActive(cached) };
    }
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(`paperstack_user_profile_${userId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as UserProfile;
        const hydrated = { ...parsed, isPremium: isPremiumActive(parsed) };
        userProfileCache[userId] = hydrated;
        return hydrated;
    } catch {
        return null;
    }
}

function writeStoredUserProfile(userId: string, profile: UserProfile | null) {
    if (!userId) return;
    if (!profile) {
        delete userProfileCache[userId];
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.removeItem(`paperstack_user_profile_${userId}`);
            } catch {
                // Ignore storage errors
            }
        }
        return;
    }
    const expiryDate = toJsDate(profile.premiumExpiresAt);
    const serializable: UserProfile = {
        ...profile,
        premiumExpiresAt: expiryDate ? expiryDate.toISOString() : profile.premiumExpiresAt ?? null,
        isPremium: isPremiumActive(profile),
    };
    userProfileCache[userId] = serializable;
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(`paperstack_user_profile_${userId}`, JSON.stringify(serializable));
        } catch {
            // Ignore storage quota errors
        }
    }
}

export function clearCourseDataCaches() {
    Object.keys(coursesCache).forEach(key => delete coursesCache[key]);
    allCoursesCache = null;
    Object.keys(bookmarkedCoursesCache).forEach(key => delete bookmarkedCoursesCache[key]);
    Object.keys(recentCoursesCache).forEach(key => delete recentCoursesCache[key]);
    Object.keys(downloadedPapersCache).forEach(key => delete downloadedPapersCache[key]);
}

function normalizeDepartmentIds(data: { departmentId?: string; departmentIds?: unknown }) {
    if (Array.isArray(data.departmentIds) && data.departmentIds.length > 0) {
        return data.departmentIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
    }
    return data.departmentId ? [data.departmentId] : [];
}

function mapPaperData(id: string, data: any): Paper {
    const departmentIds = normalizeDepartmentIds(data);
    const academicFields = getPaperAcademicFields(data);

    return {
        id,
        title: data.title || `${data.courseCode || data.code || ''} ${academicFields.academicYear}`.trim(),
        code: data.courseCode || data.code || '',
        ...academicFields,
        type: data.type || '',
        pdfUrl: data.pdfUrl || data.url || '',
        richTextContent: data.richTextContent || '',
        driveFolderUrl: data.driveFolderUrl || '',
        thumbnailUrl: data.thumbnailUrl || '',
        pageCount: data.pageCount || undefined,
        downloads: data.downloads || 0,
        courseId: data.courseId || data.course || undefined,
        departmentId: data.departmentId || departmentIds[0],
        departmentIds,
    } as Paper;
}

function mapCourseDoc(d: any): Course {
    const data = d.data() as any;
    const departmentIds = normalizeDepartmentIds(data);
    return {
        id: d.id,
        ...data,
        departmentId: data.departmentId || departmentIds[0] || '',
        departmentIds,
    } as Course;
}

async function mergeCoursePageCounts(courses: Course[], departmentId?: string) {
    const papersQuery = departmentId
        ? query(
            collection(db, campusPath('papers')),
            or(
                where('departmentId', '==', departmentId),
                where('departmentIds', 'array-contains', departmentId)
            )
        )
        : query(collection(db, campusPath('papers')));

    const papersSnapshot = await getDocs(papersQuery);
    const paperCountsByCourse: Record<string, number> = {};
    const paperYearsByCourse: Record<string, Set<string>> = {};
    const pageCountsByCourse = papersSnapshot.docs.reduce<Record<string, number>>((counts, paperDoc) => {
        const data = paperDoc.data() as any;
        if (!isPaperPublished(data)) return counts; // draft papers are admin-only until published
        const pageCount = Number(data.pageCount || 0);
        const yearKey = getPaperAcademicYear(data).key;
        const courseIds: string[] = Array.isArray(data.courseIds)
            ? data.courseIds.filter((id: unknown): id is string => typeof id === 'string')
            : [];
        if (typeof data.courseId === 'string') courseIds.push(data.courseId);

        for (const courseId of new Set(courseIds)) {
            if (courseId) {
                paperCountsByCourse[courseId] = (paperCountsByCourse[courseId] || 0) + 1;
                if (yearKey) {
                    if (!paperYearsByCourse[courseId]) {
                        paperYearsByCourse[courseId] = new Set<string>();
                    }
                    paperYearsByCourse[courseId].add(yearKey);
                }
                if (pageCount > 0) {
                    counts[courseId] = Math.max(counts[courseId] || 0, pageCount);
                }
            }
        }
        return counts;
    }, {});

    return courses.map(course => ({
        ...course,
        papers: pageCountsByCourse[course.id] ?? course.papers ?? 0,
        paperCount: paperCountsByCourse[course.id] ?? (course.papers ? 1 : 0),
        paperAcademicYearKeys: paperYearsByCourse[course.id]
            ? Array.from(paperYearsByCourse[course.id])
            : [],
    }));
}

export function useDepartments() {
    const [departments, setDepartments] = useState<Department[]>(departmentsCache || []);
    const [loading, setLoading] = useState(!departmentsCache);

    useEffect(() => {
        let isMounted = true;
        const fetchDepartments = async () => {
            try {
                const q = query(collection(db, campusPath('departments')));
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const depts: Department[] = snapshot.docs.map((d: any) => {
                    const data = d.data() as any;
                    return {
                        id: d.id,
                        name: data.name || d.id,
                        schoolName: typeof data.schoolName === 'string' ? data.schoolName : undefined,
                        options: Array.isArray(data.options) ? data.options.filter((s: unknown) => typeof s === 'string' && s.trim()) : undefined,
                        code: data.code,
                        icon: data.icon,
                        iconUrl: data.iconUrl,
                        backgroundUrl: data.backgroundUrl,
                    };
                });
                departmentsCache = depts;
                setDepartments(depts);
            } catch (err) {
                console.error('Error fetching departments:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchDepartments();
        return () => { isMounted = false; };
    }, []);

    return { departments, loading };
}


export function useCourses(departmentId: string | undefined) {
    const cacheKey = departmentId || '';
    const [courses, setCourses] = useState<Course[]>(coursesCache[cacheKey] || []);
    const [loading, setLoading] = useState(!coursesCache[cacheKey]);

    useEffect(() => {
        if (!departmentId) {
            setCourses([]);
            setLoading(false);
            return;
        }

        let isMounted = true;
        if (coursesCache[departmentId]) {
            setCourses(coursesCache[departmentId]);
            setLoading(false);
        }
        const fetchCourses = async () => {
            setLoading(!coursesCache[departmentId]);
            try {
                const q = query(
                    collection(db, campusPath('courses')),
                    or(
                        where('departmentId', '==', departmentId),
                        where('departmentIds', 'array-contains', departmentId)
                    )
                );
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const baseCourses = snapshot.docs.map(mapCourseDoc);
                const cs = await mergeCoursePageCounts(baseCourses, departmentId);
                coursesCache[departmentId] = cs;
                setCourses(cs);
            } catch (err) {
                console.error('Error fetching courses:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchCourses();
        return () => { isMounted = false; };
    }, [departmentId]);
    return { courses, loading };
}

export function useAllCourses() {
    const [courses, setCourses] = useState<Course[]>(allCoursesCache || []);
    const [loading, setLoading] = useState(!allCoursesCache);

    useEffect(() => {
        let isMounted = true;

        if (allCoursesCache) {
            setCourses(allCoursesCache);
            setLoading(false);
        }

        const fetchCourses = async () => {
            setLoading(!allCoursesCache);
            try {
                const snapshot = await getDocs(query(collection(db, campusPath('courses'))));
                if (!isMounted) return;
                const baseCourses = snapshot.docs.map(mapCourseDoc);
                const cs = await mergeCoursePageCounts(baseCourses);
                allCoursesCache = cs;
                setCourses(cs);
            } catch (err) {
                console.error('Error fetching all courses:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchCourses();
        return () => { isMounted = false; };
    }, []);

    return { courses, loading };
}

export function useContributors() {
    const [contributors, setContributors] = useState<Contributor[]>(contributorsCache || []);
    const [loading, setLoading] = useState(!contributorsCache);

    useEffect(() => {
        let isMounted = true;
        const fetchContributors = async () => {
            try {
                const q = query(collection(db, campusPath('contributors')), orderBy('contributionCount', 'desc'), limit(10));
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const contribs: Contributor[] = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) } as Contributor));
                contributorsCache = contribs;
                setContributors(contribs);
            } catch (err) {
                console.error('Error fetching contributors:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchContributors();
        return () => { isMounted = false; };
    }, []);

    return { contributors, loading };
}

export function useRecentPapers(departmentId: string | undefined) {
    const [papers, setPapers] = useState<Paper[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        const fetchPapers = async () => {
            setLoading(true);
            try {
                let q;
                if (departmentId) {
                    q = query(
                        collection(db, campusPath('papers')),
                        or(
                            where('departmentId', '==', departmentId),
                            where('departmentIds', 'array-contains', departmentId)
                        ),
                        orderBy('createdAt', 'desc'),
                        limit(20)
                    );
                } else {
                    q = query(collection(db, campusPath('papers')), orderBy('createdAt', 'desc'), limit(20));
                }

                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.filter(d => isPaperPublished(d.data())).map(d => mapPaperData(d.id, d.data()));
                setPapers(docs);
            } catch (err) {
                console.error('Error fetching recent papers:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchPapers();
        return () => { isMounted = false; };
    }, [departmentId]);

    return { papers, loading };
}

// Global Notifications Hook
export function useNotifications(userId: string | undefined) {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [reading, setReading] = useState(false);

    // Need user profile to filter by department
    const { profile } = useUserProfile(userId);

    useEffect(() => {
        if (!userId) {
            setLoading(false);
            return;
        }

        const q = query(collection(db, campusPath('notifications')), orderBy('createdAt', 'desc'), limit(50));

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            try {
                const notifs = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    // Map message to body if body is missing (legacy)
                    body: doc.data().body || doc.data().message || ''
                } as Notification));

                // Fetch per-user receipts for read and deleted state.
                const receipts: Record<string, boolean> = {};
                const deletedReceipts: Record<string, boolean> = {};
                try {
                    const userReadRef = collection(db, personalPath(userId, 'read_notifications'));
                    const readSnap = await getDocs(userReadRef);
                    readSnap.docs.forEach(d => {
                        receipts[d.id] = true;
                    });
                } catch (e) {
                    console.warn('Could not load notification read receipts:', e);
                }

                try {
                    const userDeletedRef = collection(db, personalPath(userId, 'deleted_notifications'));
                    const deletedSnap = await getDocs(userDeletedRef);
                    deletedSnap.docs.forEach(d => {
                        deletedReceipts[d.id] = true;
                    });
                } catch (e) {
                    console.warn('Could not load notification delete receipts:', e);
                }

                // FILTERING LOGIC
                const filtered = notifs.filter(n => {
                    if (deletedReceipts[n.id]) return false;
                    if (n.id === 'notif1' && n.title?.toLowerCase().includes('welcome to paperstack')) return false;

                    // 1. Global: Always show
                    if (!n.target || n.target === 'global') return true;

                    // 2. Department: Show if matches user's department
                    if (n.target === 'department') {
                        return profile?.departmentId === n.targetId;
                    }

                    if (n.target === 'user') {
                        return n.targetId === userId;
                    }

                    return false;
                });

                const welcomeNotification: Notification | null = deletedReceipts[WELCOME_NOTIFICATION_ID]
                    ? null
                    : {
                        id: WELCOME_NOTIFICATION_ID,
                        title: WELCOME_NOTIFICATION_TITLE,
                        body: WELCOME_NOTIFICATION_BODY,
                        type: 'info',
                        target: 'global',
                        createdAt: profile?.createdAt || null,
                        isRead: !!receipts[WELCOME_NOTIFICATION_ID]
                    };

                const merged = filtered.map(n => ({
                    ...n,
                    isRead: !!receipts[n.id]
                }));

                setNotifications(welcomeNotification ? [...merged, welcomeNotification] : merged);
                setLoading(false);
            } catch (e: any) {
                console.error(e);
                setLoading(false);
            }
        });

        return () => unsubscribe();
    }, [userId, reading, profile?.departmentId, profile?.createdAt]); // Re-run if profile loads/changes

    const unreadCount = notifications.filter(n => !n.isRead).length;

    return { notifications, loading, unreadCount, setReading };
}

export async function markNotificationRead(userId: string, notificationId: string) {
    if (!userId) return;
    const userReadRef = doc(db, personalPath(userId, 'read_notifications'), notificationId);
    await setDoc(userReadRef, { readAt: new Date() });
}

export async function markAllNotificationsAsRead(userId: string, notificationIds: string[]) {
    if (!userId || notificationIds.length === 0) return;
    const promises = notificationIds.map(id => {
        const userReadRef = doc(db, personalPath(userId, 'read_notifications'), id);
        return setDoc(userReadRef, { readAt: new Date() });
    });
    await Promise.all(promises);
}

export async function deleteNotificationForUser(userId: string, notificationId: string) {
    if (!userId || !notificationId) return;
    const userDeletedRef = doc(db, personalPath(userId, 'deleted_notifications'), notificationId);
    await setDoc(userDeletedRef, { deletedAt: new Date() });
}

export function useUserProfile(userId: string | undefined) {
    const getSnapshot = () => {
        const profile = readStoredUserProfile(userId);
        return { uid: userId, profile, loading: !profile && Boolean(userId) };
    };
    const [snapshot, setSnapshot] = useState(getSnapshot);
    // A component can stay mounted across authentication changes. Return the
    // current UID's cached profile (or null) synchronously, never the old UID.
    const visible = snapshot.uid === userId ? snapshot : getSnapshot();

    useEffect(() => {
        const cached = readStoredUserProfile(userId);
        setSnapshot({ uid: userId, profile: cached, loading: !cached && Boolean(userId) });
        if (!userId) return;

        let live = true;
        const userRef = doc(db, 'users', userId);
        const unsubscribe = onSnapshot(userRef, (docSnap) => {
            if (!live) return;
            if (docSnap.exists()) {
                const data = docSnap.data() as UserProfile;
                const nextProfile = { ...data, isPremium: isPremiumActive(data) };
                writeStoredUserProfile(userId, nextProfile);
                setSnapshot({ uid: userId, profile: nextProfile, loading: false });
            } else {
                writeStoredUserProfile(userId, null);
                setSnapshot({ uid: userId, profile: null, loading: false });
            }
        }, (err) => {
            if (!live) return;
            console.error('[useUserProfile] Listener error:', err);
            setSnapshot(previous => previous.uid === userId ? { ...previous, loading: false } : previous);
        });

        return () => { live = false; unsubscribe(); };
    }, [userId]);

    return { profile: visible.profile, loading: visible.loading };
}

const USER_SELF_UPDATE_KEYS = [
    'name',
    'departmentId',
    'department',
    'level',
    'programme',
    'option',
    'avatar',
    'avatarMode',
    'fcmTokens',
    'downloadsCount',
    'notificationSettings',
    'autoRenew',
    'profileIncomplete',
    'communityInviteDismissed',
    'communityInviteClicked',
    'communityInviteClickedAt',
    'communityInviteDismissedAt',
    'communityInviteSeen',
    'communityInviteSeenAt',
] as const;

function compactUserProfileUpdate(data: Record<string, any>) {
    const payload: Record<string, any> = {};
    for (const key of USER_SELF_UPDATE_KEYS) {
        if (data[key] !== undefined) payload[key] = data[key];
    }
    return payload;
}

export async function updateUserProfile(userId: string, data: any) {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    const payload = compactUserProfileUpdate(data || {});
    if (Object.keys(payload).length === 0) return;

    const snapshot = await getDoc(userRef);
    if (snapshot.exists()) {
        await updateDoc(userRef, payload);
    } else {
        await setDoc(userRef, {
            name: payload.name || 'Student',
            email: '',
            departmentId: payload.departmentId || 'General',
            department: payload.department || '',
            level: payload.level || '100L',
            programme: payload.programme || '',
            option: payload.option || '',
            role: 'student',
            isPremium: false,
            bookmarks: [],
            readNotifications: [],
            recentCourses: [],
            downloadsCount: 0,
            notificationSettings: payload.notificationSettings || {
                pushEnabled: true,
                swipeRightAction: 'markRead',
                swipeLeftAction: 'delete',
            },
            autoRenew: false,
            requiresEmailVerification: true,
            createdAt: new Date(),
            ...payload,
        });
    }
    const existing = readStoredUserProfile(userId);
    if (existing) {
        writeStoredUserProfile(userId, { ...existing, ...payload });
    }
}

export async function submitStudentFeedback({
    user,
    profile,
    departmentName,
    rating,
    message,
    contextPath
}: {
    user: any;
    profile?: UserProfile | null;
    departmentName?: string;
    rating: number;
    message?: string;
    contextPath?: string;
}) {
    if (!user?.uid) return;

    const now = new Date();
    const feedbackRef = doc(db, campusPath('student_feedback'), user.uid);

    await setDoc(feedbackRef, {
        userId: user.uid,
        userName: profile?.name || user.displayName || 'Student',
        userEmail: profile?.email || user.email || '',
        userAvatar: resolveAvatarPhoto({ avatar: profile?.avatar, photoURL: user.photoURL, avatarMode: profile?.avatarMode }) || '',
        departmentId: profile?.departmentId || '',
        departmentName: departmentName || '',
        level: profile?.level || '',
        rating,
        message: message?.trim() || '',
        contextPath: contextPath || '',
        createdAt: now,
        updatedAt: now
    }, { merge: true });
}

export function useStudentFeedbackResponses() {
    const [feedback, setFeedback] = useState<StudentFeedback[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const q = query(collection(db, campusPath('student_feedback')), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setFeedback(snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) } as StudentFeedback)));
            setLoading(false);
        }, (error) => {
            console.error('Error fetching student feedback:', error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    return { feedback, loading };
}

export function useBookmarks(userId: string | undefined) {
    const [bookmarkIds, setBookmarkIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) {
            setBookmarkIds([]);
            setLoading(false);
            return;
        }
        const q = collection(db, personalPath(userId, 'bookmarks'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setBookmarkIds(snapshot.docs.map(doc => doc.id));
            setLoading(false);
        });
        return () => unsubscribe();
    }, [userId]);

    return { bookmarkIds, loading };
}

export function useBookmarkedCourses(userId: string | undefined) {
    const cacheKey = userId || '';
    const [courses, setCourses] = useState<Course[]>(bookmarkedCoursesCache[cacheKey] || []);
    const [loading, setLoading] = useState(!bookmarkedCoursesCache[cacheKey]);

    useEffect(() => {
        if (!userId) {
            setCourses([]);
            setLoading(false);
            return;
        }

        // Listen to bookmarks subcollection
        const bookmarksRef = collection(db, personalPath(userId, 'bookmarks'));
        const unsubscribe = onSnapshot(bookmarksRef, async (snapshot) => {
            try {
                const bookmarkedIds = snapshot.docs.map(doc => doc.id);

                if (bookmarkedIds.length === 0) {
                    bookmarkedCoursesCache[userId] = [];
                    setCourses([]);
                    setLoading(false);
                    return;
                }

                // Fetch actual course data for each bookmarked ID
                const coursesData: Course[] = [];
                for (const id of bookmarkedIds) {
                    try {
                        const courseDoc = await getDocs(query(collection(db, campusPath('courses')), where('__name__', '==', id)));
                        if (!courseDoc.empty) {
                            const data = courseDoc.docs[0].data();
                            coursesData.push({
                                id: courseDoc.docs[0].id,
                                ...data
                            } as Course);
                        }
                    } catch (err) {
                        console.warn('[useBookmarkedCourses] Error fetching course:', id, err);
                    }
                }

                bookmarkedCoursesCache[userId] = coursesData;
                setCourses(coursesData);
            } catch (e) {
                console.error('[useBookmarkedCourses] Error:', e);
                setCourses([]);
            } finally {
                setLoading(false);
            }
        });

        return () => unsubscribe();
    }, [userId]);

    return { courses, loading };
}

// Legacy - keeping for backwards compatibility but not used in MVP
export function useBookmarkedPapers(userId: string | undefined) {
    const [papers, setPapers] = useState<Paper[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) {
            setPapers([]);
            setLoading(false);
            return;
        }

        const fetchBookmarks = async () => {
            try {
                const q = collection(db, personalPath(userId, 'bookmarks'));
                await getDocs(q);
                setPapers([]);
            } catch (e) {
                console.error("Error fetching bookmarked papers:", e);
                setPapers([]);
            } finally {
                setLoading(false);
            }
        };

        fetchBookmarks();
    }, [userId]);

    return { bookmarks: papers, loading };
}

export async function toggleBookmark(userId: string, courseId: string, isCurrentlyBookmarked: boolean) {
    if (!userId) return;
    const ref = doc(db, personalPath(userId, 'bookmarks'), courseId);
    if (isCurrentlyBookmarked) {
        try {
            await deleteDoc(ref);
        } catch (e) {
            // Already deleted or doesn't exist
        }
    } else {
        await setDoc(ref, { courseId, savedAt: new Date() });
    }
}

export async function recordRecentCourse(userId: string, courseOrId: Course | string, paperMeta?: Partial<Paper>) {
    if (!userId || !courseOrId) return;

    let courseData: Partial<Course>;
    let targetCourseId: string;

    if (typeof courseOrId === 'string') {
        targetCourseId = courseOrId;
        try {
            const courseDoc = await getDoc(doc(db, campusPath('courses'), targetCourseId));
            if (courseDoc.exists()) {
                courseData = { id: courseDoc.id, ...(courseDoc.data() as any) };
            } else {
                courseData = {
                    id: targetCourseId,
                    code: paperMeta?.code || '',
                    title: paperMeta?.title || '',
                    level: (paperMeta as any)?.level || '',
                    semester: paperMeta?.semester || 'First',
                    departmentId: paperMeta?.departmentId || '',
                    departmentIds: paperMeta?.departmentIds || [],
                };
            }
        } catch {
            courseData = {
                id: targetCourseId,
                code: paperMeta?.code || '',
                title: paperMeta?.title || '',
                departmentId: paperMeta?.departmentId || '',
            };
        }
    } else {
        targetCourseId = courseOrId.id;
        courseData = courseOrId;
    }

    if (!targetCourseId) return;

    const ref = doc(db, personalPath(userId, 'recent_courses'), targetCourseId);
    await setDoc(ref, {
        courseId: targetCourseId,
        code: courseData.code || paperMeta?.code || '',
        title: courseData.title || paperMeta?.title || '',
        level: courseData.level || (paperMeta as any)?.level || '',
        semester: courseData.semester || paperMeta?.semester || '',
        lecturer: courseData.lecturer || '',
        papers: courseData.papers || paperMeta?.pageCount || 1,
        driveFolderUrl: courseData.driveFolderUrl || '',
        departmentId: courseData.departmentId || courseData.departmentIds?.[0] || paperMeta?.departmentId || '',
        departmentIds: courseData.departmentIds?.length ? courseData.departmentIds : (courseData.departmentId ? [courseData.departmentId] : (paperMeta?.departmentIds || [])),
        viewedAt: new Date()
    }, { merge: true });
}

export async function recordPaperDownload(userId: string, paper: Paper) {
    if (!userId || !paper.id) return;
    const ref = doc(db, personalPath(userId, 'downloaded_papers'), paper.id);
    const academicYear = getPaperAcademicYear(paper);
    await setDoc(ref, {
        paperId: paper.id,
        title: paper.title,
        code: paper.code,
        year: paper.year,
        academicYear: paper.academicYear || academicYear.label,
        academicYearKey: paper.academicYearKey || academicYear.key,
        semester: paper.semester,
        type: paper.type,
        pdfUrl: paper.pdfUrl || null,
        richTextContent: paper.richTextContent || null,
        thumbnailUrl: paper.thumbnailUrl || null,
        pageCount: paper.pageCount || null,
        courseId: paper.courseId || null,
        departmentId: paper.departmentId || paper.departmentIds?.[0] || null,
        departmentIds: paper.departmentIds || [],
        downloadedAt: new Date()
    });
}

export async function removePaperDownload(userId: string, paperId: string) {
    if (!userId || !paperId) return;
    await deleteDoc(doc(db, personalPath(userId, 'downloaded_papers'), paperId));
    if (downloadedPapersCache[userId]) {
        downloadedPapersCache[userId] = downloadedPapersCache[userId].filter(paper => paper.id !== paperId);
    }
}

export function useDownloadedPapers(userId: string | undefined) {
    const cacheKey = userId || '';
    const [papers, setPapers] = useState<Paper[]>(downloadedPapersCache[cacheKey] || []);
    const [loading, setLoading] = useState(!downloadedPapersCache[cacheKey]);

    // Step 1: Immediately load from IndexedDB (the true offline source of truth)
    useEffect(() => {
        let cancelled = false;
        import('@/lib/indexedDB').then(({ getAllOfflinePapers }) => {
            getAllOfflinePapers().then(offlinePapers => {
                if (cancelled) return;
                if (offlinePapers.length > 0 && papers.length === 0) {
                    const localPapers: Paper[] = offlinePapers.map(op => ({
                        id: op.paperId,
                        title: op.title || 'Downloaded Paper',
                        code: '',
                        ...getPaperAcademicFields({}),
                        type: op.type === 'pdf' ? 'pdf' : 'native',
                    } as Paper));
                    setPapers(localPapers);
                    setLoading(false);
                }
            }).catch(() => {});
        });
        return () => { cancelled = true; };
    }, [userId]);

    // Step 2: Listen to Firestore for full metadata (when online, this overrides the IndexedDB list)
    useEffect(() => {
        if (!userId) {
            setPapers([]);
            setLoading(false);
            return;
        }

        const q = query(
            collection(db, personalPath(userId, 'downloaded_papers')),
            orderBy('downloadedAt', 'desc')
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetched = snapshot.docs.map(docSnap => mapPaperData(docSnap.id, docSnap.data()));
            downloadedPapersCache[userId] = fetched;
            setPapers(fetched);
            setLoading(false);
        }, (err) => {
            console.error('[useDownloadedPapers] Firestore error (likely offline):', err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [userId]);

    return { papers, loading };
}

export function useRecentCourses(userId: string | undefined) {
    const cacheKey = userId || '';
    const [courses, setCourses] = useState<Course[]>(recentCoursesCache[cacheKey] || []);
    const [loading, setLoading] = useState(!recentCoursesCache[cacheKey]);

    useEffect(() => {
        if (!userId) {
            setCourses([]);
            setLoading(false);
            return;
        }

        // Listen to recent_courses subcollection with real-time updates
        const q = query(
            collection(db, personalPath(userId, 'recent_courses')),
            orderBy('viewedAt', 'desc'),
            limit(10)
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const recentRows = snapshot.docs.map(docSnap => ({ id: docSnap.id, data: docSnap.data() }));
            const courseIds = recentRows.map(row => row.id);
            const liveCourses: Record<string, any> = {};
            const livePageCounts: Record<string, number> = {};

            for (let i = 0; i < courseIds.length; i += 30) {
                const batch = courseIds.slice(i, i + 30);
                try {
                    const coursesSnap = await getDocs(query(collection(db, campusPath('courses')), where(documentId(), 'in', batch)));
                    coursesSnap.docs.forEach(courseDoc => {
                        liveCourses[courseDoc.id] = courseDoc.data();
                    });
                } catch (err) {
                    console.warn('[useRecentCourses] Error refreshing course batch:', err);
                }

                try {
                    const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', 'in', batch)));
                    papersSnap.docs.forEach(paperDoc => {
                        const data = paperDoc.data() as any;
                        const pageCount = Number(data.pageCount || 0);
                        if (data.courseId && pageCount > 0 && isPaperPublished(data)) {
                            livePageCounts[data.courseId] = Math.max(livePageCounts[data.courseId] || 0, pageCount);
                        }
                    });
                } catch (err) {
                    console.warn('[useRecentCourses] Error refreshing page counts:', err);
                }
            }

            const fetched = recentRows.map(row => {
                const data = { ...row.data, ...(liveCourses[row.id] || {}) };
                const departmentIds = normalizeDepartmentIds(data);
                return {
                    id: row.id,
                    code: data.code || '',
                    title: data.title || '',
                    departmentId: data.departmentId || departmentIds[0] || '',
                    departmentIds,
                    level: data.level || '',
                    semester: data.semester,
                    lecturer: data.lecturer,
                    papers: livePageCounts[row.id] ?? data.papers ?? 0,
                    driveFolderUrl: data.driveFolderUrl
                } as Course;
            });
            recentCoursesCache[userId] = fetched;
            setCourses(fetched);
            setLoading(false);
        }, (err) => {
            console.error('[useRecentCourses] Error:', err);
            setCourses([]);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [userId]);

    return { courses, loading };
}

export function useCourse(courseIdOrCode: string | undefined) {
    const [course, setCourse] = useState<Course | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!courseIdOrCode) {
            setCourse(null);
            setLoading(false);
            return;
        }

        let isMounted = true;
        const fetchCourse = async () => {
            setLoading(true);
            try {
                // 1. Try fetching by document ID
                const docRef = doc(db, campusPath('courses'), courseIdOrCode);
                const snapshot = await getDoc(docRef);
                if (snapshot.exists()) {
                    if (isMounted) setCourse(mapCourseDoc(snapshot));
                    return;
                }

                // 2. Fallback: try fetching by course code
                const q = query(
                    collection(db, campusPath('courses')),
                    where('code', '==', courseIdOrCode.toUpperCase()),
                    limit(1)
                );
                const codeSnap = await getDocs(q);
                if (!codeSnap.empty) {
                    if (isMounted) setCourse(mapCourseDoc(codeSnap.docs[0]));
                    return;
                }

                if (isMounted) setCourse(null);
            } catch (err) {
                console.error('[useCourse] Error fetching course:', err);
                if (isMounted) setCourse(null);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchCourse();
        return () => { isMounted = false; };
    }, [courseIdOrCode]);

    return { course, loading };
}

export function usePapers(_courseId: string | undefined, departmentId: string | undefined) {
    const [papers, setPapers] = useState<Paper[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!departmentId) {
            setPapers([]);
            setLoading(false);
            return;
        }

        let isMounted = true;
        const fetchDepartmentPapers = async () => {
            setLoading(true);
            try {
                const q = query(
                    collection(db, campusPath('papers')),
                    or(
                        where('departmentId', '==', departmentId),
                        where('departmentIds', 'array-contains', departmentId)
                    )
                );
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.filter(d => isPaperPublished(d.data())).map(d => mapPaperData(d.id, d.data()));
                setPapers(docs);
            } catch (err) {
                console.error('Error fetching papers:', err);
                if (isMounted) setPapers([]);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchDepartmentPapers();
        return () => { isMounted = false; };
    }, [departmentId]);

    return { papers, loading };
}

export function usePaper(paperId: string | undefined) {
    const [paper, setPaper] = useState<Paper | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!paperId) {
            setPaper(null);
            setLoading(false);
            return;
        }

        let isMounted = true;
        const fetchPaper = async () => {
            setLoading(true);
            try {
                const docRef = doc(db, campusPath('papers'), paperId);
                const docSnap = await getDoc(docRef);
                if (!isMounted) return;
                if (docSnap.exists() && isPaperPublished(docSnap.data())) {
                    const data = docSnap.data() as any;
                    setPaper(mapPaperData(docSnap.id, data));
                } else {
                    setPaper(null);
                }
            } catch (e) {
                console.error("Error fetching paper:", e);
                if (isMounted) setPaper(null);
            } finally {
                if (isMounted) setLoading(false);
            }
        };
        fetchPaper();
        return () => { isMounted = false; };
    }, [paperId]);

    return { paper, loading };
}

// Fetch all papers for a specific course
export function useCoursePapers(courseId: string | undefined) {
    const [papers, setPapers] = useState<Paper[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!courseId) {
            setPapers([]);
            setLoading(false);
            return;
        }

        let isMounted = true;
        const fetchPapers = async () => {
            setLoading(true);
            try {
                const q = query(
                    collection(db, campusPath('papers')),
                    or(
                        where('courseId', '==', courseId),
                        where('courseIds', 'array-contains', courseId)
                    )
                );
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.filter(d => isPaperPublished(d.data())).map(d => mapPaperData(d.id, d.data()));
                setPapers(docs);
            } catch (err) {
                console.error('Error fetching course papers:', err);
                if (isMounted) setPapers([]);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchPapers();
        return () => { isMounted = false; };
    }, [courseId]);

    return { papers, loading };
}

export function useUserCount() {
    const [count, setCount] = useState<number>(0);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        const fetchUserCount = async () => {
            try {
                const q = query(collection(db, 'users'));
                const snapshot = await getDocs(q);
                if (isMounted) setCount(snapshot.docs.filter(d=>schoolOfProfile(d.data())===currentSchool()).length);
            } catch (err) {
                console.error('Error fetching user count:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchUserCount();
        return () => { isMounted = false; };
    }, []);

    return { count, loading };
}

export async function createGlobalNotification(title: string, message: string, type: 'info' | 'alert' | 'success') {
    try {
        await addDoc(collection(db, campusPath('notifications')), {
            title,
            message,
            type,
            createdAt: new Date(),
            targets: ['all'] // Broadcast to all users
        });
    } catch (e) {
        console.error('Error creating notification:', e);
        throw e;
    }
}

export interface GlobalConfig {
    repeated?:boolean; contributions?:boolean;
    maintenanceMode: boolean;
    currentSemester: string;
    currentSession: string;
    platformName: string;
}

export type { PlanId, ProPlan, ResolvedPricing as PricingConfig, StackyLimits } from '@/lib/pricingPlans';
export {
    DEFAULT_PRICING_CONFIG,
    planById,
    planFallbackNote,
    planPeriodLabel,
    pricingDocumentFromConfig,
    resolvePricingConfig,
    stackyDailyLimit,
    validatePricingDraft,
} from '@/lib/pricingPlans';

export function useGlobalConfig() {
    const policy=currentPolicy();
    const [config, setConfig] = useState<GlobalConfig>(
        globalConfigCache || {
            maintenanceMode: false,
            currentSemester: 'First',
            currentSession: '2023/2024',
            platformName: 'PaperStack'
        }
    );
    const [loading, setLoading] = useState(!globalConfigCache);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'config', 'global'), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as GlobalConfig;
                const normalized = data.currentSemester === '1st' ? 'First' :
                    data.currentSemester === '2nd' ? 'Second' :
                        data.currentSemester || 'First';

                setConfig(current => {
                    const next = {
                        ...current,
                        ...data,
                        currentSemester: normalized,
                        currentSession: data.currentSession || current.currentSession,
                    };
                    globalConfigCache = next;
                    return next;
                });
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching global config:', err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const effectiveConfig=useMemo(()=>policy?{...config,...policy,currentSemester:policy.currentSemester==='1st'?'First':policy.currentSemester==='2nd'?'Second':config.currentSemester}:config,[config,policy]);
    return {config:effectiveConfig, loading };
}

export function usePricingConfig() {
    const [pricingConfig, setPricingConfig] = useState<ResolvedPricing | null>(pricingConfigCache ?? null);
    const [loading, setLoading] = useState(pricingConfigCache === undefined);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'config', 'pricing'), (docSnap) => {
            const resolved = resolvePricingConfig(docSnap.exists() ? docSnap.data() : null);
            pricingConfigCache = resolved;
            setPricingConfig(resolved);
            setError(null);
            setLoading(false);
        }, (err) => {
            console.error('Error fetching pricing config:', err);
            setPricingConfig(null);
            setError('Pro pricing is unavailable right now.');
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const policy=currentPolicy();
    const effective=useMemo(()=>pricingConfig&&policy?effectivePricing(pricingConfig,policy):pricingConfig,[pricingConfig,policy]);
    return { pricingConfig:effective, loading, error, plansPersisted: Boolean(pricingConfig?.plansPersisted) };
}

// PREMIUM ARCHITECTURE HOOKS & FUNCTIONS

export interface Exam {
    id?: string;
    courseId?: string;
    catalogCourseId?: string;
    courseCode: string;
    title: string;
    date: string;
    time: string;
    endTime?: string;
    sessionLabel?: string;
    timeUnspecified?: boolean;
    venue?: string;
    notes?: string;
    level?: string;
    levels?: string[];
    departmentId?: string;
    departmentIds?: string[];
    programme?: string | null;
    option?: string | null;
    options?: string[];
    semester?: string | null;
    academicSession?: string | null;
    units?: number | null;
    unitsVerified?: boolean;
    scope?: 'general' | 'option-specific' | 'unclassified';
    sourcePage?: number | null;
    sourceNotes?: string[];
    sourceFileName?: string;
    importBatchId?: string;
    unassignedDepartment?: boolean;
    studentsCount?: number | null;
    createdAt?: any;
    updatedAt?: any;
}

export interface Timetable {
    departmentId: string;
    exams: Exam[];
    draftExams?: Exam[];
    draftUpdatedAt?: any;
    publishedAt?: any;
}

export interface PersonalTimetableEvent {
    id: string;
    title: string;
    courseCode?: string;
    category: 'exam' | 'class' | 'lab' | 'study' | 'assignment' | 'personal';
    date: string; // YYYY-MM-DD
    startTime: string; // HH:mm
    endTime?: string; // HH:mm
    venue?: string;
    notes?: string;
    color?: string;
    recurringWeekly?: boolean;
    dayOfWeek?: number; // 0 (Sun) - 6 (Sat)
    createdAt?: any;
    updatedAt?: any;
}

export interface PersonalExamOverride {
    examKey: string;
    courseCode: string;
    customTitle?: string;
    customDate?: string;
    customTime?: string;
    customEndTime?: string;
    customVenue?: string;
    notes?: string;
    hidden?: boolean;
    baseOfficialDate?: string;
    baseOfficialTime?: string;
    baseOfficialEndTime?: string;
    baseOfficialVenue?: string;
    baseOfficialTitle?: string;
    updatedAt?: any;
}

export interface CatalogCourse {
    id: string;
    code: string;
    title: string;
    verifiedUnits?: number | null;
    verificationStatus?: 'verified' | 'derived' | 'review';
}

export interface CurriculumAssociationRecord {
    id: string;
    courseId: string;
    departmentName: string;
    programme?: string | null;
    level?: number | null;
    semester?: string | null;
    option?: string | null;
    units?: number | null;
    scope?: 'general' | 'option-specific';
    verificationStatus?: 'verified' | 'derived' | 'review';
}

export function useCurriculumCatalog() {
    const [courses, setCourses] = useState<CatalogCourse[]>(catalogCoursesCache || []);
    const [associations, setAssociations] = useState<CurriculumAssociationRecord[]>(curriculumAssociationsCache || []);
    const [loading, setLoading] = useState(!catalogCoursesCache || !curriculumAssociationsCache);

    useEffect(() => {
        const unsubscribeCourses = onSnapshot(collection(db, campusPath('course_catalog')), (snapshot) => {
            const next = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CatalogCourse));
            catalogCoursesCache = next;
            setCourses(next);
        }, error => console.error('Could not load the curriculum catalogue:', error));
        const unsubscribeAssociations = onSnapshot(collection(db, campusPath('curriculum_associations')), (snapshot) => {
            const next = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CurriculumAssociationRecord));
            curriculumAssociationsCache = next;
            setAssociations(next);
            setLoading(false);
        }, error => {
            console.error('Could not load curriculum associations:', error);
            setLoading(false);
        });
        return () => {
            unsubscribeCourses();
            unsubscribeAssociations();
        };
    }, []);

    return { courses, associations, loading };
}

export function useTimetable(departmentId: string | undefined, enabled = true) {
    const cacheKey = departmentId || '';
    const hasCached = Boolean(departmentId && cacheKey in timetableCache);
    const [timetable, setTimetable] = useState<Timetable | null>(hasCached ? timetableCache[cacheKey] : null);
    const [loading, setLoading] = useState(Boolean(departmentId && enabled && !hasCached));

    useEffect(() => {
        if (!departmentId || !enabled) {
            if (!departmentId) {
                setTimetable(null);
            }
            setLoading(false);
            return;
        }

        if (departmentId in timetableCache) {
            setTimetable(timetableCache[departmentId]);
            setLoading(false);
        } else {
            setLoading(true);
        }

        const unsub = onSnapshot(doc(db, campusPath('timetables'), departmentId), (snap) => {
            if (snap.exists()) {
                const data = snap.data() as Timetable;
                timetableCache[departmentId] = data;
                setTimetable(data);
            } else {
                timetableCache[departmentId] = null;
                setTimetable(null);
            }
            setLoading(false);
        }, (err) => {
            // Avoid noisy console errors if a user loses Pro status mid-session
            if (err?.code !== 'permission-denied') {
                console.error('Error fetching timetable:', err);
            }
            setLoading(false);
        });

        return () => unsub();
    }, [departmentId, enabled]);

    return { timetable, loading };
}

export function usePersonalTimetable(userId: string | undefined, enabled = true) {
    const cacheKey = userId || '';
    const [personalEvents, setPersonalEvents] = useState<PersonalTimetableEvent[]>(
        personalEventsCache[cacheKey] || []
    );
    const [examOverrides, setExamOverrides] = useState<Record<string, PersonalExamOverride>>(
        personalOverridesCache[cacheKey] || {}
    );
    const [loading, setLoading] = useState(
        Boolean(userId && enabled && !(cacheKey in personalEventsCache))
    );

    useEffect(() => {
        if (!userId || !enabled) {
            setPersonalEvents([]);
            setExamOverrides({});
            setLoading(false);
            return;
        }

        if (userId in personalEventsCache) {
            setPersonalEvents(personalEventsCache[userId]);
        }
        if (userId in personalOverridesCache) {
            setExamOverrides(personalOverridesCache[userId]);
        }

        const eventsRef = collection(db, personalPath(userId, 'personal_timetable_events'));
        const overridesRef = collection(db, personalPath(userId, 'timetable_overrides'));

        const unsubEvents = onSnapshot(eventsRef, (snap) => {
            const list = snap.docs.map(d => ({
                id: d.id,
                ...(d.data() as Omit<PersonalTimetableEvent, 'id'>),
            }));
            personalEventsCache[userId] = list;
            setPersonalEvents(list);
            setLoading(false);
        }, (err) => {
            console.warn('[usePersonalTimetable] personal_timetable_events listener warning:', err);
            setLoading(false);
        });

        const unsubOverrides = onSnapshot(overridesRef, (snap) => {
            const map: Record<string, PersonalExamOverride> = {};
            snap.docs.forEach(d => {
                const data = d.data() as PersonalExamOverride;
                const key = data.examKey || d.id;
                map[key] = { ...data, examKey: key };
            });
            personalOverridesCache[userId] = map;
            setExamOverrides(map);
        }, (err) => {
            console.warn('[usePersonalTimetable] timetable_overrides listener warning:', err);
        });

        return () => {
            unsubEvents();
            unsubOverrides();
        };
    }, [userId, enabled]);

    return { personalEvents, examOverrides, loading };
}

/**
 * Recursively strips keys whose value is undefined from an object or array.
 * Firestore strictly forbids `undefined` field values.
 */
export function sanitizeFirestoreData<T>(data: T): T {
    if (data === null || data === undefined) {
        return data;
    }
    if (Array.isArray(data)) {
        return data
            .filter((item) => item !== undefined)
            .map((item) => sanitizeFirestoreData(item)) as unknown as T;
    }
    if (typeof data === 'object' && !(data instanceof Date)) {
        const result: Record<string, any> = {};
        for (const [key, value] of Object.entries(data)) {
            if (value !== undefined) {
                result[key] = sanitizeFirestoreData(value);
            }
        }
        return result as T;
    }
    return data;
}

export async function savePersonalTimetableEvent(
    userId: string,
    event: Omit<PersonalTimetableEvent, 'id'> & { id?: string }
) {
    if (!userId) return null;
    const eventId = event.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const parsedDate = new Date(`${event.date}T00:00:00`);
    const dayOfWeek = Number.isNaN(parsedDate.getTime()) ? null : parsedDate.getDay();

    const payload: PersonalTimetableEvent = sanitizeFirestoreData({
        id: eventId,
        title: event.title.trim(),
        courseCode: event.courseCode?.trim().toUpperCase() || '',
        category: event.category || 'study',
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime?.trim() || '',
        venue: event.venue?.trim() || '',
        notes: event.notes?.trim() || '',
        color: event.color || '',
        recurringWeekly: Boolean(event.recurringWeekly),
        dayOfWeek: event.dayOfWeek ?? dayOfWeek ?? null,
        updatedAt: new Date().toISOString(),
        createdAt: event.createdAt || new Date().toISOString(),
    });

    await setDoc(doc(db, personalPath(userId, 'personal_timetable_events'), eventId), payload, { merge: true });
    return payload;
}

export async function deletePersonalTimetableEvent(userId: string, eventId: string) {
    if (!userId || !eventId) return;
    await deleteDoc(doc(db, personalPath(userId, 'personal_timetable_events'), eventId));
}

export async function savePersonalExamOverride(userId: string, override: PersonalExamOverride) {
    if (!userId || !override.examKey) return;
    const docId = override.examKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const payload = sanitizeFirestoreData({
        examKey: override.examKey,
        courseCode: override.courseCode || '',
        hidden: Boolean(override.hidden),
        customTitle: override.customTitle?.trim() || '',
        customDate: override.customDate || '',
        customTime: override.customTime || '',
        customEndTime: override.customEndTime?.trim() || '',
        customVenue: override.customVenue?.trim() || '',
        notes: override.notes?.trim() || '',
        baseOfficialDate: override.baseOfficialDate || '',
        baseOfficialTime: override.baseOfficialTime || '',
        baseOfficialEndTime: override.baseOfficialEndTime || '',
        baseOfficialVenue: override.baseOfficialVenue || '',
        baseOfficialTitle: override.baseOfficialTitle || '',
        updatedAt: new Date().toISOString(),
    });

    await setDoc(
        doc(db, personalPath(userId, 'timetable_overrides'), docId),
        payload,
        { merge: true }
    );
}

export async function removePersonalExamOverride(userId: string, examKey: string) {
    if (!userId || !examKey) return;
    const docId = examKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    await deleteDoc(doc(db, personalPath(userId, 'timetable_overrides'), docId));
}

export async function submitTimetableCorrectionReport(payload: {
    userId: string;
    userName?: string;
    userEmail?: string;
    departmentId: string;
    level?: string;
    examKey: string;
    courseCode: string;
    originalTitle?: string;
    originalDate?: string;
    originalTime?: string;
    proposedTitle?: string;
    proposedDate?: string;
    proposedTime?: string;
    proposedEndTime?: string;
    proposedVenue?: string;
    reason: string;
}) {
    if (!payload.userId) return;
    const cleanPayload = sanitizeFirestoreData({
        type: 'timetable_correction',
        status: 'pending',
        userId: payload.userId,
        userName: payload.userName || '',
        userEmail: payload.userEmail || '',
        departmentId: payload.departmentId || '',
        level: payload.level || '',
        examKey: payload.examKey || '',
        courseCode: payload.courseCode || '',
        originalTitle: payload.originalTitle || '',
        originalDate: payload.originalDate || '',
        originalTime: payload.originalTime || '',
        proposedTitle: payload.proposedTitle || '',
        proposedDate: payload.proposedDate || '',
        proposedTime: payload.proposedTime || '',
        proposedEndTime: payload.proposedEndTime || '',
        proposedVenue: payload.proposedVenue || '',
        reason: payload.reason || '',
        createdAt: new Date(),
    });
    await addDoc(collection(db, campusPath('admin_submissions')), cleanPayload);
}

export interface RepeatedQuestion {
    courseId?: string;
    courseCode: string;
    questions: string;
    updatedAt: any;
}

export interface RepeatedQuestionsData {
    departmentId: string;
    items: RepeatedQuestion[];
}

export function useRepeatedQuestions(departmentId: string | undefined, enabled = true) {
    const cacheKey = departmentId || '';
    const hasCached = Boolean(departmentId && cacheKey in repeatedQuestionsCache);
    const [data, setData] = useState<RepeatedQuestionsData | null>(
        hasCached ? repeatedQuestionsCache[cacheKey] : null
    );
    const [loading, setLoading] = useState(Boolean(departmentId && enabled && !hasCached));

    useEffect(() => {
        if (!departmentId || !enabled) {
            if (!departmentId) {
                setData(null);
            }
            setLoading(false);
            return;
        }

        if (departmentId in repeatedQuestionsCache) {
            setData(repeatedQuestionsCache[departmentId]);
            setLoading(false);
        } else {
            setLoading(true);
        }

        const unsub = onSnapshot(doc(db, campusPath('repeated_questions'), departmentId), (snap) => {
            if (snap.exists()) {
                const next = snap.data() as RepeatedQuestionsData;
                repeatedQuestionsCache[departmentId] = next;
                setData(next);
            } else {
                repeatedQuestionsCache[departmentId] = null;
                setData(null);
            }
            setLoading(false);
        }, (err) => {
            if (err?.code !== 'permission-denied') {
                console.error('Error fetching repeated questions:', err);
            }
            setLoading(false);
        });

        return () => unsub();
    }, [departmentId, enabled]);

    return { data, loading };
}

export async function submitPricingFeedback(user: any, suggestedPrice: number) {
    if (!user?.uid) return;
    await setDoc(doc(db, 'pricingFeedback', user.uid), {
        userId: user.uid,
        userName: user.displayName || user.name || 'Anonymous',
        userEmail: user.email || '',
        userAvatar: resolveAvatarPhoto({ avatar: user.avatar, photoURL: user.photoURL, avatarMode: user.avatarMode }) || '',
        suggestedPrice,
        createdAt: new Date()
    });
}

/**
 * Fetches the first available thumbnail URL for a list of courses.
 * Returns a map of courseId -> thumbnailUrl for use in course card previews.
 */
const courseThumbnailCache = createSessionDisplayCache<User, string | null>(5 * 60_000, 1000);

export function useCourseThumbnails(courseIds: string[], user: User | null) {
    const campus = currentSchool();
    const path = campusPath('papers');
    const key = JSON.stringify([...new Set(courseIds)].sort());
    const ids = useMemo(() => JSON.parse(key) as string[], [key]);
    const [, redraw] = useState(0);
    const [settled, setSettled] = useState<{ user: User; campus: string; key: string } | null>(null);
    const thumbnails: Record<string, string> = {};
    if (user) {
        for (const id of ids) {
            const url = courseThumbnailCache.read(user, campus, id)?.value;
            if (url) thumbnails[id] = url;
        }
    }
    const loading = Boolean(user && ids.some(id => !courseThumbnailCache.read(user, campus, id)) &&
        !(settled?.user === user && settled.campus === campus && settled.key === key));

    useEffect(() => {
        if (!user || !ids.length) return;
        let active = true;
        const isCurrent = () => auth.currentUser === user && currentSchool() === campus;
        const refresh = async () => {
            if (!isCurrent()) return;
            const stale = ids.filter(id => !courseThumbnailCache.fresh(user, campus, id));
            // Firestore 'in' and 'array-contains-any' both accept up to 30.
            for (let i = 0; i < stale.length; i += 30) {
                if (!isCurrent()) return;
                const batch = stale.slice(i, i + 30);
                await courseThumbnailCache.request(user, campus, batch, async (missing) => {
                    const thumbMap: Record<string, string> = {};
                    let confirmed = true;
                    try {
                        for (const shared of [false, true]) {
                            if (!isCurrent()) return;
                            const remaining = missing.filter(id => !thumbMap[id]);
                            if (!remaining.length) break;
                            const snapshot = await getDocs(query(
                                collection(db, path),
                                shared ? where('courseIds', 'array-contains-any', remaining) : where('courseId', 'in', remaining)
                            ));
                            // Firestore can return cached queries when offline.
                            // Missing cached documents must not erase a known image.
                            confirmed &&= !snapshot.metadata.fromCache;
                            for (const paper of snapshot.docs) {
                                const data = paper.data();
                                if (!isPaperPublished(data)) continue;
                                const url = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl.trim() : '';
                                if (!url) continue;
                                const linked = Array.isArray(data.courseIds) ? data.courseIds : [];
                                for (const id of [data.courseId, ...linked]) {
                                    if (typeof id === 'string' && remaining.includes(id) && !thumbMap[id]) thumbMap[id] = url;
                                }
                            }
                        }
                        if (!isCurrent()) return;
                        for (const id of missing) {
                            if (confirmed) courseThumbnailCache.put(user, campus, id, thumbMap[id] || null);
                            // Do not hydrate a new session from a shared Firestore disk cache.
                        }
                    } catch (err) {
                        if (isCurrent() && isAccessDenied(err))
                            for (const id of missing) courseThumbnailCache.delete(user, campus, id);
                        console.warn('[useCourseThumbnails] Error fetching batch:', err);
                    }
                });
                if (active && isCurrent()) redraw(n => n + 1);
            }
            if (active && isCurrent()) setSettled({ user, campus, key });
        };
        void refresh();
        const timer = window.setInterval(refresh, 5 * 60_000);
        window.addEventListener('online', refresh);
        return () => {
            active = false;
            window.clearInterval(timer);
            window.removeEventListener('online', refresh);
        };
    }, [user, campus, path, ids, key]);

    return { thumbnails, loading };
}
