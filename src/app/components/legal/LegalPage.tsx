import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { SUPPORT_EMAIL, SUPPORT_MAILTO, WHATSAPP_NUMBER, WHATSAPP_URL } from '@/lib/siteConfig';

export const LEGAL_EFFECTIVE_DATE = '26 December 2026';

export const LEGAL_PATHS = [
  { href: '/terms', label: 'Terms' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/refunds', label: 'Refunds' },
] as const;

export function prettyWhatsApp(value: string = WHATSAPP_NUMBER): string {
  if (value.startsWith('234') && value.length === 13) {
    return `+234 ${value.slice(3, 6)} ${value.slice(6, 9)} ${value.slice(9)}`;
  }
  return `+${value}`;
}

export function contentRightsMailto(): string {
  const body = [
    'I am reporting a potential rights issue with the following material.',
    '',
    'Your name:',
    'Email:',
    'School, department, or organisation (if any):',
    'Paper (course code, year, and the link):',
    'Specific material and basis of claim:',
    '',
    'I have a good-faith belief that this material is not authorised to be on PaperStack.',
    'I am the rights holder, or I am allowed to act for the rights holder.',
  ].join('\n');
  return `${SUPPORT_MAILTO}?subject=${encodeURIComponent('Content rights concern')}&body=${encodeURIComponent(body)}`;
}

export function refundMailto(): string {
  const body = [
    'Please look at this PaperStack payment.',
    '',
    'Account email:',
    'Paystack reference (if you have it):',
    'Plan:',
    'What happened:',
  ].join('\n');
  return `${SUPPORT_MAILTO}?subject=${encodeURIComponent('PaperStack payment question')}&body=${encodeURIComponent(body)}`;
}

export function LegalLink({ to, children }: { to: string; children: ReactNode }) {
  const className = 'text-primary underline underline-offset-2';
  if (to.startsWith('mailto:') || to.startsWith('http')) {
    const external = to.startsWith('http');
    return (
      <a className={className} href={to} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  }
  return (
    <Link className={className} to={to}>
      {children}
    </Link>
  );
}

export function LegalSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="space-y-2 scroll-mt-8">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function LegalContact() {
  return (
    <LegalSection title="Contact">
      <p>
        Email{' '}
        <LegalLink to={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</LegalLink>
        {' '}or message us on WhatsApp at{' '}
        <LegalLink to={WHATSAPP_URL}>{prettyWhatsApp()}</LegalLink>.
      </p>
    </LegalSection>
  );
}

function LegalNav({ current }: { current: string }) {
  return (
    <nav aria-label="Legal pages" className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
      <Link className="text-secondary hover:text-foreground" to="/">Home</Link>
      {LEGAL_PATHS.map((item) => (
        item.href === current ? (
          <span key={item.href} className="text-foreground" aria-current="page">{item.label}</span>
        ) : (
          <Link key={item.href} className="text-primary hover:underline" to={item.href}>{item.label}</Link>
        )
      ))}
    </nav>
  );
}

export function LegalPage({
  path,
  title,
  children,
}: {
  path: string;
  title: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="ps-safe-top min-h-screen bg-background pb-16">
      <div className="max-w-3xl mx-auto px-6 py-8">
        <div className="flex items-center gap-4 mb-6">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back to PaperStack"
            className="w-10 h-10 rounded-full bg-muted flex items-center justify-center hover:bg-muted/80 transition-all shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" strokeWidth={2} />
          </button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">PaperStack</p>
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          </div>
        </div>
        <p className="text-xs text-secondary mb-6">Effective {LEGAL_EFFECTIVE_DATE}</p>
        <article className="bg-card border border-border rounded-2xl p-6 text-sm text-secondary space-y-5 leading-relaxed">
          {children}
        </article>
        <LegalNav current={path} />
      </div>
    </div>
  );
}

export function LegalConsent({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const text = tone === 'dark' ? 'text-white/70' : 'text-secondary';
  const link = tone === 'dark' ? 'underline hover:text-white' : 'font-semibold text-primary underline';
  return (
    <p className={`text-xs leading-relaxed text-center ${text}`}>
      By continuing you agree to our{' '}
      <a className={link} href="/terms" target="_blank" rel="noopener noreferrer">Terms</a>
      {' '}and{' '}
      <a className={link} href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
    </p>
  );
}
