import { LEGACY, UNN, schoolOfProfile } from './campus';

/** Use only the school associated with this selected department ID; never
 * borrow a previously selected campus's label while the directory refreshes. */
export function selectedSchoolName(
  departmentId: string | undefined,
  bound: { id: string; name: string },
  directory?: { id: string; schoolName?: string },
): string {
  const selected = departmentId?.trim() ?? '';
  if (!selected || selected.toLowerCase() === 'general') return '';
  let campus: string;
  try { campus = schoolOfProfile({ departmentId: selected }); } catch { return ''; }
  if (directory?.id === selected && directory.schoolName?.trim()) return directory.schoolName;
  if (campus === bound.id && bound.name.trim()) return bound.name;
  return campus === LEGACY ? UNN.name : '';
}

/** Account-keyed metadata only. Bounded, memory-resident, no private school
 * selection stored: a new UID never inherits the last account's rows. */
export class EnrollmentDirectoryCache<T> {
  private entries = new Map<string, ReadonlyMap<string, T[]>>();
  constructor(private max = 8) {}
  read(uid?: string): ReadonlyMap<string, T[]> {
    return uid ? this.entries.get(uid) ?? new Map() : new Map();
  }
  write(uid: string, rows: ReadonlyMap<string, T[]>) {
    this.entries.delete(uid);
    this.entries.set(uid, rows);
    while (this.entries.size > this.max) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }
}

/** A failed individual query shouldn't blank a known catalog. An authoritative
 * published-school list removes entries for schools that are no longer listed. */
export function reconcileEnrollmentRows<T>(
  previous: ReadonlyMap<string, T[]>,
  results: Array<readonly [string, T[] | null]>,
  authoritative: boolean,
): Map<string, T[]> {
  const next = authoritative ? new Map<string, T[]>() : new Map(previous);
  for (const [school, rows] of results) {
    if (rows !== null) next.set(school, rows);
    else if (previous.has(school)) next.set(school, previous.get(school)!);
  }
  return next;
}
