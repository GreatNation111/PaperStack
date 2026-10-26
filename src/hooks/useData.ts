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
    addDoc,
    deleteDoc,
    documentId,
    or
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getPaperAcademicYear, normalizePaperSemester } from '@/utils/academicYear';

export interface Department {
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
    papers?: number;
    paperCount?: number;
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
    level?: string;
    programme?: string;
    option?: string;
    avatar?: string;
    notificationSettings?: NotificationSettings;
    savedPapers?: string[]; // Array of paper IDs
    downloadsCount?: number; // Track PDF downloads
    isPremium: boolean;
    premiumExpiresAt?: any; // Firestore Timestamp
    premiumReference?: string;
    autoRenew?: boolean;
    paystackAuthReusable?: boolean;
    paystackCardLast4?: string;
    paystackCardBank?: string;
    createdAt?: any;
}

function toJsDate(value: any): Date | null {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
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

export function formatNaira(amount: number): string {
    return `\u20A6${Number(amount || 0).toLocaleString('en-NG')}`;
}

export type NotificationSwipeAction = 'markRead' | 'delete' | 'none';

export interface NotificationSettings {
    pushEnabled?: boolean;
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
            collection(db, 'papers'),
            or(
                where('departmentId', '==', departmentId),
                where('departmentIds', 'array-contains', departmentId)
            )
        )
        : query(collection(db, 'papers'));

    const papersSnapshot = await getDocs(papersQuery);
    const paperCountsByCourse: Record<string, number> = {};
    const pageCountsByCourse = papersSnapshot.docs.reduce<Record<string, number>>((counts, paperDoc) => {
        const data = paperDoc.data() as any;
        const pageCount = Number(data.pageCount || 0);
        const courseIds: string[] = Array.isArray(data.courseIds)
            ? data.courseIds.filter((id: unknown): id is string => typeof id === 'string')
            : [];
        if (typeof data.courseId === 'string') courseIds.push(data.courseId);

        for (const courseId of new Set(courseIds)) {
            if (courseId) {
                paperCountsByCourse[courseId] = (paperCountsByCourse[courseId] || 0) + 1;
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
    }));
}

export function useDepartments() {
    const [departments, setDepartments] = useState<Department[]>(departmentsCache || []);
    const [loading, setLoading] = useState(!departmentsCache);

    useEffect(() => {
        let isMounted = true;
        const fetchDepartments = async () => {
            try {
                const q = query(collection(db, 'departments'));
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const depts: Department[] = snapshot.docs.map((d: any) => {
                    const data = d.data() as any;
                    return {
                        id: d.id,
                        name: data.name || d.id,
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
                    collection(db, 'courses'),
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
                const snapshot = await getDocs(query(collection(db, 'courses')));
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
                const q = query(collection(db, 'contributors'), orderBy('contributionCount', 'desc'), limit(10));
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
                        collection(db, 'papers'),
                        or(
                            where('departmentId', '==', departmentId),
                            where('departmentIds', 'array-contains', departmentId)
                        ),
                        orderBy('createdAt', 'desc'),
                        limit(20)
                    );
                } else {
                    q = query(collection(db, 'papers'), orderBy('createdAt', 'desc'), limit(20));
                }

                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.map(d => mapPaperData(d.id, d.data()));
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

        // Only proceed if we have the profile loaded (or if we decide to show nothing until then)
        // But profile might be null if not found. 

        const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50));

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
                    const userReadRef = collection(db, 'users', userId, 'read_notifications');
                    const readSnap = await getDocs(userReadRef);
                    readSnap.docs.forEach(d => {
                        receipts[d.id] = true;
                    });
                } catch (e) {
                    console.warn('Could not load notification read receipts:', e);
                }

                try {
                    const userDeletedRef = collection(db, 'users', userId, 'deleted_notifications');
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
    const userReadRef = doc(db, 'users', userId, 'read_notifications', notificationId);
    await setDoc(userReadRef, { readAt: new Date() });
    // Trigger re-render or state update handled by snapshot listener ideally?
    // Snapshot on 'read_notifications' subcollection would be better but simple refresh by prop works.
}

export async function markAllNotificationsAsRead(userId: string, notificationIds: string[]) {
    if (!userId || notificationIds.length === 0) return;
    // Write each notification as read
    const promises = notificationIds.map(id => {
        const userReadRef = doc(db, 'users', userId, 'read_notifications', id);
        return setDoc(userReadRef, { readAt: new Date() });
    });
    await Promise.all(promises);
}

export async function deleteNotificationForUser(userId: string, notificationId: string) {
    if (!userId || !notificationId) return;
    const userDeletedRef = doc(db, 'users', userId, 'deleted_notifications', notificationId);
    await setDoc(userDeletedRef, { deletedAt: new Date() });
}

export function useUserProfile(userId: string | undefined) {
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) {
            setProfile(null);
            setLoading(false);
            return;
        }

        const userRef = doc(db, 'users', userId);
        const unsubscribe = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as UserProfile;
                setProfile({ ...data, isPremium: isPremiumActive(data) });
            } else {
                setProfile(null);
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [userId]);

    return { profile, loading };
}

export async function updateUserProfile(userId: string, data: any) {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    await setDoc(userRef, data, { merge: true });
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
    const feedbackRef = doc(db, 'student_feedback', user.uid);

    await setDoc(feedbackRef, {
        userId: user.uid,
        userName: profile?.name || user.displayName || 'Student',
        userEmail: profile?.email || user.email || '',
        userAvatar: profile?.avatar || user.photoURL || '',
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
        const q = query(collection(db, 'student_feedback'), orderBy('createdAt', 'desc'));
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

function getFeatureInterestDocId(userId: string, featureName: string) {
    const featureKey = featureName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'feature';

    return `${userId}_${featureKey}`;
}

export async function recordFeatureInterest(user: any, featureName: string) {
    if (!user?.uid) return;
    await setDoc(doc(db, 'feature_interest', getFeatureInterestDocId(user.uid, featureName)), {
        userId: user.uid,
        userName: user.displayName || user.name || 'Anonymous',
        userEmail: user.email || '',
        userAvatar: user.photoURL || user.avatar || '',
        feature: featureName,
        timestamp: new Date()
    });
}

export function useFeatureInterests(userId: string | undefined) {
    const [interests, setInterests] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) {
            setInterests([]);
            setLoading(false);
            return;
        }

        const q = query(collection(db, 'feature_interest'), where('userId', '==', userId));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const features = snapshot.docs.map(doc => doc.data().feature as string);
            // Deduplicate just in case
            setInterests([...new Set(features)]);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [userId]);

    return { interests, loading };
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
        const q = collection(db, 'users', userId, 'bookmarks');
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
        const bookmarksRef = collection(db, 'users', userId, 'bookmarks');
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
                        const courseDoc = await getDocs(query(collection(db, 'courses'), where('__name__', '==', id)));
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
                const q = collection(db, 'users', userId, 'bookmarks');
                await getDocs(q);
                // For MVP, papers aren't used - courses are primary entity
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
    const ref = doc(db, 'users', userId, 'bookmarks', courseId);
    if (isCurrentlyBookmarked) {
        // Currently bookmarked, so REMOVE it
        try {
            await deleteDoc(ref);
        } catch (e) {
            // Already deleted or doesn't exist
        }
    } else {
        // Not bookmarked, so ADD it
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
            const courseDoc = await getDoc(doc(db, 'courses', targetCourseId));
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

    const ref = doc(db, 'users', userId, 'recent_courses', targetCourseId);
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
    const ref = doc(db, 'users', userId, 'downloaded_papers', paper.id);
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
    await deleteDoc(doc(db, 'users', userId, 'downloaded_papers', paperId));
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
            collection(db, 'users', userId, 'downloaded_papers'),
            orderBy('downloadedAt', 'desc')
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetched = snapshot.docs.map(docSnap => mapPaperData(docSnap.id, docSnap.data()));
            downloadedPapersCache[userId] = fetched;
            setPapers(fetched);
            setLoading(false);
        }, (err) => {
            console.error('[useDownloadedPapers] Firestore error (likely offline):', err);
            // CRITICAL: Do NOT wipe papers to []. Keep whatever we already have.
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
            collection(db, 'users', userId, 'recent_courses'),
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
                    const coursesSnap = await getDocs(query(collection(db, 'courses'), where(documentId(), 'in', batch)));
                    coursesSnap.docs.forEach(courseDoc => {
                        liveCourses[courseDoc.id] = courseDoc.data();
                    });
                } catch (err) {
                    console.warn('[useRecentCourses] Error refreshing course batch:', err);
                }

                try {
                    const papersSnap = await getDocs(query(collection(db, 'papers'), where('courseId', 'in', batch)));
                    papersSnap.docs.forEach(paperDoc => {
                        const data = paperDoc.data() as any;
                        const pageCount = Number(data.pageCount || 0);
                        if (data.courseId && pageCount > 0) {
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
                const docRef = doc(db, 'courses', courseIdOrCode);
                const snapshot = await getDoc(docRef);
                if (snapshot.exists()) {
                    if (isMounted) setCourse(mapCourseDoc(snapshot));
                    return;
                }

                // 2. Fallback: try fetching by course code
                const q = query(
                    collection(db, 'courses'),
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
                    collection(db, 'papers'),
                    or(
                        where('departmentId', '==', departmentId),
                        where('departmentIds', 'array-contains', departmentId)
                    )
                );
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.map(d => mapPaperData(d.id, d.data()));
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
                const docRef = doc(db, 'papers', paperId);
                const docSnap = await getDoc(docRef);
                if (!isMounted) return;
                if (docSnap.exists()) {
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
                    collection(db, 'papers'),
                    or(
                        where('courseId', '==', courseId),
                        where('courseIds', 'array-contains', courseId)
                    )
                );
                const snapshot = await getDocs(q);
                if (!isMounted) return;
                const docs = snapshot.docs.map(d => mapPaperData(d.id, d.data()));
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
                if (isMounted) setCount(snapshot.size);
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
        await addDoc(collection(db, 'notifications'), {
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
    maintenanceMode: boolean;
    currentSemester: string;
    currentSession: string;
    platformName: string;
}

export interface PricingOption {
    amount: number;
    label: string;
}

export interface PricingConfig {
    amount: number;
    label: string;
    title: string;
    description: string;
    options?: PricingOption[];
}

export const DEFAULT_PRO_PRICE = 1500;

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
    amount: 0,
    label: '',
    title: 'PaperStack Pro',
    description: 'See your exam days, get a reminder on the morning of each paper, and save as many courses as you need.',
};

export function resolvePricingConfig(data?: Partial<PricingConfig> | null): PricingConfig | null {
    const amount = Number(data?.amount) || Number(data?.options?.[0]?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const rawTitle = data?.title?.trim() || '';
    const rawDescription = data?.description?.trim() || '';
    const legacyCopy = `${rawTitle} ${rawDescription}`.toLowerCase();
    const isOldVoteCopy = legacyCopy.includes('fair price') || legacyCopy.includes('vote') || legacyCopy.includes('next semester');
    return {
        amount,
        label: data?.label?.trim() || `\u20A6${amount.toLocaleString('en-NG')} for 3 months`,
        title: !rawTitle || isOldVoteCopy ? DEFAULT_PRICING_CONFIG.title : rawTitle,
        description: !rawDescription || isOldVoteCopy ? DEFAULT_PRICING_CONFIG.description : rawDescription,
    };
}

export function useGlobalConfig() {
    const [config, setConfig] = useState<GlobalConfig>({
        maintenanceMode: false,
        currentSemester: 'First',
        currentSession: '2023/2024',
        platformName: 'PaperStack'
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'config', 'global'), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data() as GlobalConfig;
                // Normalize semester for consistent filtering across components
                // "1st" -> "First", "2nd" -> "Second"
                const normalized = data.currentSemester === '1st' ? 'First' :
                    data.currentSemester === '2nd' ? 'Second' :
                        data.currentSemester || 'First';

                setConfig(current => ({
                    ...current,
                    ...data,
                    currentSemester: normalized,
                    currentSession: data.currentSession || current.currentSession,
                }));
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching global config:', err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    return { config, loading };
}

export function usePricingConfig() {
    const [pricingConfig, setPricingConfig] = useState<PricingConfig | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'config', 'pricing'), (docSnap) => {
            if (docSnap.exists()) {
                const resolved = resolvePricingConfig(docSnap.data() as Partial<PricingConfig>);
                setPricingConfig(resolved);
                setError(resolved ? null : 'Pro pricing has not been configured yet.');
            } else {
                setPricingConfig(null);
                setError('Pro pricing has not been configured yet.');
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching pricing config:', err);
            setPricingConfig(null);
            setError('Pro pricing is unavailable right now.');
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    return { pricingConfig, loading, error };
}

// PREMIUM ARCHITECTURE HOOKS & FUNCTIONS

export interface Exam {
    courseId?: string;
    catalogCourseId?: string;
    courseCode: string;
    title: string;
    date: string;
    time: string;
    endTime?: string;
    level?: string;
    departmentIds?: string[];
    programme?: string | null;
    option?: string | null;
    semester?: string | null;
    scope?: 'general' | 'option-specific';
}

export interface Timetable {
    departmentId: string;
    exams: Exam[];
    draftExams?: Exam[];
    draftUpdatedAt?: any;
    publishedAt?: any;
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
    const [courses, setCourses] = useState<CatalogCourse[]>([]);
    const [associations, setAssociations] = useState<CurriculumAssociationRecord[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsubscribeCourses = onSnapshot(collection(db, 'course_catalog'), (snapshot) => {
            setCourses(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CatalogCourse)));
        }, error => console.error('Could not load the curriculum catalogue:', error));
        const unsubscribeAssociations = onSnapshot(collection(db, 'curriculum_associations'), (snapshot) => {
            setAssociations(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as CurriculumAssociationRecord)));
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

export function useTimetable(departmentId: string | undefined) {
    const [timetable, setTimetable] = useState<Timetable | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!departmentId) {
            setTimetable(null);
            setLoading(false);
            return;
        }

        const unsub = onSnapshot(doc(db, 'timetables', departmentId), (snap) => {
            if (snap.exists()) {
                setTimetable(snap.data() as Timetable);
            } else {
                setTimetable(null);
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching timetable:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [departmentId]);

    return { timetable, loading };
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

export function useRepeatedQuestions(departmentId: string | undefined) {
    const [data, setData] = useState<RepeatedQuestionsData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!departmentId) {
            setData(null);
            setLoading(false);
            return;
        }

        const unsub = onSnapshot(doc(db, 'repeated_questions', departmentId), (snap) => {
            if (snap.exists()) {
                setData(snap.data() as RepeatedQuestionsData);
            } else {
                setData(null);
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching repeated questions:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [departmentId]);

    return { data, loading };
}

export async function submitPricingFeedback(user: any, suggestedPrice: number) {
    if (!user?.uid) return;
    await setDoc(doc(db, 'pricingFeedback', user.uid), {
        userId: user.uid,
        userName: user.displayName || user.name || 'Anonymous',
        userEmail: user.email || '',
        userAvatar: user.photoURL || user.avatar || '',
        suggestedPrice,
        createdAt: new Date()
    });
}

/**
 * Fetches the first available thumbnail URL for a list of courses.
 * Returns a map of courseId -> thumbnailUrl for use in course card previews.
 */
export function useCourseThumbnails(courseIds: string[]) {
    const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!courseIds.length) {
            setThumbnails({});
            return;
        }

        let isMounted = true;
        const fetchThumbnails = async () => {
            setLoading(true);
            const thumbMap: Record<string, string> = {};

            // Firestore 'in' queries support max 30 items per batch
            const batches: string[][] = [];
            for (let i = 0; i < courseIds.length; i += 30) {
                batches.push(courseIds.slice(i, i + 30));
            }

            for (const batch of batches) {
                try {
                    // Do not combine with inequality to avoid requiring a composite index
                    const q = query(
                        collection(db, 'papers'),
                        where('courseId', 'in', batch),
                        limit(batch.length * 4)
                    );
                    const snapshot = await getDocs(q);
                    snapshot.docs.forEach(d => {
                        const data = d.data();
                        const thumb = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl.trim() : '';
                        if (!thumb) return;

                        // Only set first thumbnail per course
                        if (data.courseId && !thumbMap[data.courseId]) {
                            thumbMap[data.courseId] = thumb;
                        }
                        if (Array.isArray(data.courseIds)) {
                            for (const cId of data.courseIds) {
                                if (typeof cId === 'string' && !thumbMap[cId]) {
                                    thumbMap[cId] = thumb;
                                }
                            }
                        }
                    });
                } catch (err) {
                    console.warn('[useCourseThumbnails] Error fetching batch:', err);
                }
            }

            if (isMounted) {
                setThumbnails(thumbMap);
                setLoading(false);
            }
        };

        fetchThumbnails();
        return () => { isMounted = false; };
    }, [courseIds.join(',')]); // Stringify array to avoid infinite re-renders

    return { thumbnails, loading };
}
