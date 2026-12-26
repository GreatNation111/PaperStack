import { useState } from 'react';
import { AuthFrame } from './AuthFrame';
import { AuthForm } from './AuthForm';
import { useLocation } from 'react-router-dom';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { signInWithApple, signInWithGoogle } from '@/native/auth';

import { authContinueUrl } from '@/lib/firebaseAuthDomain';
import { toast } from '@/lib/toast';

interface SignInProps {
  onSignUp: () => void;
  onComplete: (name: string) => void;
}

export function SignIn({ onSignUp, onComplete }: SignInProps) {
  const from = useLocation().state?.authFrom;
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
        return 'Sign-in could not finish. Please try again or use email sign-in.';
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
        toast.success({
          title: 'Reset link sent',
          description: 'If an account exists for that email, the link is on its way.',
        });
        setLoading(false);
        return;
      }
      console.error('Password reset request failed:', err);
      fail(
        err.code === 'auth/unauthorized-continue-uri' || err.code === 'auth/invalid-continue-uri'
          ? 'Password reset is not configured for this website. Please contact support.'
          : err.code === 'auth/network-request-failed'
            ? 'Check your internet connection and try again.'
            : 'Could not send reset instructions. Please try again later.',
      );
      return;
    }

    setResetSent(true);
    toast.success({ title: 'Reset link sent', description: 'Check your inbox and spam folder.' });
    setLoading(false);
  };

  const handleProviderSignIn = async (provider: 'google' | 'apple') => {
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const signedIn = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      if (signedIn) onComplete('User');
      else setLoading(false);
    } catch (err: any) {
      console.error(`${provider} Sign-In Error:`, err?.code || 'unknown');
      const message = getAuthErrorMessage(err.code);
      setError(message);
      toast.error({
        title: provider === 'apple' ? 'Apple sign-in failed' : 'Google sign-in failed',
        description: message,
      });
      setLoading(false);
    }
  };
  return (
    <AuthFrame
      mode="login"
      from={from === 'register' ? from : undefined}
      title={resetMode ? 'Reset password' : 'Welcome back'}
      subtitle={resetMode ? 'We’ll email you a reset link.' : 'Pick up where you left off.'}
    >
      {resetMode && resetSent && (
        <p role="status">If an account exists for this address, check your inbox and spam folder.</p>
      )}
      {!resetMode && <p className="mb-3 text-sm">PaperStack is for users 18 and older.</p>}
      <AuthForm
        email={[email, setEmail]}
        password={resetMode ? undefined : [password, setPassword]}
        busy={loading}
        error={error}
        submit={resetMode ? handlePasswordReset : handleSignIn}
        primary={resetMode ? (resetSent ? 'Send another link' : 'Send reset link') : 'Sign in'}
        provider={resetMode ? undefined : handleProviderSignIn}
        toggle={
          resetMode
            ? () => {
                setResetMode(false);
                setResetSent(false);
                setError('');
              }
            : onSignUp
        }
        forgot={
          resetMode
            ? undefined
            : () => {
                setResetMode(true);
                setResetSent(false);
                setError('');
              }
        }
      />
    </AuthFrame>
  );
}
