import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { setSignedInHint } from '@/lib/authHint';
import { clearReferralCode, referralCreateFields } from '@/lib/growth';
import { usePresence } from '@/app/hooks/usePresence';
import { touchLastActive } from '@/lib/lastActive';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAdmin: boolean;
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

    usePresence(user?.uid);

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
                    void touchLastActive(currentUser.uid, profile.lastActiveAt);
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
                console.error("[AuthContext] Error checking admin status:", error);
                setIsAdmin(false);
                localStorage.removeItem('paperstack_is_admin');
                localStorage.removeItem('paperstack_admin_mode');
            } finally {
                setLoading(false);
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
