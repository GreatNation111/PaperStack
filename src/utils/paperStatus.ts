/**
 * Past-question publication state.
 * Legacy papers have no `status` field and are treated as published (backward compatible).
 * Only an explicit `status: 'draft'` hides a paper from students.
 */
export type PaperStatus = 'draft' | 'published';

export function isPaperPublished(data?: { status?: unknown } | null): boolean {
  return !data || data.status !== 'draft';
}

export function paperStatusOf(data?: { status?: unknown } | null): PaperStatus {
  return isPaperPublished(data) ? 'published' : 'draft';
}
