import { useEffect, useState } from 'react';
import { ArrowLeft, Mail, Lock, Eye, EyeOff, User, Loader2, CheckCircle } from 'lucide-react';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { LegalConsent } from '@/app/components/legal/LegalPage';
import { createUserWithEmailAndPassword, GoogleAuthProvider, reload, sendEmailVerification, signInWithPopup, signOut, updateProfile } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { authContinueUrl } from '@/lib/firebaseAuthDomain';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '@/app/context/AuthContext';
import { toast } from '@/lib/toast';
import { referralCreateFields, rememberReferralCode } from '@/lib/growth';

interface SignUpProps {
  onBack: () => void;
  onSignIn: () => void;
  onComplete: (name: string) => void;
}

export function SignUp({ onBack, onSignIn, onComplete }: SignUpProps) {
  useEffect(() => {
    rememberReferralCode(new URLSearchParams(window.location.search).get('ref'));
  }, []);
  const { user, userProfile, setEmailVerificationPending, refreshUserProfile } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');

  useEffect(() => {
    if (userProfile?.requiresEmailVerification && user && !user.emailVerified) {
      setEmail(user.email || '');
      setVerificationPending(true);
    }
  }, [user, userProfile]);

  const getAuthErrorMessage = (code: string) => {
    switch (code) {
      case 'auth/email-already-in-use':
        return 'This email is already registered. Please sign in instead.';
      case 'auth/account-exists-with-different-credential':
        return 'An account with this email already exists using email/password. Please sign in instead.';
      case 'auth/credential-already-in-use':
        return 'This account credential is already associated with an existing user. Please sign in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/operation-not-allowed':
        return 'Email/password accounts are not enabled. Contact support.';
      case 'auth/weak-password':
        return 'Password should be at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a little while and try again.';
      case 'auth/unauthorized-continue-uri':
      case 'auth/invalid-continue-uri':
        return 'Email verification is not configured for this website. Please contact support.';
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

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    setEmailVerificationPending(true);
    let profileCreated = false;

    try {
      // Set global flag so AuthContext doesn't race us to create the user doc
      (window as any).__paperstack_signup_in_progress = true;

      const normalizedEmail = email.trim();
      const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      const user = userCredential.user;

      // Write displayName to Firebase Auth profile
      await updateProfile(user, { displayName: fullName });

      // Write user doc to Firestore (this is the source of truth for name)
      await setDoc(doc(db, 'users', user.uid), {
        name: fullName,
        email: normalizedEmail,
        departmentId: 'General',
        level: '100L',
        role: 'student',
        isPremium: false,
        notificationSettings: {
          pushEnabled: true,
          swipeRightAction: 'markRead',
          swipeLeftAction: 'delete',
        },
        bookmarks: [],
        readNotifications: [],
        recentCourses: [],
        createdAt: serverTimestamp(),
        requiresEmailVerification: true,
        ...referralCreateFields(),
      });
      profileCreated = true;
      await refreshUserProfile();

      // Clear the flag now that the doc is written
      (window as any).__paperstack_signup_in_progress = false;

      setVerificationPending(true);
      try {
        await sendEmailVerification(user, {
          url: authContinueUrl('/signup'),
          handleCodeInApp: false,
        });
        setVerificationMessage(`We sent a verification link to ${normalizedEmail}. Open it, then come back here and confirm your email.`);
      } catch (verificationError: any) {
        console.error('Could not send email verification:', verificationError);
        setVerificationMessage(`We couldn't send the verification email. Please try again. ${getAuthErrorMessage(verificationError.code)}`);
      }
    } catch (err: any) {
      (window as any).__paperstack_signup_in_progress = false;
      console.error(err);
      setEmailVerificationPending(false);

      if (err.code === 'auth/email-already-in-use') {
        const message = 'This email is already registered. Please sign in to your account.';
        setError(message);
        toast.error({ title: 'Could not create account', description: message });
      } else if (profileCreated) {
        setVerificationPending(true);
        setVerificationMessage(`Your account was created, but setup did not finish. Please try resending the verification email. ${getAuthErrorMessage(err.code)}`);
      } else {
        const message = getAuthErrorMessage(err.code);
        setError(message);
        toast.error({ title: 'Could not create account', description: message });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const currentUser = auth.currentUser;
    if (loading) return;
    if (!currentUser) {
      setVerificationMessage('Please sign in with this email and password to request another verification link.');
      return;
    }

    setLoading(true);
    setVerificationMessage('');
    try {
      await sendEmailVerification(currentUser, {
        url: authContinueUrl('/signup'),
        handleCodeInApp: false,
      });
      setVerificationMessage(`A new verification link was sent to ${currentUser.email || email}. Check your inbox and spam folder.`);
    } catch (err: any) {
      console.error('Could not resend email verification:', err);
      setVerificationMessage(getAuthErrorMessage(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    const currentUser = auth.currentUser;
    if (loading) return;
    if (!currentUser) {
      setVerificationMessage('Please sign in with this email and password after verifying your email.');
      return;
    }

    setLoading(true);
    setVerificationMessage('');
    try {
      await reload(currentUser);
      if (!currentUser.emailVerified) {
        setVerificationMessage('Your email is not verified yet. Open the link in the email, then try again.');
        return;
      }
      await currentUser.getIdToken(true);
      setEmailVerificationPending(false);
      onComplete(currentUser.displayName || fullName || 'Student');
    } catch (err: any) {
      console.error('Could not check email verification:', err);
      setVerificationMessage(getAuthErrorMessage(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleBackToSignIn = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      try {
        await signOut(auth);
      } catch (err) {
        console.error('Could not log out before returning to sign in:', err);
        setVerificationMessage('Could not return to sign in. Please try again.');
        return;
      }
    }
    onSignIn();
  };

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await Promise.race([
        signInWithPopup(auth, provider),
        new Promise<never>((_, reject) => window.setTimeout(() => reject({ code: 'auth/network-request-failed' }), 45000)),
      ]);

      const user = result.user;
      // Only create doc if it doesn't already exist (returning Google user)
      const existingDoc = await getDoc(doc(db, 'users', user.uid));
      if (!existingDoc.exists()) {
        await setDoc(doc(db, 'users', user.uid), {
          name: user.displayName || 'Student',
          email: user.email,
          departmentId: 'General',
          level: '100L',
          role: 'student',
          isPremium: false,
          notificationSettings: {
            pushEnabled: true,
            swipeRightAction: 'markRead',
            swipeLeftAction: 'delete',
          },
          bookmarks: [],
          readNotifications: [],
          recentCourses: [],
          createdAt: serverTimestamp(),
          requiresEmailVerification: true,
          ...referralCreateFields(),
        });
      }
      onComplete(user.displayName || 'Student');
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      const message = getAuthErrorMessage(err.code);
      setError(message);
      toast.error({ title: 'Google sign-in failed', description: message });
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#0A2540]/[0.97] flex flex-col overflow-hidden">
      <div className="bg-[#0A2540]/[0.97] px-6 pt-6 pb-6 flex flex-col shrink-0 text-white">
        <div className="flex justify-between items-center mb-4">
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
        <h1 className="text-3xl font-bold mb-2">Create Account</h1>
        <p className="text-white/70 text-sm">Join PaperStack today. Use an email address you can access so you can recover your account later.</p>
      </div>

      <div className="flex-1 bg-white rounded-t-[32px] overflow-y-auto flex flex-col px-6 pt-6 pb-4">
        {verificationPending ? (
          <div className="flex flex-1 flex-col items-center justify-center w-full max-w-xl mx-auto text-center">
            <CheckCircle className="w-14 h-14 text-primary mb-5" />
            <h2 className="text-xl font-bold text-foreground">Verify your email</h2>
            <p className="mt-2 text-sm text-secondary">
              We sent a link to <strong className="text-foreground">{email}</strong>. Verify it before continuing to PaperStack.
            </p>
            <p className="mt-3 text-sm text-secondary">If it’s not in your inbox, check your spam folder.</p>
            <div className="min-h-12 flex items-center justify-center" aria-live="polite">
              {verificationMessage && <p className="text-sm text-secondary">{verificationMessage}</p>}
            </div>
            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={loading}
              className="w-full h-14 bg-primary text-primary-foreground rounded-xl font-bold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'I’ve verified my email'}
            </button>
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={loading}
              className="mt-4 text-sm text-primary font-bold hover:underline disabled:opacity-50"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={handleBackToSignIn}
              disabled={loading}
              className="mt-5 text-sm text-secondary hover:text-foreground"
            >
              Back to sign in
            </button>
          </div>
        ) : (
        <form onSubmit={handleSignUp} className="space-y-3.5 flex-1 flex flex-col w-full max-w-xl mx-auto">
          {user && (
            <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-xs text-foreground flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-primary">Already Signed In</span>
                <span className="text-[11px] text-secondary">{user.email}</span>
              </div>
              <p className="text-secondary leading-relaxed">
                You are currently signed in with <strong className="text-foreground">{user.email || 'your account'}</strong>. If you want to use this account, please sign in or continue to Home.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3 py-1.5 bg-primary text-primary-foreground font-semibold rounded-lg text-xs hover:opacity-90 transition-opacity"
                >
                  Go to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(user.displayName || fullName || 'Student')}
                  className="px-3 py-1.5 bg-muted text-foreground font-semibold rounded-lg text-xs hover:bg-muted/80 transition-colors"
                >
                  Continue to Home
                </button>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground ml-1">Full Name</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={1.5} />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="John Doe"
                className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground ml-1">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary" strokeWidth={1.5} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="john.doe@gmail.com"
                autoComplete="email"
                className="w-full h-14 pl-12 pr-4 bg-card border border-border rounded-xl text-foreground placeholder:text-secondary outline-none focus:border-primary transition-all"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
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
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 flex flex-col gap-2 my-2">
              <div className="flex items-center gap-2 font-medium">
                <span>{error}</span>
              </div>
              {(error.includes('already registered') || error.includes('already in use') || error.includes('sign in instead') || error.includes('Sign in instead') || error.includes('sign in to your account')) && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="self-start px-3.5 py-1.5 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-colors text-xs flex items-center gap-1.5 shadow-sm"
                >
                  Go to Sign In
                </button>
              )}
            </div>
          )}

          <LegalConsent />

          <button
            type="submit"
            disabled={loading}
            className="w-full h-14 bg-primary text-primary-foreground rounded-xl font-bold hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Create Account'}
          </button>

          <div className="relative my-4 shrink-0">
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
            className="w-full h-14 bg-card border border-border text-foreground rounded-xl font-bold hover:bg-accent/5 active:scale-[0.98] transition-all flex items-center justify-center gap-3 shrink-0"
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
            <span className="text-secondary">Already have an account?</span>
            <button
              type="button"
              onClick={onSignIn}
              className="text-primary font-bold hover:underline"
            >
              Sign In
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
