import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { setSignedInHint } from '@/lib/authHint';
import { clearReferralCode, referralCreateFields } from '@/lib/growth';
import { usePresence } from '@/app/hooks/usePresence';
import { touchLastActive } from '@/lib/lastActive';
import { eligibilityStatus, type EligibilityStatus } from '@/lib/adultEligibility';
import { apiHeaders } from '@/lib/apiHeaders';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAdmin: boolean;
    ageStatus: EligibilityStatus | 'loading' | 'unavailable';
    refreshAgeEligibility: () => Promise<void>;
    userProfile: any | null; // Placeholder for robust type
    emailVerificationPending: boolean;
    setEmailVerificationPending: (pending: boolean) => void;
    refreshUserProfile: () => Promise<void>;
    recheckAdmin: () => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    isAdmin: false,
    userProfile: null,
    ageStatus: 'loading',
    refreshAgeEligibility: async () => {},
    emailVerificationPending: false,
    setEmailVerificationPending: () => {},
    refreshUserProfile: async () => {},
    recheckAdmin: async () => {},
    logout: async () => { },
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [userProfile, setUserProfile] = useState<any | null>(null);
    const [emailVerificationPending, setEmailVerificationPending] = useState(false);
    const activeUidRef = useRef<string | null>(null);
    const [ageRecord, setAgeRecord] = useState<{ uid: string; status: EligibilityStatus | 'loading' | 'unavailable' } | null>(null);
    const ageStatus = user && ageRecord?.uid === user.uid ? ageRecord.status : 'loading';
    const ageRequest = useRef(0);
    // This authoritative read also supports an app-first rollout, before the
    // new read-only Firestore eligibility rule has been deployed.
    const refreshAgeEligibility = useCallback(async () => {
        const current = auth.currentUser;
        if (!current) return;
        const uid = current.uid;
        const requestId = ++ageRequest.current;
        const abort = new AbortController();
        const timeout = window.setTimeout(() => abort.abort(), 12000);
        try {
            const response = await fetch('/api/growth', {
                method: 'POST', headers: await apiHeaders(await current.getIdToken(true), true),
                body: JSON.stringify({ action: 'age-status' }), signal: abort.signal,
            });
            if (!response.ok) throw Error('Age status unavailable');
            const result = await response.json();
            const status = result.status;
            if (!['adult', 'not-eligible', 'unconfirmed'].includes(status)) throw Error('Invalid age status');
            if (auth.currentUser?.uid === uid && requestId === ageRequest.current)
                setAgeRecord({ uid, status });
        } catch {
            if (auth.currentUser?.uid === uid && requestId === ageRequest.current)
                setAgeRecord(record => record?.uid === uid && record.status === 'adult' ? record : { uid, status: 'unavailable' });
        } finally { window.clearTimeout(timeout); }
    }, []);
    useEffect(() => {
        if (!user) return;
        const uid = user.uid;
        const timeout = window.setTimeout(() => {
            if (auth.currentUser?.uid === uid) void refreshAgeEligibility();
        }, 15000);
        const unsubscribe = onSnapshot(doc(db, 'adult_eligibility', uid), { includeMetadataChanges: true }, snapshot => {
            if (auth.currentUser?.uid !== uid) return;
            // Cached previously accepted records support offline study. A missing
            // cache is not evidence of denial or consent; wait for the server.
            if (snapshot.metadata.fromCache && !snapshot.exists()) return;
            window.clearTimeout(timeout);
            ageRequest.current++;
            setAgeRecord({ uid, status: eligibilityStatus(snapshot.data()) });
        }, () => {
            window.clearTimeout(timeout);
            if (auth.currentUser?.uid === uid) void refreshAgeEligibility();
        });
        return () => { window.clearTimeout(timeout); unsubscribe(); };
    }, [user?.uid, user?.emailVerified, refreshAgeEligibility]);

    usePresence(ageStatus === 'adult' || isAdmin ? user?.uid : undefined);
    useEffect(() => {
        if ((ageStatus === 'adult' || isAdmin) && user && userProfile) void touchLastActive(user.uid, userProfile.lastActiveAt);
    }, [ageStatus, isAdmin, user?.uid, userProfile?.lastActiveAt]);

    useEffect(() => {
        if (import.meta.env.DEV) console.log('[AuthContext] Setting up auth listener');
        let unsubscribeProfile: (() => void) | null = null;

        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            if (import.meta.env.DEV) console.log('[AuthContext] Auth state changed - user:', currentUser?.uid);
            // Persist before any await so the next cold load can skip the landing page at first paint.
            setSignedInHint(Boolean(currentUser));

            const isSameUser = Boolean(currentUser && activeUidRef.current === currentUser.uid);
            activeUidRef.current = currentUser ? currentUser.uid : null;

            setUser(currentUser);

            if (!currentUser) {
                if (unsubscribeProfile) {
                    unsubscribeProfile();
                    unsubscribeProfile = null;
                }
                setUserProfile(null);
                setAgeRecord(null);
                setIsAdmin(false);
                setEmailVerificationPending(false);
                localStorage.removeItem('paperstack_is_admin');
                localStorage.removeItem('paperstack_admin_mode');
                setLoading(false);
                return;
            }

            // If it's the exact same authenticated user (e.g. token refresh, displayName update),
            // do NOT set loading to true and do NOT tear down/re-attach the profile listener.
            if (isSameUser) {
                return;
            }

            setUserProfile(null);
            setIsAdmin(false);
            setAgeRecord(null);
            // Clean up previous profile listener if any
            if (unsubscribeProfile) {
                unsubscribeProfile();
                unsubscribeProfile = null;
            }

            // Real-time listener for user profile so changes are instantly reflected everywhere
            unsubscribeProfile = onSnapshot(doc(db, 'users', currentUser.uid), (userDoc) => {
                if (activeUidRef.current !== currentUser.uid) return;
                if (userDoc.exists()) {
                    const profile = userDoc.data();
                    setUserProfile(profile);

                    if (profile.requiresEmailVerification === true && !currentUser.emailVerified) {
                        setEmailVerificationPending(true);
                    } else {
                        setEmailVerificationPending(false);
                    }
                } else {
                    setUserProfile(null);
                }
            }, (error) => {
                console.error("[AuthContext] Error in profile onSnapshot:", error);
            });

            // Verify admin status against authoritative Firestore collection
            try {
                const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
                if (activeUidRef.current !== currentUser.uid) return;
                const isAdminUser = adminDoc.exists();
                if (import.meta.env.DEV) console.log('[AuthContext] Admin status verified:', isAdminUser);
                setIsAdmin(isAdminUser);
                // Purge any legacy client-side role markers; roles are never trusted from client storage
                localStorage.removeItem('paperstack_is_admin');
                if (!isAdminUser) {
                    localStorage.removeItem('paperstack_admin_mode');
                }

                // A successful Auth account must have a matching profile. This is
                // deliberately idempotent and never overwrites an existing profile.
                if (!isAdminUser && !(window as any).__paperstack_signup_in_progress) {
                    const profileRef = doc(db, 'users', currentUser.uid);
                    const profileSnapshot = await getDoc(profileRef);
                    if (activeUidRef.current !== currentUser.uid) return;
                    if (!profileSnapshot.exists()) {
                        await setDoc(profileRef, {
                            name: currentUser.displayName || 'Student',
                            email: currentUser.email || '',
                            departmentId: 'General',
                            level: '100L',
                            role: 'student',
                            isPremium: false,
                            bookmarks: [],
                            readNotifications: [],
                            recentCourses: [],
                            downloadsCount: 0,
                            notificationSettings: {
                                pushEnabled: true,
                                swipeRightAction: 'markRead',
                                swipeLeftAction: 'delete',
                            },
                            requiresEmailVerification: !currentUser.emailVerified,
                            createdAt: serverTimestamp(),
                            ...referralCreateFields(),
                        });
                    }
                    clearReferralCode();
                }
            } catch (error: any) {
                if (activeUidRef.current !== currentUser.uid) return;
                console.error("[AuthContext] Error checking admin status:", error);
                setIsAdmin(false);
                localStorage.removeItem('paperstack_is_admin');
                localStorage.removeItem('paperstack_admin_mode');
            } finally {
                if (activeUidRef.current === currentUser.uid) setLoading(false);
            }
        });

        return () => {
            unsubscribe();
            if (unsubscribeProfile) unsubscribeProfile();
        };
    }, []);

    const logout = async () => {
        setSignedInHint(false);
        try {
            await signOut(auth);
        } catch (error) {
            if (auth.currentUser) setSignedInHint(true);
            throw error;
        }
    };

    const recheckAdmin = async () => {
        const currentUser = auth.currentUser;
        if (!currentUser) {
            setIsAdmin(false);
            return;
        }
        try {
            const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
            const allowed = adminDoc.exists();
            setIsAdmin(allowed);
            if (!allowed) localStorage.removeItem('paperstack_admin_mode');
        } catch (error) {
            console.error('[AuthContext] Error checking admin status:', error);
            setIsAdmin(false);
            localStorage.removeItem('paperstack_admin_mode');
        }
    };

    const refreshUserProfile = async () => {
        const currentUser = auth.currentUser;
        if (!currentUser) return;
        try {
            const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
            if (activeUidRef.current === currentUser.uid && userDoc.exists()) {
                setUserProfile(userDoc.data());
            }
        } catch (error) {
            console.error('[AuthContext] Error refreshing user profile:', error);
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            isAdmin,
            userProfile,
            ageStatus,
            refreshAgeEligibility,
            emailVerificationPending,
            setEmailVerificationPending,
            refreshUserProfile,
            recheckAdmin,
            logout,
        }}>
            {children}
        </AuthContext.Provider>
    );
}
