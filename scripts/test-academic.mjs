import assert from 'node:assert/strict';
import { calculateCaExam, calculateCgpa, calculateSemester, calculateTargetGpa } from '../src/utils/academic.ts';

const course = (id, units, grade) => ({ id, code: id, title: '', units, grade, score: '' });
const first = calculateSemester([
  course('G.S. 101', 2, 'C'), course('G.S. 102', 2, 'A'), course('G.S. 105', 2, 'D'),
  course('FRE. 101', 2, 'A'), course('SOC. 101', 2, 'A'), course('ANTH. 102', 2, 'E'), course('ANTH. 303', 3, 'C'),
]);
assert.equal(first.gpa, 3.4);
assert.equal(first.totalUnits, 15);
assert.equal(first.failedCourses.length, 0);
assert.equal(calculateCgpa([{ id: 'one', label: 'One', gpa: 4, source: 'calculated' }, { id: 'two', label: 'Two', gpa: 3.5, source: 'reported' }]).value, 3.75);
assert.equal(calculateCgpa([{ id: '100-1', label: '', gpa: 4, source: 'calculated' }, { id: '100-2', label: '', gpa: 3, source: 'calculated' }]).value, 3.5);
assert.equal(calculateCgpa([{ id: 'a', label: '', gpa: 4, source: 'calculated' }, { id: 'b', label: '', gpa: 3, source: 'calculated' }, { id: 'c', label: '', gpa: 3.5, source: 'calculated' }, { id: 'd', label: '', gpa: 4.5, source: 'calculated' }]).value, 3.75);
assert.equal(calculateCgpa([{ id: 'a', label: '', gpa: 4, source: 'calculated' }, { id: 'b', label: '', gpa: 3, source: 'calculated' }, { id: 'c', label: '', gpa: 3.5, source: 'calculated' }, { id: 'd', label: '', gpa: 4.5, source: 'calculated' }, { id: 'e', label: '', gpa: 4, source: 'calculated' }, { id: 'f', label: '', gpa: 3, source: 'calculated' }]).value.toFixed(2), '3.67');
assert.equal(calculateCgpa([{ id: 'a', label: '', gpa: 4, source: 'calculated' }, { id: 'b', label: '', gpa: 3, source: 'calculated' }, { id: 'c', label: '', gpa: 3.5, source: 'calculated' }, { id: 'd', label: '', gpa: 4.5, source: 'calculated' }, { id: 'e', label: '', gpa: 4, source: 'calculated' }, { id: 'f', label: '', gpa: 3, source: 'calculated' }, { id: 'g', label: '', gpa: 4.5, source: 'calculated' }, { id: 'h', label: '', gpa: 4, source: 'calculated' }]).value.toFixed(2), '3.81');
const failed = calculateSemester([course('F', 3, 'F')]);
assert.equal(failed.failedCourses.length, 1);
assert.equal(calculateCaExam(60, 70).total, 67);
assert.equal(calculateTargetGpa([4, 3], 4, 2).requiredFutureGpa, 4.5);
console.log('Academic calculation checks passed.');
