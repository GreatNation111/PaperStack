import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { signInWithGoogle } from '@/native/auth';
import { useAuth } from '@/app/context/AuthContext';
import { fetchAdminSession } from '@/lib/adminApi';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { Pressable } from '@/app/components/ui/pressable';

interface AdminLoginProps {
  onComplete: () => void;
}

export function AdminLogin({ onComplete }: AdminLoginProps) {
  const { user, loading: authLoading, recheckAdmin } = useAuth();
  const previewDenied = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'denied';
  const [phase, setPhase] = useState<'form' | 'checking' | 'denied'>(previewDenied ? 'denied' : 'form');
  const [error, setError] = useState('');

  useEffect(() => {
    if (previewDenied || authLoading || !user) return;
    let cancelled = false;
    setPhase('checking');
    void (async () => {
      try {
        await fetchAdminSession();
        await recheckAdmin();
        if (cancelled) return;
        localStorage.setItem('paperstack_admin_mode', 'true');
        onComplete();
      } catch {
        if (cancelled) return;
        localStorage.removeItem('paperstack_admin_mode');
        setPhase('denied');
      }
    })();
    return () => {
      cancelled = true;
    };
    // Recheck only when the signed-in account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, authLoading, previewDenied]);

  const signIn = async () => {
    setError('');
    setPhase('checking');
    try {
      const signedIn = await signInWithGoogle();
      if (!signedIn) setPhase('form');
    } catch {
      setPhase('form');
      setError('Could not sign in. Try again.');
    }
  };

  const leave = async () => {
    localStorage.removeItem('paperstack_admin_mode');
    await signOut(auth).catch(() => undefined);
    setPhase('form');
  };

  return (
    <div className="min-h-screen bg-[#0F1115] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <PaperStackLogo className="w-8 h-8 shrink-0" />
            <h1 className="text-2xl font-semibold text-[#E5E5E5]">PaperStack</h1>
          </div>
        </div>

        <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl p-8 shadow-2xl">
          {phase === 'denied' ? (
            <div className="text-center">
              <p className="text-lg font-semibold text-[#E5E5E5]">You're not authorized</p>
              <p className="mt-2 text-sm text-[#888]">Sign out, then try a different Google account.</p>
              <Pressable
                onClick={() => void leave()}
                className="mt-8 h-12 w-full rounded-xl bg-[#333] text-sm font-semibold text-white"
              >
                Sign out
              </Pressable>
            </div>
          ) : (
            <div className="space-y-5">
              {error && <p className="text-sm text-[#EF4444] text-center">{error}</p>}
              <Pressable
                onClick={() => void signIn()}
                disabled={phase === 'checking' || authLoading}
                className="h-12 w-full rounded-xl bg-white text-sm font-semibold text-[#111] disabled:opacity-50"
              >
                {phase === 'checking' || authLoading ? 'Checking…' : 'Continue with Google'}
              </Pressable>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
