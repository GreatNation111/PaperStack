import { reload, sendEmailVerification } from 'firebase/auth';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/context/AuthContext';
import { AGE_POLICY_VERSION, type EligibilityStatus } from '@/lib/adultEligibility';
import { authContinueUrl } from '@/lib/firebaseAuthDomain';
import { SUPPORT_MAILTO, WHATSAPP_URL } from '@/lib/siteConfig';
import { apiHeaders } from '@/lib/apiHeaders';
import { PaperStackLoader } from './PaperStackMark';
import { DeleteAccountButton } from '@/native/DeleteAccountButton';

function AgeScreen({ status }: { status: EligibilityStatus | 'unavailable' }) {
  const { user, logout, refreshAgeEligibility } = useAuth();
  const navigate = useNavigate();
  const [birthDate, setBirthDate] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verificationNotice, setVerificationNotice] = useState('');
  const [emailVerified, setEmailVerified] = useState(Boolean(user?.emailVerified));
  const [submitted, setSubmitted] = useState<EligibilityStatus | null>(null);
  const denied = status === 'not-eligible' || submitted === 'not-eligible';
  const unavailable = status === 'unavailable';
  async function verifyEmail(resend: boolean) {
    if (!user || busy) return;
    setBusy(true); setError(''); setVerificationNotice('');
    try {
      if (resend) {
        await sendEmailVerification(user, { url: authContinueUrl('/home'), handleCodeInApp: false });
        setVerificationNotice('Verification link sent. Open your email, then return here.');
      } else {
        await reload(user);
        await user.getIdToken(true);
        setEmailVerified(user.emailVerified);
        if (!user.emailVerified) setVerificationNotice('Your email is not verified yet.');
      }
    } catch { setError('Could not verify your email. Please retry.'); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !user || !emailVerified || !confirmed || !birthDate) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/growth', {
        method: 'POST',
        headers: await apiHeaders(await user.getIdToken(true), true),
        body: JSON.stringify({ action: 'age-eligibility', birthDate, confirmed, policyVersion: AGE_POLICY_VERSION }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Could not confirm your age.');
      // The authoritative Firestore record, not the form or response, unlocks
      // the application; this response only lets us show a denial promptly.
      if (result.status !== 'adult' && result.status !== 'not-eligible') throw new Error('Could not confirm your age.');
      setSubmitted(result.status);
      setBirthDate('');
      setConfirmed(false);
      await refreshAgeEligibility();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm your age. Please retry.');
    } finally { setBusy(false); }
  }
  return (
    <main className="ps-safe-top flex min-h-[100dvh] flex-col justify-center bg-background px-6 py-10 text-foreground">
      <section className="mx-auto w-full max-w-sm space-y-6">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-primary">PaperStack · Account eligibility</p>
          <h1 className="text-3xl font-black tracking-tight">
            {denied ? 'PaperStack is for adults' : unavailable ? 'Could not check your eligibility' : 'Confirm your date of birth'}
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">
            {denied ? 'Your account cannot access the study service. If your details were incorrect, or you are now eligible, contact support. Your account and any existing purchase have not been deleted.'
              : unavailable ? 'Your age eligibility could not be loaded. Reconnect and try again. Your account has not been changed.'
              : 'Before using PaperStack, enter your actual date of birth. We check age eligibility and store only the result, not the date itself.'}
          </p>
        </div>
        {!denied && !unavailable && !emailVerified && (
          <div className="space-y-3 text-sm">
            <p>Verify your email before we can confirm your age.</p>
            <button disabled={busy} onClick={() => void verifyEmail(true)} className="block h-12 w-full rounded-xl border border-border">Send verification email</button>
            <button disabled={busy} onClick={() => void verifyEmail(false)} className="block h-12 w-full rounded-xl bg-primary text-primary-foreground">I've verified my email</button>
            {verificationNotice && <p role="status">{verificationNotice}</p>}
            {error && <p role="alert" className="text-destructive">{error}</p>}
          </div>
        )}
        {!denied && !unavailable && emailVerified && submitted !== 'adult' && (
          <form className="space-y-4" onSubmit={submit}>
            <label className="block space-y-2 text-sm font-medium">
              <span>Date of birth</span>
              <input type="date" required value={birthDate} autoComplete="bday" disabled={busy}
                onChange={e => setBirthDate(e.target.value)}
                className="block h-12 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground" />
            </label>
            <label className="flex items-start gap-3 text-sm leading-5">
              <input type="checkbox" required checked={confirmed} disabled={busy}
                onChange={e => setConfirmed(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span>I confirm that the date of birth I entered is accurate.</span>
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? 'Checking…' : 'Continue'}
            </button>
          </form>
        )}
        {submitted === 'adult' && !unavailable && !denied && <p role="status" className="text-sm">Age confirmed. Opening your account…</p>}
        {unavailable && <button onClick={() => window.location.reload()} className="h-12 w-full rounded-xl bg-primary font-semibold text-primary-foreground">Try again</button>}
        <div className="space-y-3 border-t border-border pt-5 text-sm">
          <a href={SUPPORT_MAILTO} className="block font-semibold text-primary">Contact support about eligibility or payments</a>
          <a href={WHATSAPP_URL} className="block text-primary" target="_blank" rel="noreferrer">Chat with support on WhatsApp</a>
          <div className="flex flex-wrap gap-4"><Link to="/terms">Terms of service</Link><Link to="/privacy">Privacy policy</Link><Link to="/refunds">Refund policy</Link></div>
          <button onClick={() => void logout().then(() => navigate('/signin', { replace: true })).catch(() => setError('Could not sign out. Please retry.'))} className="block font-semibold">Sign out</button>
          <DeleteAccountButton />
          {error && (denied || unavailable || submitted === 'adult') && <p className="text-destructive" role="alert">{error}</p>}
        </div>
      </section>
    </main>
  );
}

/** Block the whole student shell before mounting any protected route, data
 * hook or paid study feature. Auth/email and payment redress remain reachable. */
export function AdultEligibilityGate({ children }: { children: ReactNode }) {
  const { user, isAdmin, loading, ageStatus, userProfile, emailVerificationPending, logout } = useAuth();
  const { pathname } = useLocation();
  const legalOrPublic = ['/', '/privacy', '/terms', '/tos', '/copyright', '/refunds', '/join-the-team'].includes(pathname);
  const paymentRedress = pathname === '/payment/callback' || pathname === '/payment/gift';
  // Email signup must be allowed to finish verification before screening.
  const emailVerification = user && !user.emailVerified && (
    pathname === '/signup' || pathname === '/signin' || emailVerificationPending || userProfile?.requiresEmailVerification
  );
  if (!user || (isAdmin && pathname !== '/stacky') || legalOrPublic || paymentRedress || emailVerification || pathname.startsWith('/admin')) return <>{children}</>;
  if (loading || ageStatus === 'loading') return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background" aria-busy="true">
      <PaperStackLoader />
      <p className="text-sm text-muted-foreground">Checking account eligibility…</p>
      <a className="text-sm text-primary" href={SUPPORT_MAILTO}>Need help?</a>
      <button className="text-sm font-semibold" onClick={() => void logout().then(() => window.location.replace('/signin'))}>Sign out</button>
      <DeleteAccountButton />
    </main>
  );
  if (ageStatus === 'adult') return <>{children}</>;
  return <AgeScreen key={user.uid} status={ageStatus} />;
}
