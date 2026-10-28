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
import {
  canonicalCurriculum,
  getCurriculumCoursesForSelection,
  optionsMatch,
  parseLevelAndSemesterLabel,
} from '../src/data/curriculum.ts';
import {
  buildUnifiedTimetableEvents,
  getHomeUpcomingExamSummary,
  getPersonalizedExams,
  getSampleProTimetableEvents,
  getWeekDaysStrip,
} from '../src/utils/timetable.ts';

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

// Empty course list after deleting last remaining course
const emptySem = calculateSemester([]);
assert.equal(emptySem.gpa, null);
assert.equal(emptySem.totalUnits, 0);
assert.equal(emptySem.failedCourses.length, 0);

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

// Target Course Exam Score checks (30 CA / 70 Exam and 40 CA / 60 Exam)
const examTargets30 = calculateRequiredExamScores(20, 'marks30', 30, 70);
assert.equal(examTargets30.valid, true);
const gradeA30 = examTargets30.targets.find((t) => t.grade === 'A');
assert.equal(gradeA30.requiredExamOutOfMax, 50);
assert.equal(gradeA30.achievable, true);

const examTargets40 = calculateRequiredExamScores(30, 'marks30', 40, 60);
assert.equal(examTargets40.valid, true);
const gradeA40 = examTargets40.targets.find((t) => t.grade === 'A');
assert.equal(gradeA40.requiredExamOutOfMax, 40);
assert.equal(gradeA40.achievable, true);

// Curriculum Data & Separation of Field-Level Unit Uncertainty
assert.ok(canonicalCurriculum.courses.length > 500, 'Should have >500 catalog courses');
assert.ok(
  canonicalCurriculum.courses.some((c) => c.unitsVerified === false),
  'Courses with unverified units must be imported without units rather than rejected'
);

// Option normalization & matching
assert.equal(
  optionsMatch('Option 2: Electrical and Electronics', 'Electrical/Electronics'),
  true
);
assert.equal(
  optionsMatch('Option 1: Mechanical/Metalwork', 'Option 2: Electrical and Electronics'),
  false
);

// Dynamic level & semester course loading
const parsedSelection = parseLevelAndSemesterLabel('400L · Second semester');
assert.equal(parsedSelection.level, '400L');
assert.equal(parsedSelection.semester, 'Second');

const iteCourses = getCurriculumCoursesForSelection({
  departmentName: 'Industrial Technical Education',
  level: '400L',
  semester: 'Second',
  option: 'Electrical/Electronics',
});
assert.ok(
  iteCourses.some((c) => c.code.replace(/\s+/g, '') === 'ITE434'),
  'ITE 434 should be returned for 400L Second Semester Industrial Technical Education'
);

// Timetable Multi-Exam Same-Day & Reschedule/Delete Regression Checks
const baseNow = new Date('2026-10-28T08:15:00+01:00'); // Oct 28, 2026 08:15 AM WAT
const todayIso = '2026-10-28';
const futureIso = '2026-11-04';

const officialSchedule = [
  {
    id: 'exam-it112',
    courseCode: 'IT 112',
    title: 'Introduction to Technical Drawing',
    date: todayIso,
    time: '08:00',
    endTime: '10:00',
    level: '100L',
    semester: 'First',
  },
  {
    id: 'exam-it434',
    courseCode: 'IT 434',
    title: 'Television Engineering',
    date: todayIso,
    time: '09:00',
    // Optional end time omitted intentionally
    level: '400L',
    semester: 'Second',
    programme: '4-year',
    option: 'Option 2: Electrical and Electronics',
  },
  {
    id: 'exam-future',
    courseCode: 'ITE 442',
    title: 'Industrial Training Seminar',
    date: futureIso,
    time: '14:00',
    level: '400L',
    semester: 'Second',
  },
];

const studentProfile = {
  departmentId: 'industrial_technical_education',
  level: '100L',
  programme: '4-year',
  option: 'Electrical/Electronics',
};

// 1. Both IT 112 (8am) and IT 434 (9am) + future exam must be visible in department schedule
const unifiedAll = buildUnifiedTimetableEvents({
  officialExams: officialSchedule,
  profile: studentProfile,
  includeAllLevels: true,
  now: baseNow,
});
assert.equal(unifiedAll.length, 3, 'All 3 exams (2 today + 1 future) must be visible');
assert.equal(unifiedAll[0].courseCode, 'IT 112');
assert.equal(unifiedAll[0].status, 'in_progress');
assert.equal(unifiedAll[1].courseCode, 'IT 434');
assert.equal(unifiedAll[1].status, 'upcoming');
assert.equal(unifiedAll[2].courseCode, 'ITE 442');

// 2. Home summary must report 2 exams today and surface both
const homeSummary = getHomeUpcomingExamSummary(unifiedAll, baseNow);
assert.equal(homeSummary.todayExams.length, 2);
assert.equal(homeSummary.featuredExam.courseCode, 'IT 112');
assert.equal(homeSummary.additionalTodayExams.length, 1);
assert.equal(homeSummary.additionalTodayExams[0].courseCode, 'IT 434');

// 3. Rescheduling IT 434 to 12:00 PM keeps it visible after IT 112 is deleted
const rescheduledSchedule = [
  {
    ...officialSchedule[1],
    time: '12:00',
  },
  officialSchedule[2],
];
const afterDeleteAndReschedule = buildUnifiedTimetableEvents({
  officialExams: rescheduledSchedule,
  profile: studentProfile,
  includeAllLevels: true,
  now: baseNow,
});
assert.equal(afterDeleteAndReschedule.length, 2);
assert.equal(afterDeleteAndReschedule[0].courseCode, 'IT 434');
assert.equal(afterDeleteAndReschedule[0].startTime, '12:00');

// 4. Unified planner merges personal events and student overrides accurately
const unifiedWithPersonal = buildUnifiedTimetableEvents({
  officialExams: officialSchedule,
  personalEvents: [
    {
      id: 'pers-1',
      courseCode: 'STUDY',
      title: 'Evening Past Paper Practice',
      date: todayIso,
      startTime: '18:00',
      endTime: '20:00',
      category: 'study',
      color: 'emerald',
    },
  ],
  examOverrides: {
    'exam-it434': {
      examKey: 'exam-it434',
      courseCode: 'IT 434',
      customTime: '12:00',
      customVenue: 'Engineering Hall 2',
    },
  },
  profile: studentProfile,
  includeAllLevels: true,
  now: baseNow,
});
assert.equal(unifiedWithPersonal.length, 4);
const overriddenIt434 = unifiedWithPersonal.find((e) => e.examKey === 'exam-it434');
assert.equal(overriddenIt434.startTime, '12:00');
assert.equal(overriddenIt434.venue, 'Engineering Hall 2');
assert.equal(overriddenIt434.isOverridden, true);

// 5. Week strip & Sample Pro preview
const strip = getWeekDaysStrip(todayIso, todayIso);
assert.equal(strip.length, 7);
const todayCell = strip.find((d) => d.dateKey === todayIso);
assert.equal(todayCell.isToday, true);

const samplePreview = getSampleProTimetableEvents(baseNow);
assert.ok(samplePreview.length >= 3);
assert.ok(samplePreview.every((ev) => ev.source === 'sample'));

console.log('All academic, curriculum, and timetable tests passed!');
