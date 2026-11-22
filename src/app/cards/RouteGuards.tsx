import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { PaperStackLoader } from '@/app/components/PaperStackMark';

export function RequireAuth() {
    const { user, userProfile, emailVerificationPending, loading } = useAuth();

    if (loading) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-background">
                <PaperStackLoader />
            </div>
        );
    }

    if (user && !user.emailVerified && (emailVerificationPending || userProfile?.requiresEmailVerification)) {
        return <Navigate to="/signup" replace />;
    }

    return user ? <Outlet /> : <Navigate to="/welcome" replace />;
}

export function RequireAdmin() {
    const { user, isAdmin, loading } = useAuth();

    if (loading) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-background">
                <PaperStackLoader />
            </div>
        );
    }

    if (!user) return <Navigate to="/admin" replace />;
    if (!isAdmin) return <Navigate to="/403" replace />;

    return <Outlet />;
}

export function PublicOnly() {
    const { user, userProfile, emailVerificationPending, loading } = useAuth();
    const location = useLocation();

    if (loading) return null; // Or splash

    if (user && !user.emailVerified && (emailVerificationPending || userProfile?.requiresEmailVerification)) {
        return location.pathname === '/signup'
            ? <Outlet />
            : <Navigate to="/signup" replace />;
    }

    return user ? <Navigate to="/home" replace /> : <Outlet />;
}
