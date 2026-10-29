import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildSemesterSelectionKey,
  calculateCaExam,
  calculateCgpa,
  calculateRequiredExamScores,
  calculateSemester,
  calculateTargetCgpaFromSummary,
  calculateTargetGpa,
  calculateTargetSemesterPlan,
  getCalculatorDraftStorageKey,
  hasMeaningfulCalculatorDraft,
  parseCalculatorDraft,
  serializeCalculatorDraft,
} from '../src/utils/academic.ts';
import {
  areCourseTitlesSameSubject,
  CANONICAL_DEPARTMENTS,
  canonicalCurriculum,
  getCurriculumCoursesForSelection,
  getDepartmentOptions,
  optionsMatch,
  parseLevelAndSemesterLabel,
  parseOptionAndNotesCell,
  resolveDepartmentSpec,
} from '../src/data/curriculum.ts';
import {
  buildUnifiedTimetableEvents,
  examMatchesStudentProfile,
  getHomeUpcomingExamSummary,
  getPersonalizedExams,
  getSampleProTimetableEvents,
  getWeekDaysStrip,
} from '../src/utils/timetable.ts';
import {
  applyTimetableReconciliationToDepartmentExams,
  extractExamTimetableFromPdfBytes,
  reconcileTimetableImport,
} from '../src/utils/documentImport.ts';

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

// ============================================================================
// SECTION 13: TIMETABLE PERSONALIZATION, PDF IMPORT, RECONCILIATION & DEDUP TESTS
// ============================================================================

// 6. Canonical Department Alias Resolution (Prevents duplicate departments)
assert.equal(resolveDepartmentSpec('Home Economics ED.')?.id, 'home_economics_ed');
assert.equal(
  resolveDepartmentSpec('Home Economics and Hospitality Management Education')?.id,
  'home_economics_ed'
);
assert.equal(resolveDepartmentSpec('Integrated Science ED.')?.id, 'integrated_science_ed');
assert.equal(resolveDepartmentSpec('Integrated Science Education')?.id, 'integrated_science_ed');
assert.equal(resolveDepartmentSpec('Fine and Applied Arts Education')?.id, 'art_ed');
assert.equal(resolveDepartmentSpec('Industrial Technical Education')?.id, 'industrial_tech');

// 7. Canonical Course Identity Consolidation vs Different Subject Distinction
assert.equal(
  areCourseTitlesSameSubject('The Use of English II', 'The use of English II'),
  true,
  'Minor casing differences must consolidate into one canonical course'
);
assert.equal(
  areCourseTitlesSameSubject('Measurement and Evaluation', 'MEASUREMENT AND EVALUATION'),
  true
);
assert.equal(
  areCourseTitlesSameSubject('Introduction to Microeconomics', 'Advanced Quantum Mechanics'),
  false,
  'Genuinely different subjects with the same code must not be blindly merged'
);

// Verify canonicalCurriculum has consolidated shared courses like GSP 102 and EDU 442 into single canonical identities
const gsp102Catalog = canonicalCurriculum.courses.filter((c) => c.code === 'GSP 102');
assert.equal(gsp102Catalog.length, 1, 'GSP 102 should have 1 canonical course identity');
const gsp102Assocs = canonicalCurriculum.associations.filter(
  (a) => a.courseId === gsp102Catalog[0].id
);
assert.ok(
  gsp102Assocs.length >= 5,
  'GSP 102 canonical identity must link to multiple department associations'
);

// 8. Real 26-Page PDF Fixture Extraction (`STE_2026_Exam_Timetable_Checklist_by_Department.pdf`)
const pdfFixturePath =
  'scripts/fixtures/STE_2026_Exam_Timetable_Checklist_by_Department.pdf';
assert.ok(fs.existsSync(pdfFixturePath), 'Real 26-page PDF fixture must exist');

const pdfBytes = new Uint8Array(fs.readFileSync(pdfFixturePath));
const extractedPdfEntries = await extractExamTimetableFromPdfBytes(pdfBytes);

