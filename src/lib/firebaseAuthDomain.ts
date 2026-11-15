import siteConfig from '../../site.config.json';

const PRODUCTION_HOSTS = new Set(siteConfig.productionHosts.map((host) => host.toLowerCase()));

/** Firebase-hosted helper used on localhost, preview, and staging. */
export const FIREBASE_DEFAULT_AUTH_DOMAIN = siteConfig.firebaseAuthDomain;

export interface AuthDomainLocation {
  hostname: string;
  host?: string;
  configuredAuthDomain?: string;
}

/**
 * On paperstack.ng and www.paperstack.ng, authDomain is the page host.
 * Vercel proxies /__/auth and /__/firebase on that host to Firebase, so
 * Google sign-in never has to open *.firebaseapp.com.
 *
 * Everywhere else, VITE_FIREBASE_AUTH_DOMAIN wins when it is set to a
 * non-production host. A production host in that variable is ignored off
 * production so a Production env value cannot leak into preview or localhost.
 * The safe default is paperstack-96201.firebaseapp.com.
 */
export function resolveAuthDomain({
  hostname,
  host,
  configuredAuthDomain,
}: AuthDomainLocation): string {
  const normalizedHostname = hostname.trim().toLowerCase();
  if (PRODUCTION_HOSTS.has(normalizedHostname)) {
    const pageHost = (host || normalizedHostname).trim();
    return pageHost || siteConfig.productionHosts[0];
  }

  const configured = (configuredAuthDomain || '').trim().toLowerCase();
  if (configured && !PRODUCTION_HOSTS.has(configured)) {
    return configured;
  }

  return FIREBASE_DEFAULT_AUTH_DOMAIN;
}

export function resolveBrowserAuthDomain(): string {
  const configuredAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  if (typeof window === 'undefined') {
    return resolveAuthDomain({ hostname: '', configuredAuthDomain });
  }
  return resolveAuthDomain({
    hostname: window.location.hostname,
    host: window.location.host,
    configuredAuthDomain,
  });
}

/** Continue URL for password-reset and email-verification links. Uses the current origin so staging stays on staging. */
export function authContinueUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : siteConfig.origin.replace(/\/+$/, '');
  return `${origin}${normalizedPath}`;
}
