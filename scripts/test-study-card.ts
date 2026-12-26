import assert from 'node:assert/strict';
import {
  buildCardModel,
  buildStory,
  currentSemester,
  currentStreak,
  dayFromUsage,
  percentileFromScores,
  studyScore,
  type StudyFacts,
} from '../src/lib/studyCard.ts';

const december = new Date('2026-12-12T12:00:00+01:00');
const march = new Date('2026-03-15T12:00:00+01:00');
const january = new Date('2027-01-20T12:00:00+01:00');

const first = currentSemester(december);
assert.equal(first.key, '2026-2027-1');
assert.equal(first.label, 'First semester');
assert.equal(first.startKey, '2026-09-01');
assert.equal(first.endKey, '2027-01-31');

const second = currentSemester(march);
assert.equal(second.key, '2025-2026-2');
assert.equal(second.startKey, '2026-02-01');
assert.equal(second.endKey, '2026-08-31');
assert.equal(currentSemester(january).key, '2026-2027-1');

assert.equal(currentStreak(['2026-12-10', '2026-12-11', '2026-12-12'], '2026-12-12'), 3);
assert.equal(currentStreak(['2026-12-10', '2026-12-11'], '2026-12-12'), 2);
assert.equal(currentStreak(['2026-12-09', '2026-12-11', '2026-12-12'], '2026-12-12'), 2);
assert.equal(currentStreak(['2026-12-01'], '2026-12-12'), 0);
assert.equal(dayFromUsage('uid_2026-12-12', ''), '2026-12-12');
assert.equal(dayFromUsage('uid_other', '2026-12-01'), '2026-12-01');

assert.equal(percentileFromScores(4, 19), null);
assert.equal(percentileFromScores(-1, 64), null);
assert.deepEqual(percentileFromScores(4, 64), { topPercent: 8, cohort: 64 });
assert.equal(studyScore({ papers: 2, downloads: 1, stacky: 1, activeDays: 1, bookmarks: 1 }), 2 * 3 + 2 + 2 + 2 + 1);

function facts(extra: Partial<StudyFacts>): StudyFacts {
  return {
    name: 'Amaka Okonkwo',
    department: 'Computer Science',
    school: 'University of Lagos',
    level: '300L',
    pro: true,
    memberNumber: 142,
    students: 2400,
    semesterLabel: 'First semester',
    papersSemester: 0,
    papersAll: 0,
    downloadsSemester: 0,
    downloadsAll: 0,
    bookmarksSemester: 0,
    bookmarksAll: 0,
    stackySemester: 0,
    stackyAll: 0,
    coursesSemester: 0,
    coursesAll: 0,
    activeDaysSemester: 0,
    streak: 0,
    percentile: null,
    inviteUrl: 'https://paperstack.ng/signup?ref=h7k2m9px',
    inviteCode: 'h7k2m9px',
    photoUrl: null,
    seed: 'amaka',
    ...extra,
  };
}

const heavy = buildCardModel(facts({
  papersSemester: 48,
  stackySemester: 36,
  downloadsSemester: 17,
  bookmarksSemester: 9,
  activeDaysSemester: 41,
  streak: 12,
  percentile: { topPercent: 8, cohort: 64 },
}));
assert.equal(heavy.hero.id, 'papers');
assert.equal(heavy.hero.value, 48);
assert.equal(heavy.hero.kicker, 'THIS SEMESTER');
assert.equal(heavy.memberText, 'No. 0142');
assert.equal(heavy.flex?.text, 'Top 8% of 64 ranked Computer Science members this semester.');
assert.equal(heavy.flex?.text.includes('University of Lagos'), false);
assert.ok(heavy.support.length <= 3);
assert.ok(heavy.support.every((item) => item.id !== 'papers' && item.value > 0));
assert.equal(heavy.level, '300 level');

const light = buildCardModel(facts({
  name: 'Seyi Balogun',
  department: 'Microbiology',
  school: 'University of Benin',
  level: '100L',
  pro: false,
  memberNumber: 86,
  students: 1400,
  papersSemester: 1,
  bookmarksAll: 1,
  activeDaysSemester: 2,
  streak: 1,
  seed: 'seyi',
}));
assert.equal(light.hero.id, 'member');
assert.equal(light.hero.display, '0086');
assert.equal(light.flex?.text, 'Joined in the first 200.');
assert.equal(light.support.some((item) => item.value === 1 && item.id === 'papers'), true);
assert.equal(light.support.some((item) => item.id === 'streak'), false);

const quiet = buildCardModel(facts({
  name: 'Student',
  department: '',
  school: '',
  pro: false,
  memberNumber: null,
  students: null,
  percentile: { topPercent: 5, cohort: 10 },
}));
assert.equal(quiet.hero.id, 'open');
assert.equal(quiet.flex, null);
assert.equal(JSON.stringify(quiet).includes('Top '), false);

const late = buildCardModel(facts({
  percentile: { topPercent: 40, cohort: 80 },
  memberNumber: 900,
  students: 1000,
  pro: false,
}));
assert.equal(late.flex, null);

const story = buildStory(heavy);
assert.equal(story[0].kind, 'intro');
assert.equal(story[story.length - 1].kind, 'card');
assert.ok(story.some((slide) => slide.kind === 'flex' && slide.line.includes('Top 8%')));
assert.equal(story.filter((slide) => slide.kind === 'stat' && slide.value === 0).length, 0);

const proOnly = buildCardModel(facts({
  pro: true,
  memberNumber: null,
  students: 30,
}));
assert.equal(proOnly.flex?.text, "You're on Pro.");

console.log('study card checks passed');