// Page 1 summary: 435 department entries across 10 departments + 47 unassigned entries = 482 total
assert.equal(
  extractedPdfEntries.length,
  482,
  'Must extract all 482 entries from the 26-page STE checklist PDF'
);

const deptCounts = {};
for (const entry of extractedPdfEntries) {
  const key = entry.unassignedDepartment ? 'UNASSIGNED' : entry.departmentId;
  deptCounts[key] = (deptCounts[key] || 0) + 1;
}
assert.deepEqual(
  deptCounts,
  {
    industrial_tech: 47,
    art_ed: 41,
    business_ed: 35,
    computer_ed: 34,
    home_economics_ed: 33,
    biology_ed: 46,
    chemistry: 51,
    physics_ed: 54,
    mathematics: 47,
    integrated_science_ed: 47,
    UNASSIGNED: 47,
  },
  'Per-department and unassigned entry counts must match Page 1 of the official PDF'
);

// Verify multi-option extraction on FAA 484 (8 options) and EDU 322 in Biology Education (2 options)
const faa484 = extractedPdfEntries.find(
  (e) => e.departmentId === 'art_ed' && e.courseCode === 'FAA 484'
);
assert.ok(faa484, 'FAA 484 must be extracted');
assert.equal(faa484.options.length, 8, 'FAA 484 must preserve all 8 options');

const edu322Bio = extractedPdfEntries.find(
  (e) => e.departmentId === 'biology_ed' && e.courseCode === 'EDU 322'
);
assert.ok(edu322Bio, 'EDU 322 in Biology Education must be extracted');
assert.equal(edu322Bio.options.length, 2, 'EDU 322 in Biology Ed must preserve both Option A & Option B');

// Verify unverified units (`?`), source notes (`Listed in 2+ slots`, `Level differs from PDF`), and `CED day (no time printed)`
const bed226 = extractedPdfEntries.find(
  (e) => e.departmentId === 'business_ed' && e.courseCode === 'BED 226'
);
assert.ok(bed226, 'BED 226 must be extracted');
assert.equal(bed226.units, null, 'Question-mark (?) unit must be null rather than fabricated');
assert.equal(bed226.unitsVerified, false, 'Question-mark (?) unit must be marked unitsVerified: false');

const ced341 = extractedPdfEntries.find(
  (e) => e.departmentId === 'industrial_tech' && e.courseCode === 'CED 341'
);
assert.ok(ced341, 'CED 341 must be extracted');
assert.equal(ced341.timeUnspecified, true, 'CED day (no time printed) must set timeUnspecified: true');

const ite442Slots = extractedPdfEntries.filter(
  (e) => e.departmentId === 'industrial_tech' && e.courseCode === 'ITE 442'
);
assert.equal(
  ite442Slots.length,
  2,
  'Legitimate multi-slot exam ITE 442 (Tue 3 Nov & Tue 10 Nov) must not be collapsed'
);
assert.ok(
  ite442Slots.some((s) => s.sourceNotes?.includes('Listed in 2+ slots')),
  'Source note "Listed in 2+ slots" must be preserved'
);

// 9. Student Timetable Personalization: 400L Industrial Technical Education (Electrical & Electronics)
const iteDeptExams = extractedPdfEntries.filter((e) => e.departmentId === 'industrial_tech');
const ite400ElectricalStudent = {
  departmentId: 'industrial_tech',
  level: '400L',
  option: 'Option 2: Electrical and Electronics',
  programme: '4-year',
};

const personalizedIte400Electrical = buildUnifiedTimetableEvents({
  officialExams: iteDeptExams,
  profile: ite400ElectricalStudent,
  includeAllLevels: false,
  includeAllOptions: false,
  now: baseNow,
});

