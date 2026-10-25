import assert from 'node:assert/strict';
import {
  calculateCaExam,
  calculateCgpa,
  calculateRequiredExamScores,
  calculateSemester,
  calculateTargetCgpaFromSummary,
  calculateTargetGpa,
  calculateTargetSemesterPlan,
} from '../src/utils/academic.ts';

const course = (id, units, grade) => ({ id, code: id, title: '', units, grade, score: '' });
const first = calculateSemester([
  course('G.S. 101', 2, 'C'),
  course('G.S. 102', 2, 'A'),
  course('G.S. 105', 2, 'D'),
  course('FRE. 101', 2, 'A'),
  course('SOC. 101', 2, 'A'),
  course('ANTH. 102', 2, 'E'),
  course('ANTH. 303', 3, 'C'),
]);
assert.equal(first.gpa, 3.4);
assert.equal(first.totalUnits, 15);
assert.equal(first.failedCourses.length, 0);

// Confirmed arithmetic-average CGPA checks
assert.equal(
  calculateCgpa([
    { id: 'one', label: 'One', gpa: 4, source: 'calculated' },
    { id: 'two', label: 'Two', gpa: 3.5, source: 'reported' },
  ]).value,
  3.75
);
assert.equal(
  calculateCgpa([
    { id: '100-1', label: '', gpa: 4, source: 'calculated' },
    { id: '100-2', label: '', gpa: 3, source: 'calculated' },
  ]).value,
  3.5
);
assert.equal(
  calculateCgpa([
    { id: 'a', label: '', gpa: 4, source: 'calculated' },
    { id: 'b', label: '', gpa: 3, source: 'calculated' },
    { id: 'c', label: '', gpa: 3.5, source: 'calculated' },
    { id: 'd', label: '', gpa: 4.5, source: 'calculated' },
  ]).value,
  3.75
);
assert.equal(
  calculateCgpa([
    { id: 'a', label: '', gpa: 4, source: 'calculated' },
    { id: 'b', label: '', gpa: 3, source: 'calculated' },
    { id: 'c', label: '', gpa: 3.5, source: 'calculated' },
    { id: 'd', label: '', gpa: 4.5, source: 'calculated' },
    { id: 'e', label: '', gpa: 4, source: 'calculated' },
    { id: 'f', label: '', gpa: 3, source: 'calculated' },
  ]).value.toFixed(2),
  '3.67'
);
assert.equal(
  calculateCgpa([
    { id: 'a', label: '', gpa: 4, source: 'calculated' },
    { id: 'b', label: '', gpa: 3, source: 'calculated' },
    { id: 'c', label: '', gpa: 3.5, source: 'calculated' },
    { id: 'd', label: '', gpa: 4.5, source: 'calculated' },
    { id: 'e', label: '', gpa: 4, source: 'calculated' },
    { id: 'f', label: '', gpa: 3, source: 'calculated' },
    { id: 'g', label: '', gpa: 4.5, source: 'calculated' },
    { id: 'h', label: '', gpa: 4, source: 'calculated' },
  ]).value.toFixed(2),
  '3.81'
);

// Incomplete history check: never fills missing semesters with 0
const partialCgpa = calculateCgpa(
  [
    { id: '1', label: '100L First', gpa: 4.0, source: 'reported' },
    { id: '2', label: '100L Second', gpa: 3.5, source: 'reported' },
    { id: '3', label: '200L First', gpa: 4.5, source: 'reported' },
  ],
  5
);
assert.equal(partialCgpa.value, 4.0);
assert.equal(partialCgpa.missingSemesters, 2);
assert.equal(partialCgpa.isPartialHistory, true);

const failed = calculateSemester([course('F', 3, 'F')]);
assert.equal(failed.failedCourses.length, 1);
assert.equal(calculateCaExam(60, 70).total, 67);

// Target CGPA checks (array & summary forms)
assert.equal(calculateTargetGpa([4, 3], 4, 2).requiredFutureGpa, 4.5);
const summaryTarget = calculateTargetCgpaFromSummary(3.5, 2, 4.0, 1);
assert.equal(summaryTarget.requiredFutureGpa, 5.0);
assert.equal(summaryTarget.achievable, true);

const impossibleTarget = calculateTargetCgpaFromSummary(3.0, 4, 4.5, 1);
assert.equal(impossibleTarget.achievable, false);
assert.equal(impossibleTarget.requiredFutureGpa, 10.5);
assert.equal(impossibleTarget.maxAchievableCgpa, 3.4);

// Target Semester GPA & Course Grade Combination checks
const semPlan = calculateTargetSemesterPlan(
  [
    { id: '1', code: 'CSC 201', units: 3 },
    { id: '2', code: 'MTH 201', units: 3 },
    { id: '3', code: 'GST 201', units: 2 },
  ],
  4.25
);
assert.equal(semPlan.totalUnits, 8);
assert.equal(semPlan.requiredWeightedPoints, 34);
assert.equal(semPlan.achievable, true);
assert.ok(semPlan.projectedGpa !== null && semPlan.projectedGpa >= 4.25);

const incompleteSemPlan = calculateTargetSemesterPlan(
  [
    { id: '1', code: 'CSC 201', units: 3 },
    { id: '2', code: 'MTH 201', units: '' },
  ],
  4.0
);
assert.equal(incompleteSemPlan.hasIncompleteUnits, true);

// Target Course Exam Score checks (30 CA / 70 Exam)
const examTargets = calculateRequiredExamScores(20, 'marks30');
assert.equal(examTargets.valid, true);
const gradeATarget = examTargets.targets.find(t => t.grade === 'A');
assert.equal(gradeATarget.requiredExamOutOf70, 50);
assert.equal(gradeATarget.achievable, true);

const lowCaTargets = calculateRequiredExamScores(0, 'marks30');
assert.equal(lowCaTargets.targets.find(t => t.grade === 'A').requiredExamOutOf70, 70);
assert.equal(lowCaTargets.targets.find(t => t.grade === 'A').achievable, true);

console.log('Academic calculation checks passed.');
