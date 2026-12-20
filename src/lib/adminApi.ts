import { adminSchool } from './currentSchool';
import { auth } from '@/lib/firebase';

async function adminFetch(path: string, method: string, body?: Record<string, unknown>) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in again.');
  const response = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'That did not save.');
  }
  return payload as Record<string, unknown>;
}

export function postAdminAct(action: string, body: Record<string, unknown> = {}) {
  return adminFetch('/api/admin-act', 'POST', { school: adminSchool, ...body, action });
}

export function fetchAdminSession() {
  return adminFetch('/api/admin-session', 'POST');
}

export function fetchAllowlist() {
  return adminFetch('/api/admin-allowlist', 'GET');
}

export function changeAllowlist(op: 'add' | 'remove' | 'revoke', email: string) {
  return adminFetch('/api/admin-allowlist', 'POST', { op, email });
}

export function fetchActivityStats() {
  return adminFetch('/api/admin-activity', 'GET');
}

/** Records a paper edit the dashboard already saved. Failures stay quiet so the paper save still stands. */
export function notePaperChange(paperId: string, before: Record<string, unknown>, after: Record<string, unknown>) {
  void postAdminAct('edit-paper', { target: paperId, before, after, deleted: after.deleted === true }).catch(() => undefined);
}
