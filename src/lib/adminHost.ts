export const ADMIN_HOSTNAME = 'admin.paperstack.ng';

function currentHost(hostname?: string): string {
  if (hostname) return hostname.toLowerCase();
  if (typeof window === 'undefined') return '';
  return window.location.hostname.toLowerCase();
}

export function isAdminHostname(hostname?: string): boolean {
  return currentHost(hostname) === ADMIN_HOSTNAME;
}

/** paperstack.ng and www never render the admin app. */
export function isPublicProductionHost(hostname?: string): boolean {
  const host = currentHost(hostname);
  return host === 'paperstack.ng' || host === 'www.paperstack.ng';
}
