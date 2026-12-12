import { useState } from 'react';
import { ArrowLeft, Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { LegalConsent } from '@/app/components/legal/LegalPage';
import { signInWithEmailAndPassword, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { authContinueUrl } from '@/lib/firebaseAuthDomain';
import { toast } from '@/lib/toast';

interface SignInProps {
  onBack: () => void;
  onSignUp: () => void;
  onComplete: (name: string) => void;
}

export function SignIn({ onBack, onSignUp, onComplete }: SignInProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const getAuthErrorMessage = (code: string) => {
    switch (code) {
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Invalid email or password. Please try again.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/user-disabled':
        return 'This account has been disabled. Contact support.';
      case 'auth/too-many-requests':
        return 'Too many failed attempts. Please try again later.';
      case 'auth/popup-blocked':
        return 'Popup blocked by browser. Please allow popups for this site.';
      case 'auth/popup-closed-by-user':
        return 'Sign-in cancelled. Please try again.';
      case 'auth/network-request-failed':
        return 'The connection was interrupted. Check your network and try again.';
      case 'auth/internal-error':
        return 'Google sign-in could not finish. Please try again or use email sign-in.';
      case 'auth/unauthorized-domain':
        return 'Google sign-in is not enabled for this site yet. Please contact support.';
      case 'auth/cancelled-popup-request':
        return 'A sign-in window is already open. Finish it or try again.';
      default:
        return 'Something went wrong. Please try again.';
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      await signInWithEmailAndPassword(auth, email, password);
      onComplete('User'); // Name will be fetched by AuthContext/Home
    } catch (err: any) {
      console.error(err);
      const message = getAuthErrorMessage(err.code);
      setError(message);
      toast.error({ title: 'Sign-in failed', description: message });
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      await sendPasswordResetEmail(auth, email.trim(), {
        url: authContinueUrl('/signin'),
        handleCodeInApp: false,
      });
    } catch (err: any) {
      const fail = (message: string) => {
        setError(message);
        toast.error({ title: 'Could not send reset link', description: message });
        setLoading(false);
      };
      if (err.code === 'auth/invalid-email') {
        fail('Please enter a valid email address.');
        return;
      }
      if (err.code === 'auth/too-many-requests') {
        fail('Too many requests. Please wait a while before trying again.');
        return;
      }
      if (['auth/user-not-found', 'auth/invalid-credential'].includes(err.code)) {
        setResetSent(true);
        toast.success({ title: 'Reset link sent', description: 'If an account exists for that email, the link is on its way.' });
        setLoading(false);
        return;
      }
      console.error('Password reset request failed:', err);
      fail(
        err.code === 'auth/unauthorized-continue-uri' || err.code === 'auth/invalid-continue-uri'
          ? 'Password reset is not configured for this website. Please contact support.'
          : err.code === 'auth/network-request-failed'
            ? 'Check your internet connection and try again.'
            : 'Could not send reset instructions. Please try again later.'
      );
      return;
    }

    setResetSent(true);
    toast.success({ title: 'Reset link sent', description: 'Check your inbox and spam folder.' });
    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await Promise.race([
        signInWithPopup(auth, provider),
        new Promise<never>((_, reject) => window.setTimeout(() => reject({ code: 'auth/network-request-failed' }), 45000)),
      ]);
      if (result.user) {
        onComplete('User');
      }
    } catch (err: any) {
      console.error('Google Sign-In Error:', err?.code || 'unknown');
      const message = getAuthErrorMessage(err.code);
      setError(message);
      toast.error({ title: 'Google sign-in failed', description: message });
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#0A2540]/[0.97] flex flex-col overflow-hidden">
      <div className="bg-[#0A2540]/[0.97] px-6 pt-6 pb-6 flex flex-col text-white shrink-0">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-white/5 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={2} />
          </button>
          <div className="flex items-center gap-2">
            <PaperStackLogo className="w-7 h-7 shrink-0" />
            <span className="text-sm font-bold tracking-tight text-white/90">PaperStack</span>
          </div>
        </div>
        <h1 className="text-3xl font-bold mb-1">{resetMode ? 'Reset Password' : 'Welcome Back'}</h1>
        <p className="text-white/70">
          {resetMode ? 'Enter your email and we’ll send you a link to create a new password.' : 'Sign in to continue your preparation.'}
        </p>
      </div>

      <div className="flex-1 bg-white rounded-t-[32px] overflow-y-auto flex flex-col px-6 pt-6 pb-6">
        <form onSubmit={resetMode ? handlePasswordReset : handleSignIn} className="space-y-4 flex-1 flex flex-col w-full max-w-xl mx-auto">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground ml-1">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={1.5} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="john.doe@gmail.com"
                className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all"
                required
              />
            </div>
          </div>

          {!resetMode && <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground ml-1">Password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={1.5} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-14 pl-12 pr-12 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-secondary hover:text-foreground transition-colors"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" strokeWidth={1.5} />
                ) : (
                  <Eye className="w-5 h-5" strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>}

          {!resetMode && <div className="flex justify-end">
            <button type="button" onClick={() => { setResetMode(true); setResetSent(false); setError(''); }} className="text-sm text-primary font-bold hover:underline">
              Forgot password?
            </button>
          </div>}

          <div className="min-h-6 flex items-center justify-center" aria-live="polite">
            {error ? <p className="text-red-500 text-xs font-medium">{error}</p> : resetSent ? (
              <p className="text-emerald-700 text-xs font-medium text-center">
                We’ve sent a password reset link to your email. Check your inbox and spam folder — it may take a minute to arrive.
              </p>
            ) : null}
          </div>

          {!resetMode && (
            <div className="pt-1">
              <LegalConsent />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-14 bg-primary text-primary-foreground rounded-xl font-bold hover:opacity-95 active:scale-[0.98] transition-all mt-2 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : resetMode ? resetSent ? 'Send another reset link' : 'Send reset link' : 'Sign In'}
          </button>

          {resetMode ? (
            <button
              type="button"
              onClick={() => { setResetMode(false); setResetSent(false); setError(''); }}
              className="w-full text-sm text-primary font-bold hover:underline"
            >
              Back to sign in
            </button>
          ) : <>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase">
              <span className="bg-white px-3 text-secondary tracking-widest font-bold">Or continue with</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full h-14 bg-card border border-border text-foreground rounded-xl font-bold hover:bg-accent/5 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Google
              </>
            )}
          </button>

          <div className="mt-auto flex justify-center gap-1.5 text-sm py-4">
            <span className="text-secondary">Don't have an account?</span>
            <button
              type="button"
              onClick={onSignUp}
              className="text-primary font-bold hover:underline"
            >
              Sign Up
            </button>
          </div>
          </>}
        </form>
      </div>
    </div>
  );
}
