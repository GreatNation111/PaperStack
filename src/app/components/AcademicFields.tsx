import { useState } from 'react';
import { getDepartmentOptions } from '@/data/curriculum';
import type { Department } from '@/hooks/useData';

export const defaultSchool = 'UNN (Epe Campus)';
export const schoolOf = (d: Department) => d.schoolName?.trim() || defaultSchool;
export const emptyAcademic = { departmentId: '', level: '', programme: '', option: '' };
type Academic = typeof emptyAcademic;
export function academicChoices(departments: Department[], school: string, value: Academic) {
  const available = departments.filter((d) => d.id !== 'General' && schoolOf(d) === school);
  const dept = available.find((d) => d.id === value.departmentId);
  const curriculum =
    school === defaultSchool && dept
      ? getDepartmentOptions(dept.name, value.programme || null)
      : { programmes: [], options: [] };
  return { available, dept, programmes: curriculum.programmes, options: dept?.options ?? curriculum.options };
}

export function AcademicFields({
  departments,
  value,
  change,
  required = false,
}: {
  departments: Department[];
  value: Academic;
  change: (next: Academic) => void;
  required?: boolean;
}) {
  const [selected, select] = useState<string | null>(null);
  const existing = departments.find((d) => d.id === value.departmentId && d.id !== 'General');
  const school = selected ?? (existing ? schoolOf(existing) : '');
  const schools = [...new Set(departments.filter((d) => d.id !== 'General').map(schoolOf))].sort();
  const { available, dept, programmes, options } = academicChoices(departments, school, value);
  const style =
    'block mt-1 w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground';
  const label = 'academic-field block text-xs font-semibold text-secondary';
  return (
    <>
      <label className={label}>
        School
        <select
          className={style}
          value={school}
          required={required}
          onChange={(e) => {
            select(e.target.value);
            change(emptyAcademic);
          }}
        >
          <option value="">Select school</option>
          {schools.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {school === defaultSchool && (
          <small className="block mt-1">YABATECH (Epe Campus) in affiliation with UNN (Epe Campus)</small>
        )}
      </label>
      {school && (
        <label className={label}>
          Department
          <select
            className={style}
            value={dept?.id || ''}
            required={required}
            onChange={(e) => change({ ...emptyAcademic, departmentId: e.target.value })}
          >
            <option value="">Select department</option>
            {available.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {dept && programmes.length > 1 && (
        <label className={label}>
          Programme
          <select
            className={style}
            value={value.programme}
            onChange={(e) => change({ ...value, programme: e.target.value, option: '' })}
          >
            <option value="">Select programme</option>
            {programmes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      {dept && (
        <label className={label}>
          Level
          <select
            className={style}
            value={value.level}
            required={required}
            onChange={(e) => change({ ...value, level: e.target.value })}
          >
            <option value="">Select level</option>
            {(dept?.levels ?? ['100L', '200L', '300L', '400L']).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      {dept && options.length > 0 && (
        <label className={label}>
          Option (optional)
          <select
            className={style}
            value={value.option}
            onChange={(e) => change({ ...value, option: e.target.value })}
          >
            <option value="">Choose later</option>
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <small className="block mt-1">You can update this in Profile anytime.</small>
        </label>
      )}
    </>
  );
}
