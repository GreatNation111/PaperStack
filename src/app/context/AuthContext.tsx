import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { usePresence } from '@/app/hooks/usePresence';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAdmin: boolean;
    userProfile: any | null; // Placeholder for robust type
    emailVerificationPending: boolean;
    setEmailVerificationPending: (pending: boolean) => void;
    refreshUserProfile: () => Promise<void>;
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
    logout: async () => { },
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [userProfile, setUserProfile] = useState<any | null>(null);
    const [emailVerificationPending, setEmailVerificationPending] = useState(false);

    usePresence(user?.uid);

    useEffect(() => {
        if (import.meta.env.DEV) console.log('[AuthContext] Setting up auth listener');
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            if (import.meta.env.DEV) console.log('[AuthContext] Auth state changed - user:', currentUser?.uid);

            // Set loading to true while we verify profile and admin status
            setLoading(true);
            setUser(currentUser);

            if (currentUser) {
                // Fetch User Profile
                try {
                    if (import.meta.env.DEV) console.log('[AuthContext] Fetching profile and admin status...');
                    const [userDoc, adminDoc] = await Promise.all([
                        getDoc(doc(db, 'users', currentUser.uid)),
                        getDoc(doc(db, 'admins', currentUser.uid))
                    ]);

                    if (userDoc.exists()) {
                        const profile = userDoc.data();
                        setUserProfile(profile);
                        if (profile.requiresEmailVerification === true && !currentUser.emailVerified) {
                            setEmailVerificationPending(true);
                        }
                    } else {
                        // Profile creation belongs to explicit signup. Recreating a missing
                        // profile here could revive a deleted account or mask orphaned auth data.
                        setUserProfile(null);
                    }

                    const isAdminUser = adminDoc.exists();
                    if (import.meta.env.DEV) console.log('[AuthContext] Admin status verified:', isAdminUser);
                    setIsAdmin(isAdminUser);
                    if (isAdminUser) {
                        localStorage.setItem('paperstack_is_admin', 'true');
                    } else {
                        localStorage.removeItem('paperstack_is_admin');
                    }
                } catch (error: any) {
                    console.error("[AuthContext] Error fetching extended user data:", error);
                    setUserProfile(null);
                    setIsAdmin(false);
                    localStorage.removeItem('paperstack_is_admin');
                }
            } else {
                setUserProfile(null);
                setIsAdmin(false);
                setEmailVerificationPending(false);
                localStorage.removeItem('paperstack_is_admin');
            }

            if (import.meta.env.DEV) console.log('[AuthContext] Verification complete, setting loading to false');
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const logout = async () => {
        await signOut(auth);
    };

    const refreshUserProfile = async () => {
        const currentUser = auth.currentUser;
        if (!currentUser) throw new Error('A signed-in account is required to refresh its profile.');
        const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
        setUserProfile(userDoc.exists() ? userDoc.data() : null);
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
            logout,
        }}>
            {children}
        </AuthContext.Provider>
    );
}