const personalizedCodes = personalizedIte400Electrical.map((ev) => ev.courseCode);
// Must include 400L Electrical/Electronics courses (ITE 442 x2 slots, ITE 436) and 400L General courses (VTE 402, EDU 442, VTE 404)
assert.ok(personalizedCodes.includes('ITE 442'), 'Must include 400L Electrical/Electronics course ITE 442');
assert.ok(personalizedCodes.includes('ITE 436'), 'Must include 400L Electrical/Electronics course ITE 436');
assert.ok(personalizedCodes.includes('VTE 402'), 'Must include 400L department-wide course VTE 402');
assert.ok(personalizedCodes.includes('EDU 442'), 'Must include 400L department-wide course EDU 442');
assert.ok(personalizedCodes.includes('VTE 404'), 'Must include 400L department-wide course VTE 404');
assert.equal(
  personalizedIte400Electrical.filter((ev) => ev.courseCode === 'ITE 442').length,
  2,
  'Both slots of ITE 442 must be preserved on the student schedule'
);

// Must NOT include 100L/200L/300L exams or Option 1 (Building/Woodwork) or Option 3 (Metalwork/Automechanics) exams
assert.ok(
  personalizedIte400Electrical.every((ev) => ev.level === '400L'),
  '400L student must NOT see 100L, 200L, or 300L exams'
);
assert.ok(
  !personalizedCodes.includes('ITE 422') && !personalizedCodes.includes('ITE 426'),
  'Electrical/Electronics student must NOT see Option 1 Building Construction exams (ITE 422, ITE 426)'
);
assert.ok(
  !personalizedCodes.includes('ITE 412') &&
    !personalizedCodes.includes('ITE 414') &&
    !personalizedCodes.includes('ITE 452'),
  'Electrical/Electronics student must NOT see Option 3 Metalwork and Automechanics exams (ITE 412, ITE 414, ITE 452)'
);

// 10. Multi-Level & Multi-Option Exam Matching + Unclassified Preservation
const multiLevelMultiOptionExam = {
  id: 'exam-multi',
  courseCode: 'FAA 484',
  title: 'African Architecture',
  date: '2026-11-09',
  time: '15:00',
  level: '300L',
  levels: ['300L', '400L'],
  options: ['Painting', 'Sculpture', 'Ceramic Design'],
  scope: 'option-specific',
};
assert.equal(
  examMatchesStudentProfile(multiLevelMultiOptionExam, {
    level: '400L',
    option: 'Painting',
  }).matches,
  true,
  'Multi-level + multi-option exam must match 400L Painting student'
);
assert.equal(
  examMatchesStudentProfile(multiLevelMultiOptionExam, {
    level: '200L',
    option: 'Painting',
  }).matches,
  false,
  'Multi-level exam must not match unselected 200L level'
);
assert.equal(
  examMatchesStudentProfile(multiLevelMultiOptionExam, {
    level: '400L',
    option: 'Fashion Design',
  }).matches,
  false,
  'Multi-option exam must not match unselected Fashion Design option'
);

const unclassifiedExam = {
  id: 'exam-unclass',
  courseCode: 'ITE 499',
  title: 'Special Topics',
  date: '2026-11-12',
  time: '09:00',
  level: '400L',
  scope: 'unclassified',
};
const unclassDefault = examMatchesStudentProfile(unclassifiedExam, ite400ElectricalStudent, {
  includeUnclassified: false,
});
assert.equal(
  unclassDefault.matches,
  false,
  'Unclassified exam must NOT be falsely assigned to a student option schedule'
);
assert.equal(unclassDefault.isUnclassified, true);

const unclassReview = examMatchesStudentProfile(unclassifiedExam, ite400ElectricalStudent, {
  includeUnclassified: true,
});
assert.equal(
  unclassReview.matches,
  true,
  'Unclassified exam for same level is preserved in the reviewable unclassified bucket'
);
assert.equal(unclassReview.isUnclassified, true, 'Unclassified exam must be flagged isUnclassified: true');

