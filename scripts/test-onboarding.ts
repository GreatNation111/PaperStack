import assert from 'node:assert/strict';
import {
  academicChoices,
  defaultSchool,
  emptyAcademic,
  schoolOf,
} from '../src/app/components/AcademicFields';

const departments = [
  { id: 'General', name: 'General' },
  { id: 'industrial_tech', name: 'Industrial Tech Education' },
  { id: 'other', name: 'Industrial Tech Education', schoolName: 'Second campus' },
  { id: 'design', name: 'Design', schoolName: 'Second campus', options: ['Print', 'Textiles'] },
];
assert.equal(schoolOf(departments[1]), defaultSchool);
const current = { ...emptyAcademic, departmentId: 'industrial_tech' };
const choices = academicChoices(departments, defaultSchool, current);
assert.deepEqual(
  choices.available.map((d) => d.id),
  ['industrial_tech'],
);
assert.ok(choices.options.includes('Electrical and Electronics'));
assert.equal(academicChoices(departments, 'Second campus', current).dept, undefined);
assert.deepEqual(
  academicChoices(departments, 'Second campus', { ...current, departmentId: 'other' }).options,
  [],
);
assert.deepEqual(
  academicChoices(departments, 'Second campus', { ...current, departmentId: 'design' }).options,
  ['Print', 'Textiles'],
);
assert.deepEqual(academicChoices([{ ...departments[1], options: [] }], defaultSchool, current).options, []);
console.log('Academic onboarding choices passed.');
