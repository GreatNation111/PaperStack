import { useState } from 'react';
import { useSchoolDirectory } from '@/hooks/useSchoolDirectory';
import { schoolOfProfile, type School } from '@/lib/campus';

export function enrollment(p: { departmentId?: string }) {
  const dept = p.departmentId?.trim();
  if (!dept || dept.toLowerCase() === 'general') return '';
  try {
    return schoolOfProfile(p);
  } catch {
    return '';
  }
}
export function usePlatformFilter() {
  const { schools, state } = useSchoolDirectory(true);
  const [filter, setFilter] = useState('');
  const label = (id: string) => schools.find((s) => s.id === id)?.name || id || 'No school selected';
  return { schools, state, filter, setFilter, label };
}
export function PlatformFilter({
  directory,
  unknown,
  onChange,
}: {
  directory: ReturnType<typeof usePlatformFilter>;
  unknown?: string;
  onChange?: () => void;
}) {
  const { schools, state, filter, setFilter } = directory;
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <select
        aria-label="Filter by school"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value);
          onChange?.();
        }}
        className="w-full sm:w-auto max-w-full h-11 px-3 rounded-xl border border-border bg-card text-foreground"
      >
        <option value="">All schools</option>
        {schools.map((s: School) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
        {unknown && <option value=":none">{unknown}</option>}
      </select>
      {state === 'error' && <span role="alert">School list unavailable. Results may be incomplete.</span>}
    </div>
  );
}