// 11. Timetable Reconciliation Engine (`reconcileTimetableImport` & `applyTimetableReconciliationToDepartmentExams`)
const existingIteExams = [
  {
    id: 'ex-vte402',
    courseCode: 'VTE 402',
    title: 'Entrepreneurship in Vocational and Technical Education',
    date: '2026-11-05',
    time: '14:00', // Old time (PDF has Morning 9am -> 09:00)
    level: '400L',
    levels: ['400L'],
    options: [],
    scope: 'general',
    venue: 'ETF Hall',
  },
  {
    id: 'ex-edu442',
    courseCode: 'EDU 442',
    title: 'Measurement and Evaluation',
    date: '2026-11-06',
    time: '09:00', // Exact duplicate of PDF (Fri 6 Nov Morning 9am)
    level: '400L',
    levels: ['400L'],
    options: [],
    scope: 'general',
  },
  {
    id: 'ex-custom-preserved',
    courseCode: 'ITE 490',
    title: 'Departmental Workshop Project Defense',
    date: '2026-11-14',
    time: '10:00',
    level: '400L',
    levels: ['400L'],
    options: [],
    scope: 'general',
  },
];

const incomingSample = [
  ...iteDeptExams.filter((e) => e.level === '400L'),
  ...extractedPdfEntries.filter((e) => e.unassignedDepartment).slice(0, 3),
];

const reconReport = reconcileTimetableImport({
  incomingEntries: incomingSample,
  existingExamsByDept: { industrial_tech: existingIteExams },
  defaultDepartmentId: 'industrial_tech',
});

assert.equal(reconReport.summary.exactDuplicateCount, 1, 'EDU 442 must be detected as exact_duplicate');
assert.equal(reconReport.summary.scheduleChangeCount, 1, 'VTE 402 (09:00 -> 13:30) must be detected as schedule_change');
assert.equal(reconReport.summary.unassignedCount, 3, 'Unassigned PDF rows must be classified as unassigned');
assert.ok(reconReport.summary.multiSlotCount >= 6, 'Multi-slot ITE 412, ITE 422, ITE 442 rows must be classified as multi_slot');

const appliedIte = applyTimetableReconciliationToDepartmentExams(
  existingIteExams,
  reconReport.items.filter((i) => i.targetDepartmentId === 'industrial_tech'),
  'batch_test_1'
);

// Existing exam not in import (`ITE 490`) must be preserved!
assert.ok(
  appliedIte.exams.some((e) => e.courseCode === 'ITE 490'),
  'Existing exams not present in import must never be deleted'
);
// Updated exam (`VTE 402`) must have new time `09:00` while preserving its existing venue `ETF Hall`
const updatedVte402 = appliedIte.exams.find((e) => e.courseCode === 'VTE 402');
assert.equal(updatedVte402.time, '09:00');
assert.equal(updatedVte402.venue, 'ETF Hall');
// Exact duplicate (`EDU 442`) must not be duplicated
assert.equal(
  appliedIte.exams.filter((e) => e.courseCode === 'EDU 442').length,
  1,
  'Exact duplicate EDU 442 must be skipped without creating a duplicate'
);

// 12. Official Timetable Update vs Student Personal Override Conflict Detection
const officialUpdatedExams = [
  {
    id: 'exam-vte402',
    courseCode: 'VTE 402',
    title: 'Entrepreneurship in VTE',
    date: '2026-11-05',
    time: '13:30', // Admin updated official time from 09:00 to 13:30
    level: '400L',
    scope: 'general',
  },
];
const eventsWithConflict = buildUnifiedTimetableEvents({
  officialExams: officialUpdatedExams,
  examOverrides: {
    'exam-vte402': {
      examKey: 'exam-vte402',
      courseCode: 'VTE 402',
      customDate: '2026-11-05',
      customTime: '11:00',
      baseOfficialDate: '2026-11-05',
      baseOfficialTime: '09:00', // Student customized when official time was 09:00
    },
  },
  profile: ite400ElectricalStudent,
  includeAllLevels: false,
  includeAllOptions: false,
  now: baseNow,
});
assert.equal(eventsWithConflict.length, 1);
assert.equal(eventsWithConflict[0].startTime, '11:00', 'Student customization must be preserved');
assert.equal(
  eventsWithConflict[0].hasOfficialConflict,
  true,
  'Must flag hasOfficialConflict when official schedule changed after student customization'
);
assert.ok(
  eventsWithConflict[0].officialChangeSummary?.includes('1:30 PM'),
  'Conflict summary must inform the student of the new official time (1:30 PM)'
);

