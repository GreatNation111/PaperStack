import { AGE_CONFIRMATION_LABEL } from '@/lib/adultEligibility';
import { useState, type FormEventHandler } from 'react';
import { Ticket, Mail, Lock, User, EyeOff, Eye, Loader2 } from 'lucide-react';
import { AuthProviderButtons } from '@/native/AuthProviderButtons';
import { LegalConsent } from './legal/LegalPage';
type Field = [string, (s: string) => void];
interface Props {
  name?: Field;
  referral?: Field;
  ageConfirmed?: [boolean, (value: boolean) => void];
  email: Field;
  password?: Field;
  busy: boolean;
  error: string;
  submit: FormEventHandler<HTMLFormElement>;
  primary: string;
  provider?: (id: 'google' | 'apple') => void;
  toggle: () => void;
  forgot?: () => void;
}
export function AuthForm({
  name,
  referral,
  ageConfirmed,
  email,
  password,
  busy,
  error,
  submit,
  primary,
  provider,
  toggle,
  forgot,
}: Props) {
  const [show, set] = useState(false);
  return (
    <form onSubmit={submit} aria-busy={busy}>
      {name && (
        <label className="auth-input">
          <User size={20} />
          <input
            required
            autoComplete="name"
            enterKeyHint="next"
            aria-label="Full name"
            placeholder="Full name"
            value={name[0]}
            maxLength={120}
            pattern=".*\S.*"
            onChange={(e) => name[1](e.target.value)}
          />
        </label>
      )}
      <label className="auth-input">
        <Mail size={20} />
        <input
          required
          type="email"
          autoComplete="email"
          inputMode="email"
          enterKeyHint="next"
          autoCapitalize="none"
          aria-label="Email address"
          placeholder="Email address"
          value={email[0]}
          onChange={(e) => email[1](e.target.value)}
        />
      </label>
      {password && (
        <label className="auth-input">
          <Lock size={20} />
          <input
            required
            type={show ? 'text' : 'password'}
            autoComplete={name ? 'new-password' : 'current-password'}
            enterKeyHint={referral ? 'next' : 'go'}
            aria-label="Password"
            placeholder="Password"
            value={password[0]}
            onChange={(e) => password[1](e.target.value)}
          />
          <button
            style={{ width: 44 }}
            type="button"
            aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => set(!show)}
          >
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </label>
      )}
      {referral && (
        <label className="auth-input">
          <Ticket size={20} />
          <input aria-label="Referral code (optional)" placeholder="Referral code (optional)"
            autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={busy}
            value={referral[0]} onChange={e => referral[1](e.target.value.trim().toLowerCase())} />
        </label>
      )}
      {forgot && (
        <button type="button" disabled={busy} className="ps-forgot" onClick={forgot}>
          Forgot password?
        </button>
      )}
      {ageConfirmed && (
        <label className="mt-3 flex items-start gap-3 text-left text-sm leading-5">
          <input type="checkbox" required checked={ageConfirmed[0]} disabled={busy}
            className="mt-0.5 size-5 shrink-0 accent-primary"
            onChange={e => ageConfirmed[1](e.target.checked)} />
          <span>{AGE_CONFIRMATION_LABEL}</span>
        </label>
      )}
      {error && (
        <p role="alert" className="ps-error">
          {error}
        </p>
      )}
      <button disabled={busy} className="ps-primary" type="submit">
        {busy && <Loader2 className="animate-spin" size={19} />}
        {primary}
      </button>
      {provider && (
        <>
          <div className="ps-or">or continue with</div>
          <div className="ps-social">
            <AuthProviderButtons
              busy={busy}
              disabled={busy}
              onGoogle={() => provider('google')}
              onApple={() => provider('apple')}
            />
          </div>
        </>
      )}
      <div className="ps-switch">
        {name ? 'Already have an account?' : password ? 'New to PaperStack?' : ''}{' '}
        <button type="button" disabled={busy} onClick={toggle}>
          {name ? 'Sign in' : password ? 'Sign up' : 'Back to sign in'}
        </button>
      </div>
      {provider && <LegalConsent />}
    </form>
  );
}
