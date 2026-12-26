import { useEffect, useState } from 'react';
import { AuthFrame } from './AuthFrame';
import { AuthForm } from './AuthForm';
import { useLocation } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { signInWithApple, signInWithGoogle } from '@/native/auth';

import { authContinueUrl } from '@/lib/firebaseAuthDomain';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '@/app/context/AuthContext';
import { toast } from '@/lib/toast';
import { apiHeaders } from '@/lib/apiHeaders';
import { rememberSignupAdultConfirmation } from '@/lib/adultConfirmationClient';
import { clearReferralCode, referralCodeOk, storedReferralCode, rememberReferralCode } from '@/lib/growth';

interface SignUpProps {
  onSignIn: () => void;
  onComplete: (name: string) => void;
}

export function SignUp({ onSignIn, onComplete }: SignUpProps) {
  useEffect(() => {
    rememberReferralCode(new URLSearchParams(window.location.search).get('ref'));
  }, []);
  const { user, userProfile, setEmailVerificationPending, refreshUserProfile } = useAuth();
  const from = useLocation().state?.authFrom;
  const [invite, setInvite] = useState(() => {
    const link = new URLSearchParams(window.location.search).get('ref');
    return link?.trim().toLowerCase() || storedReferralCode() || '';
  });
  // Validate before a provider tap so the popup keeps its browser user gesture.
  const [checked, setChecked] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!referralCodeOk(invite)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/growth', {
          method: 'POST', headers: await apiHeaders(undefined, true),
          signal: controller.signal, body: JSON.stringify({ action: 'validate-invite', code: invite }),
        });
        if (!response.ok) throw Error();
        const { valid } = await response.json();
        if (controller.signal.aborted) return;
        if (valid) {
          setChecked(invite);
          setError('');
        } else setInviteError('Unknown referral code. Check it or clear the field.');
      } catch {
        if (!controller.signal.aborted) setInviteError('Couldn’t check your code. Tap again to retry.');
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [invite, retry]);
  function checkInvite() {
    clearReferralCode();
    if (!invite) return true;
    if (!referralCodeOk(invite)) {
      setError('Check the 8-character referral code, or clear it to continue.');
      return false;
    }
    if (checked !== invite) {
      if (inviteError) { setInviteError(''); setRetry(n => n + 1); }
      setError('Checking referral code…');
      return false;
    }
    rememberReferralCode(invite);
    return true;
  }
  const [adultConfirmed, setAdultConfirmed] = useState(false);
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
    if (!adultConfirmed) { setError('Confirm that you are 18 or older.'); return; }
    setLoading(true);
    setError('');
    if (!(checkInvite())) { setLoading(false); return; }
    setEmailVerificationPending(true);
    let profileCreated = false;

    try {
      // Set global flag so AuthContext doesn't race us to create the user doc
      (window as any).__paperstack_signup_in_progress = true;

      const normalizedEmail = email.trim();
      const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      const user = userCredential.user;
      // Bind the actual checked signup acknowledgement to the newly created UID.
      // The age gate submits it after email verification; never grant access locally.
      rememberSignupAdultConfirmation(user.uid);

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
        ...(invite ? { referredByCode: invite } : {}),
      });
      clearReferralCode();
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
        setVerificationMessage(
          `We sent a verification link to ${normalizedEmail}. Open it, then come back here and confirm your email.`,
        );
      } catch (verificationError: any) {
        console.error('Could not send email verification:', verificationError);
        setVerificationMessage(
          `We couldn't send the verification email. Please try again. ${getAuthErrorMessage(verificationError.code)}`,
        );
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
        setVerificationMessage(
          `Your account was created, but setup did not finish. Please try resending the verification email. ${getAuthErrorMessage(err.code)}`,
        );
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
      setVerificationMessage(
        'Please sign in with this email and password to request another verification link.',
      );
      return;
    }

    setLoading(true);
    setVerificationMessage('');
    try {
      await sendEmailVerification(currentUser, {
        url: authContinueUrl('/signup'),
        handleCodeInApp: false,
      });
      setVerificationMessage(
        `A new verification link was sent to ${currentUser.email || email}. Check your inbox and spam folder.`,
      );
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

  const handleProviderSignIn = async (provider: 'google' | 'apple') => {
    if (loading) return;
    if (!adultConfirmed) { setError('Confirm that you are 18 or older.'); return; }
    setError('');
    setLoading(true);
    try {
      if (!(checkInvite())) { setLoading(false); return; }
      const user = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      if (!user) {
        setLoading(false);
        return;
      }
      // Bind the checked signup acknowledgement only after account selection.
      // A cancelled provider flow therefore cannot leave an unbound confirmation.
      rememberSignupAdultConfirmation(user.uid);
      // AuthContext provisions the provider profile once for both entry points.
      onComplete(user.displayName || 'Student');
    } catch (err: any) {
      console.error(`${provider} Sign-In Error:`, err);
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
      mode="register"
      from={from === 'login' ? from : undefined}
      title={
        verificationPending ? (
          <>
            Verify your
            <br />
            email
          </>
        ) : (
          <>
            Create your
            <br />
            account
          </>
        )
      }
    >
      {verificationPending ? (
        <div className="text-center">
          <p>
            Open the verification email sent to <strong>{email}</strong>, then come back here.
          </p>
          <p className="my-4 text-sm" role="status">
            {verificationMessage}
          </p>
          <button className="ps-primary" disabled={loading} onClick={handleCheckVerification}>
            {loading ? 'Please wait…' : 'I’ve verified my email'}
          </button>
          <button className="mt-3 block w-full" disabled={loading} onClick={handleResendVerification}>
            Resend verification email
          </button>
          <button disabled={loading} onClick={handleBackToSignIn}>
            Back to sign in
          </button>
        </div>
      ) : (
        <AuthForm
          ageConfirmed={[adultConfirmed, setAdultConfirmed]}
          referral={[invite, value => { clearReferralCode(); setChecked(''); setInviteError(''); setInvite(value); setError(''); }]}
          name={[fullName, setFullName]}
          email={[email, setEmail]}
          password={[password, setPassword]}
          busy={loading}
          error={inviteError || error}
          submit={handleSignUp}
          primary="Create account"
          provider={handleProviderSignIn}
          toggle={onSignIn}
        />
      )}
    </AuthFrame>
  );
}