// ============================================================================
// SECTION 14: GPA CALCULATOR COURSE LOADING ACROSS ALL LEVELS & SEMESTERS
// ============================================================================

// Simulate an Industrial Technical Education student whose profile option is "Option 2: Electrical and Electronics"
const iteElectricalQueryBase = {
  departmentIdOrName: 'industrial_tech',
  programme: '4-year',
  option: 'Option 2: Electrical and Electronics',
  // Simulate Firestore `courses` collection containing consolidated `curr_...` courses across levels & options
  savedCourses: [
    {
      id: 'curr_ite_222',
      code: 'ITE 222',
      title: 'Building Construction Technology II',
      departmentId: 'industrial_tech',
      departmentIds: ['industrial_tech'],
      level: '200L',
      levels: ['200L'],
      semester: 'Second',
      semesters: ['Second'],
      options: ['Option 1: Building Construction and Woodwork'],
      units: 2,
      unitsVerified: true,
      source: 'curriculum_seed',
    },
    {
      id: 'curr_ite_212',
      code: 'ITE 212',
      title: 'Automechanics Technology I',
      departmentId: 'industrial_tech',
      departmentIds: ['industrial_tech'],
      level: '200L',
      levels: ['200L'],
      semester: 'Second',
      semesters: ['Second'],
      options: ['Option 3: Metalwork and Automechanics'],
      units: 2,
      unitsVerified: true,
      source: 'curriculum_seed',
    },
  ],
};

// 14.1: 100 Level First Semester -> shared foundational courses must load even when student's option is Electrical/Electronics
const ite100First = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '100L',
  semester: 'First',
});
assert.ok(
  ite100First.length >= 9,
  `100L First Semester ITE must load shared foundational courses (got ${ite100First.length})`
);
const ite100FirstCodes = new Set(ite100First.map((c) => c.code));
for (const expectedCode of ['VTE 101', 'ITE 111', 'ITE 121', 'ITE 141', 'MTH 111', 'GSP 101']) {
  assert.ok(
    ite100FirstCodes.has(expectedCode),
    `100L First Semester ITE must include shared foundational course ${expectedCode}`
  );
}
assert.ok(ite100First.every((c) => Boolean(c.id && c.key)), 'Each course match must provide both id and key');

// 14.2: 100 Level Second Semester -> shared foundational courses must load
const ite100Second = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '100L',
  semester: 'Second',
});
assert.ok(
  ite100Second.length >= 9,
  `100L Second Semester ITE must load shared foundational courses (got ${ite100Second.length})`
);
const ite100SecondCodes = new Set(ite100Second.map((c) => c.code));
for (const expectedCode of ['ITE 102', 'ITE 104', 'ITE 112', 'ITE 124', 'ITE 144', 'GSP 102']) {
  assert.ok(
    ite100SecondCodes.has(expectedCode),
    `100L Second Semester ITE must include shared foundational course ${expectedCode}`
  );
}

// 14.3: 200 Level First & Second Semester -> shared + Electrical/Electronics option courses load; Option 1 & Option 3 excluded
const ite200First = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '200L',
  semester: 'First',
});
assert.ok(ite200First.length >= 10, `200L First Semester ITE must load shared courses (got ${ite200First.length})`);

const ite200Second = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '200L',
  semester: 'Second',
});
const ite200SecondCodes = new Set(ite200Second.map((c) => c.code));
for (const expectedCode of ['ITE 202', 'ITE 204', 'STA 132', 'ITE 232', 'ITE 234', 'ITE 236', 'ITE 244']) {
  assert.ok(
    ite200SecondCodes.has(expectedCode),
    `200L Second Semester ITE (Electrical/Electronics) must include ${expectedCode}`
  );
}
for (const excludedCode of ['ITE 222', 'ITE 226', 'ITE 262', 'ITE 264', 'ITE 212', 'ITE 214', 'ITE 252', 'ITE 254', 'ITE 256']) {
  assert.ok(
    !ite200SecondCodes.has(excludedCode),
    `200L Second Semester ITE (Electrical/Electronics) must exclude other option course ${excludedCode}`
  );
}

// 14.4: 300 Level First & Second Semester -> shared + Electrical/Electronics option courses load (including 300L Second fallback)
const ite300First = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '300L',
  semester: 'First',
});
const ite300FirstCodes = new Set(ite300First.map((c) => c.code));
for (const expectedCode of ['VTE 301', 'ITE 301', 'ITE 303', 'ITE 305', 'ITE 307', 'ITE 331', 'ITE 333', 'ITE 335', 'ITE 341']) {
  assert.ok(
    ite300FirstCodes.has(expectedCode),
    `300L First Semester ITE (Electrical/Electronics) must include ${expectedCode}`
  );
}
for (const excludedCode of ['ITE 321', 'ITE 323', 'ITE 325', 'ITE 361', 'ITE 311', 'ITE 313', 'ITE 351', 'ITE 353', 'ITE 355']) {
  assert.ok(
    !ite300FirstCodes.has(excludedCode),
    `300L First Semester ITE (Electrical/Electronics) must exclude other option course ${excludedCode}`
  );
}

const ite300Second = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '300L',
  semester: 'Second',
});
assert.ok(
  ite300Second.length >= 5,
  `300L Second Semester ITE must load department-wide courses even for 4-year profile (got ${ite300Second.length})`
);
const ite300SecondCodes = new Set(ite300Second.map((c) => c.code));
for (const expectedCode of ['VTE 302', 'ITE 302', 'ITE 306', 'ITE 308', 'EDU 321']) {
  assert.ok(ite300SecondCodes.has(expectedCode), `300L Second Semester ITE must include ${expectedCode}`);
}

// 14.5: 400 Level First & Second Semester -> shared + Electrical/Electronics option courses load; Option 1 & Option 3 excluded
const ite400First = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '400L',
  semester: 'First',
});
const ite400FirstCodes = new Set(ite400First.map((c) => c.code));
for (const expectedCode of ['VTE 401', 'ITE 401', 'ITE 403', 'ITE 407', 'ITE 409', 'ITE 485', 'ITE 435', 'ITE 437']) {
  assert.ok(
    ite400FirstCodes.has(expectedCode),
    `400L First Semester ITE (Electrical/Electronics) must include ${expectedCode}`
  );
}
for (const excludedCode of ['ITE 425', 'ITE 461', 'ITE 413', 'ITE 451']) {
  assert.ok(
    !ite400FirstCodes.has(excludedCode),
    `400L First Semester ITE (Electrical/Electronics) must exclude ${excludedCode}`
  );
}

const ite400Second = getCurriculumCoursesForSelection({
  ...iteElectricalQueryBase,
  level: '400L',
  semester: 'Second',
});
const ite400SecondCodes = new Set(ite400Second.map((c) => c.code));
for (const expectedCode of ['VTE 402', 'VTE 404', 'ITE 490', 'EDU 442', 'ITE 434', 'ITE 436', 'ITE 442']) {
  assert.ok(
    ite400SecondCodes.has(expectedCode),
    `400L Second Semester ITE (Electrical/Electronics) must include ${expectedCode}`
  );
}
for (const excludedCode of ['ITE 422', 'ITE 424', 'ITE 426', 'ITE 412', 'ITE 414', 'ITE 452', 'ITE 454']) {
  assert.ok(
    !ite400SecondCodes.has(excludedCode),
    `400L Second Semester ITE (Electrical/Electronics) must exclude ${excludedCode}`
  );
}

// 14.6: Verify ALL 10 canonical departments load non-empty courses across 100L–400L First & Second semesters
for (const dept of CANONICAL_DEPARTMENTS) {
  const { options } = getDepartmentOptions(dept.id);
  const sampleOption = options[0] || undefined;
  for (const lvl of ['100L', '200L', '300L', '400L']) {
    for (const sem of ['First', 'Second']) {
      const loaded = getCurriculumCoursesForSelection({
        departmentIdOrName: dept.id,
        programme: '4-year',
        option: sampleOption,
        level: lvl,
        semester: sem,
      });
      assert.ok(
        loaded.length > 0,
        `Department ${dept.id} (${dept.name}) at ${lvl} ${sem} semester must load courses (got ${loaded.length})`
      );
    }
  }
}

// 14.7: Verify an actually empty selection (500L where no courses exist) returns [] cleanly without guessing
const empty500Selection = getCurriculumCoursesForSelection({
  departmentIdOrName: 'industrial_tech',
  level: '500L',
  semester: 'First',
  option: 'Option 2: Electrical and Electronics',
});
assert.equal(empty500Selection.length, 0, 'Genuinely empty 500L selection must return [] without guessing');

// ============================================================================
// SECTION 15: GPA CALCULATOR DRAFT PERSISTENCE ACROSS PAGE REFRESHES
// ============================================================================

const userAKey = getCalculatorDraftStorageKey('user_abc_123');
const userBKey = getCalculatorDraftStorageKey('user_xyz_789');
const guestKey = getCalculatorDraftStorageKey(null);
assert.notEqual(userAKey, userBKey, 'Draft storage keys must be account-scoped');
assert.notEqual(userAKey, guestKey, 'Authenticated user key must be distinct from guest key');

const sel100First = buildSemesterSelectionKey('industrial_tech', 'Option 2: Electrical and Electronics', '100L · First semester');
const sel200Second = buildSemesterSelectionKey('industrial_tech', 'Option 2: Electrical and Electronics', '200L · Second semester');
assert.notEqual(sel100First, sel200Second, 'Selection keys for different levels/semesters must be isolated');

const sampleDraftInput = {
  view: 'semester',
  semesterRows: [
    { id: 'sem-1', label: '100L · First semester', gpaInput: '4.25', source: 'calculated' },
    { id: 'sem-2', label: '100L · Second semester', gpaInput: '3.90', source: 'reported' },
    { id: 'sem-3', label: '200L · First semester', gpaInput: '4.40', source: 'reported' },
  ],
  expectedSemestersInput: '4',
  showCourseGpaTool: true,
  label: '200L · Second semester',
  courses: [
    { id: 'catalog-ite232-0', code: 'ITE 232', title: 'Principles of Electricity II', units: 2, unitsVerified: true, grade: 'A', score: 78 },
    { id: 'custom-1', code: 'ITE 299', title: 'Workshop Practice', units: 3, unitsVerified: true, grade: 'B', score: 65 },
  ],
  coursesBySelection: {
    [sel100First]: [
      { id: 'catalog-vte101-0', code: 'VTE 101', title: 'Foundations of VTE', units: 2, unitsVerified: true, grade: 'A', score: 80 },
    ],
    [sel200Second]: [
      { id: 'catalog-ite232-0', code: 'ITE 232', title: 'Principles of Electricity II', units: 2, unitsVerified: true, grade: 'A', score: 78 },
      { id: 'custom-1', code: 'ITE 299', title: 'Workshop Practice', units: 3, unitsVerified: true, grade: 'B', score: 65 },
    ],
  },
  plannerCurrentCgpa: '4.18',
  plannerCompletedSemesters: '3',
  plannerHasCustomSummary: true,
  target: '4.50',
  futureSemesters: '3',
  targetSemesterGpaInput: '4.60',
  planSemesterLabel: '200L · Second semester',
  plannedCourses: [{ id: 'plan-1', code: 'ITE 232', units: 2, unitsVerified: true }],
  plannedCoursesBySelection: {},
  caScoreForTarget: '24',
  caInputMode: 'marks30',
  assessmentScheme: '30_70',
  customCaWeight: '30',
};

const serializedDraft = serializeCalculatorDraft(sampleDraftInput, 'user_abc_123');
const restoredForUserA = parseCalculatorDraft(serializedDraft, 'user_abc_123');
assert.ok(restoredForUserA, 'Valid draft for User A must parse cleanly');
assert.equal(hasMeaningfulCalculatorDraft(restoredForUserA), true, 'Draft with entered GPAs and grades must be detected as meaningful');
assert.equal(restoredForUserA.semesterRows.length, 3);
assert.equal(restoredForUserA.semesterRows[0].gpaInput, '4.25');
assert.equal(restoredForUserA.label, '200L · Second semester');
assert.equal(restoredForUserA.courses.length, 2);
assert.equal(restoredForUserA.courses[1].code, 'ITE 299');
assert.equal(restoredForUserA.courses[1].grade, 'B');
assert.equal(restoredForUserA.coursesBySelection[sel100First].length, 1);
assert.equal(restoredForUserA.coursesBySelection[sel100First][0].code, 'VTE 101');
assert.equal(restoredForUserA.coursesBySelection[sel200Second].length, 2);

// Verify User B cannot restore User A's draft
const restoredForUserB = parseCalculatorDraft(serializedDraft, 'user_xyz_789');
assert.equal(restoredForUserB, null, 'User A draft must never be restored for User B');

// Verify malformed / outdated drafts are handled gracefully without throwing
assert.equal(parseCalculatorDraft('{bad json', 'user_abc_123'), null);
assert.equal(parseCalculatorDraft(JSON.stringify({ version: 1, ownerId: 'user_abc_123' }), 'user_abc_123'), null);
assert.equal(parseCalculatorDraft(null, 'user_abc_123'), null);

// 16. PDF.js Worker Configuration & Uncertain Record Safeguards
const pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.mjs');
// Simulate a fresh browser session where GlobalWorkerOptions.workerSrc has not been initialized yet
pdfjsModule.GlobalWorkerOptions.workerSrc = '';
const uploadedArtifactPdfPath =
  'C:/Users/Great Nation/.gemini/antigravity/brain/d83d5320-3387-4e06-b65b-631c5c7efb11/.user_uploaded/media_1793205731520_b064f8f4.pdf';
const targetPdfPath = fs.existsSync(uploadedArtifactPdfPath)
  ? uploadedArtifactPdfPath
  : pdfFixturePath;
const targetPdfBytes = new Uint8Array(fs.readFileSync(targetPdfPath));
const reExtractedEntries = await extractExamTimetableFromPdfBytes(targetPdfBytes);
assert.ok(
  typeof pdfjsModule.GlobalWorkerOptions.workerSrc === 'string' &&
    pdfjsModule.GlobalWorkerOptions.workerSrc.length > 0,
  'extractExamTimetableFromPdfBytes must configure GlobalWorkerOptions.workerSrc before calling getDocument'
);
assert.equal(
  reExtractedEntries.length,
  482,
  'Claude-generated PDF must extract all 482 entries without GlobalWorkerOptions.workerSrc error'
);

// Verify records with unparseable / missing dates in generic text/PDF are flagged and default to 'skip'
const { parseTimetableText } = await import('../src/utils/documentImport.ts');
const uncertainEntries = parseTimetableText('ITE 488 Special Topics in Electronics', 'industrial_tech');
assert.equal(uncertainEntries.length, 1);
assert.equal(
  uncertainEntries[0].dateUnspecified,
  true,
  'Line without an explicit date must be flagged dateUnspecified: true'
);
const uncertainReconciled = reconcileTimetableImport({
  incomingEntries: uncertainEntries,
  existingExamsByDept: { industrial_tech: existingIteExams },
  defaultDepartmentId: 'industrial_tech',
});
assert.equal(uncertainReconciled.items[0].status, 'ambiguous');
assert.equal(
  uncertainReconciled.items[0].selectedAction,
  'skip',
  'Records with unverified dates must default to skip rather than auto-publishing'
);
assert.ok(
  uncertainReconciled.items[0].warnings.some((w) =>
    w.toLowerCase().includes('exam date could not be reliably extracted')
  ),
  'Missing date warning must be surfaced to the admin'
);

console.log('All academic, curriculum, and timetable tests passed!');
