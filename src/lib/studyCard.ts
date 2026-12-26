/**
 * Study Card numbers. Every figure comes from a real count.
 * Semester windows follow a Lagos calendar: first semester is September–January,
 * second semester is February–August.
 */

export interface SemesterWindow {
  key: string;
  label: string;
  startKey: string;
  endKey: string;
}

export interface StudyCounts {
  papersSemester: number;
  papersAll: number;
  downloadsSemester: number;
  downloadsAll: number;
  bookmarksSemester: number;
  bookmarksAll: number;
  stackySemester: number;
  stackyAll: number;
  coursesSemester: number;
  coursesAll: number;
  activeDaysSemester: number;
  streak: number;
}

export interface StudyFacts extends StudyCounts {
  name: string;
  department: string;
  school: string;
  level: string;
  pro: boolean;
  memberNumber: number | null;
  students: number | null;
  semesterLabel: string;
  percentile: { topPercent: number; cohort: number } | null;
  inviteUrl: string;
  inviteCode: string;
  photoUrl: string | null;
  seed: string;
}

export interface CardStat {
  id: string;
  value: number;
  display: string;
  kicker: string;
  label: string;
  line: string;
  digits: number;
  numeric: boolean;
}

export interface FlexLine {
  text: string;
  value: number | null;
  suffix: string;
  caption: string;
}

export interface StudyCardModel {
  name: string;
  firstName: string;
  nameLines: string[];
  department: string;
  school: string;
  level: string;
  pro: boolean;
  memberText: string;
  hero: CardStat;
  support: CardStat[];
  flex: FlexLine | null;
  semesterLabel: string;
  inviteUrl: string;
  inviteCode: string;
  inviteHost: string;
  photoUrl: string | null;
  seed: string;
}

export interface StorySlide {
  id: string;
  kind: 'intro' | 'stat' | 'flex' | 'card';
  kicker: string;
  value: number | null;
  digits: number;
  suffix: string;
  line: string;
  numeric: boolean;
}

export const MIN_PERCENTILE_COHORT = 20;

export function lagosDayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function shiftDayKey(key: string, delta: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentSemester(now = new Date()): SemesterWindow {
  const key = lagosDayKey(now);
  const [year, month] = key.split('-').map(Number);
  if (month >= 9) {
    return {
      key: `${year}-${year + 1}-1`,
      label: 'First semester',
      startKey: `${year}-09-01`,
      endKey: `${year + 1}-01-31`,
    };
  }
  if (month === 1) {
    return {
      key: `${year - 1}-${year}-1`,
      label: 'First semester',
      startKey: `${year - 1}-09-01`,
      endKey: `${year}-01-31`,
    };
  }
  return {
    key: `${year - 1}-${year}-2`,
    label: 'Second semester',
    startKey: `${year}-02-01`,
    endKey: `${year}-08-31`,
  };
}

export function inSemester(dayKey: string, semester: SemesterWindow): boolean {
  return dayKey >= semester.startKey && dayKey <= semester.endKey;
}

export function currentStreak(dayKeys: readonly string[], todayKey: string): number {
  const days = new Set(dayKeys);
  let cursor = days.has(todayKey) ? todayKey : shiftDayKey(todayKey, -1);
  if (!days.has(cursor)) return 0;
  let streak = 0;
  while (days.has(cursor) && streak < 400) {
    streak += 1;
    cursor = shiftDayKey(cursor, -1);
  }
  return streak;
}

/** Ranking key only. It is never printed on the card. */
export function studyScore(parts: {
  papers: number;
  downloads: number;
  stacky: number;
  activeDays: number;
  bookmarks: number;
}): number {
  const n = (value: number) => Math.max(0, Math.round(Number(value) || 0));
  return n(parts.papers) * 3 + n(parts.downloads) * 2 + n(parts.stacky) * 2 + n(parts.activeDays) * 2 + n(parts.bookmarks);
}

export function percentileFromScores(
  higher: number,
  cohort: number,
): { topPercent: number; cohort: number } | null {
  if (!Number.isFinite(cohort) || cohort < MIN_PERCENTILE_COHORT) return null;
  if (!Number.isFinite(higher) || higher < 0 || higher > cohort) return null;
  const rank = Math.floor(higher) + 1;
  if (rank > cohort) return null;
  return {
    topPercent: Math.max(1, Math.ceil((rank / cohort) * 100)),
    cohort: Math.floor(cohort),
  };
}

export function dayFromUsage(id: string, dayField: unknown): string {
  if (typeof dayField === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayField)) return dayField;
  const tail = id.slice(-10);
  return /^\d{4}-\d{2}-\d{2}$/.test(tail) ? tail : '';
}

export function displayDepartment(value: string): string {
  const clean = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || clean.toLowerCase() === 'general') return '';
  if (/[a-z]/.test(clean) && /[A-Z]/.test(clean)) return clean;
  return clean.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function displayLevel(value: string): string {
  const match = value.trim().match(/^(\d{3})\s*L?$/i);
  if (match) return `${match[1]} level`;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 24 ? trimmed : '';
}

export function paddedMember(memberNumber: number): string {
  if (memberNumber < 10000) return String(memberNumber).padStart(4, '0');
  return String(memberNumber);
}

export function memberText(memberNumber: number | null): string {
  if (!memberNumber || memberNumber < 1) return '';
  return `No. ${paddedMember(memberNumber)}`;
}

export function cardNameLines(name: string): string[] {
  const clean = name.trim() || 'Student';
  const parts = clean.split(/\s+/);
  if (parts.length <= 2) return parts;
  return [parts[0], parts.slice(1).join(' ')];
}

export function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] || '';
  if (!first || first.toLowerCase() === 'student') return 'Hey';
  return first;
}

export function inviteHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'paperstack.ng';
  }
}

function whole(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

function plural(value: number, one: string, many: string): string {
  return value === 1 ? one : many;
}

interface Candidate extends CardStat {
  score: number;
}

function candidate(input: Candidate): Candidate {
  return input;
}

function collect(facts: StudyFacts): Candidate[] {
  const items: Candidate[] = [];
  const papers = facts.papersSemester > 0
    ? { value: whole(facts.papersSemester), semester: true }
    : facts.papersAll > 0
      ? { value: whole(facts.papersAll), semester: false }
      : null;
  if (papers) {
    items.push(candidate({
      id: 'papers',
      value: papers.value,
      display: String(papers.value),
      kicker: papers.semester ? 'THIS SEMESTER' : 'SO FAR',
      label: plural(papers.value, 'Paper opened', 'Papers opened'),
      line: papers.semester
        ? 'Past questions you opened this semester.'
        : 'Past questions you have opened.',
      digits: 0,
      numeric: true,
      score: papers.value * 4,
    }));
  }

  const stacky = facts.stackySemester > 0
    ? { value: whole(facts.stackySemester), semester: true }
    : facts.stackyAll > 0
      ? { value: whole(facts.stackyAll), semester: false }
      : null;
  if (stacky) {
    items.push(candidate({
      id: 'stacky',
      value: stacky.value,
      display: String(stacky.value),
      kicker: stacky.semester ? 'THIS SEMESTER' : 'SO FAR',
      label: plural(stacky.value, 'Question with Stacky', 'Questions with Stacky'),
      line: 'Questions Stacky worked through with you.',
      digits: 0,
      numeric: true,
      score: stacky.value * 3.2,
    }));
  }

  const streak = whole(facts.streak);
  if (streak >= 3) {
    items.push(candidate({
      id: 'streak',
      value: streak,
      display: String(streak),
      kicker: 'IN A ROW',
      label: 'Day streak',
      line: 'Days in a row. You kept coming back.',
      digits: 0,
      numeric: true,
      score: streak * 5.5,
    }));
  }

  const days = whole(facts.activeDaysSemester);
  if (days >= 2) {
    items.push(candidate({
      id: 'days',
      value: days,
      display: String(days),
      kicker: 'THIS SEMESTER',
      label: plural(days, 'Day in', 'Days in'),
      line: 'Days you showed up on PaperStack.',
      digits: 0,
      numeric: true,
      score: days * 2.2,
    }));
  }

  const downloads = facts.downloadsSemester > 0
    ? { value: whole(facts.downloadsSemester), semester: true }
    : facts.downloadsAll > 0
      ? { value: whole(facts.downloadsAll), semester: false }
      : null;
  if (downloads) {
    items.push(candidate({
      id: 'downloads',
      value: downloads.value,
      display: String(downloads.value),
      kicker: downloads.semester ? 'THIS SEMESTER' : 'SO FAR',
      label: plural(downloads.value, 'Paper saved offline', 'Papers saved offline'),
      line: 'Papers saved for when the light goes.',
      digits: 0,
      numeric: true,
      score: downloads.value * 3,
    }));
  }

  const saved = facts.bookmarksSemester > 0
    ? { value: whole(facts.bookmarksSemester), semester: true }
    : facts.bookmarksAll > 0
      ? { value: whole(facts.bookmarksAll), semester: false }
      : null;
  if (saved) {
    items.push(candidate({
      id: 'saved',
      value: saved.value,
      display: String(saved.value),
      kicker: saved.semester ? 'THIS SEMESTER' : 'SO FAR',
      label: plural(saved.value, 'Course saved', 'Courses saved'),
      line: 'Courses you kept close.',
      digits: 0,
      numeric: true,
      score: saved.value * 2.3,
    }));
  }

  const courses = facts.coursesSemester > 0
    ? { value: whole(facts.coursesSemester), semester: true }
    : facts.coursesAll > 0
      ? { value: whole(facts.coursesAll), semester: false }
      : null;
  if (courses) {
    items.push(candidate({
      id: 'courses',
      value: courses.value,
      display: String(courses.value),
      kicker: courses.semester ? 'THIS SEMESTER' : 'SO FAR',
      label: plural(courses.value, 'Course opened', 'Courses opened'),
      line: 'Courses you opened.',
      digits: 0,
      numeric: true,
      score: courses.value * 2,
    }));
  }

  items.sort((a, b) => b.score - a.score || b.value - a.value);
  return items;
}

function impressive(item: Candidate): boolean {
  if (item.id === 'papers' || item.id === 'stacky') return item.value >= 3;
  if (item.id === 'streak') return item.value >= 3;
  if (item.id === 'days') return item.value >= 4;
  if (item.id === 'downloads' || item.id === 'saved' || item.id === 'courses') return item.value >= 2;
  return false;
}

function memberStat(memberNumber: number): Candidate {
  return {
    id: 'member',
    value: memberNumber,
    display: paddedMember(memberNumber),
    kicker: 'MEMBER',
    label: 'On PaperStack',
    line: 'Your number, from the day you joined.',
    digits: memberNumber < 10000 ? 4 : 0,
    numeric: true,
    score: 0,
  };
}

function openStat(semesterLabel: string): CardStat {
  return {
    id: 'open',
    value: 0,
    display: semesterLabel,
    kicker: 'STUDY CARD',
    label: 'Your semester is open',
    line: 'Your semester is open.',
    digits: 0,
    numeric: false,
  };
}

function pickFlex(facts: StudyFacts, heroId: string): FlexLine | null {
  const department = facts.department.trim();
  const percentile = facts.percentile;
  if (
    percentile
    && percentile.cohort >= MIN_PERCENTILE_COHORT
    && percentile.topPercent >= 1
    && percentile.topPercent <= 25
    && department
  ) {
    const text = `Top ${percentile.topPercent}% of ${percentile.cohort} ranked ${department} members this semester.`;
    return { text, value: percentile.topPercent, suffix: '%', caption: text };
  }

  const member = facts.memberNumber;
  const students = facts.students;
  if (member && students && member >= 1 && member <= students) {
    if (students >= 150 && member <= 50) {
      return { text: 'Joined in the first 50.', value: 50, suffix: '', caption: 'You joined in the first 50.' };
    }
    if (students >= 400 && member <= 200) {
      return { text: 'Joined in the first 200.', value: 200, suffix: '', caption: 'You joined in the first 200.' };
    }
    const earlier = Math.floor((1 - member / students) * 100);
    if (students >= 40 && earlier >= 85) {
      const text = `Earlier than ${earlier}% of students to join.`;
      return { text, value: earlier, suffix: '%', caption: text };
    }
  }

  if (whole(facts.streak) >= 7 && heroId !== 'streak') {
    const streak = whole(facts.streak);
    return { text: `${streak} days in a row.`, value: streak, suffix: '', caption: 'You kept coming back.' };
  }
  if (facts.pro) {
    return { text: "You're on Pro.", value: null, suffix: '', caption: "You're on Pro." };
  }
  return null;
}

export function buildCardModel(facts: StudyFacts): StudyCardModel {
  const name = facts.name.trim() || 'Student';
  const ranked = collect(facts);
  const best = ranked[0];
  const member = facts.memberNumber && facts.memberNumber >= 1 ? Math.round(facts.memberNumber) : null;
  let hero: CardStat;
  if (best && impressive(best)) hero = best;
  else if (member) hero = memberStat(member);
  else if (best) hero = best;
  else hero = openStat(facts.semesterLabel);

  const floor = hero.id === 'member' || hero.id === 'open' ? 1 : 2;
  let support = ranked.filter((item) => item.id !== hero.id && item.value >= floor);
  const streakValue = hero.id === 'streak'
    ? hero.value
    : support.find((item) => item.id === 'streak')?.value || 0;
  if (streakValue) {
    support = support.filter((item) => item.id !== 'days' || item.value > streakValue + 1);
  }
  const flex = pickFlex(facts, hero.id);
  const inviteUrl = facts.inviteUrl || 'https://paperstack.ng';
  const supportStats: CardStat[] = support.slice(0, 3).map((item) => ({
    id: item.id,
    value: item.value,
    display: item.display,
    kicker: item.kicker,
    label: item.label,
    line: item.line,
    digits: item.digits,
    numeric: item.numeric,
  }));

  return {
    name,
    firstName: firstNameOf(name),
    nameLines: cardNameLines(name),
    department: facts.department.trim(),
    school: facts.school.trim(),
    level: displayLevel(facts.level),
    pro: facts.pro,
    memberText: memberText(member),
    hero,
    support: supportStats,
    flex,
    semesterLabel: facts.semesterLabel,
    inviteUrl,
    inviteCode: facts.inviteCode.trim(),
    inviteHost: inviteHost(inviteUrl),
    photoUrl: facts.photoUrl,
    seed: facts.seed || name,
  };
}

export function buildStory(model: StudyCardModel): StorySlide[] {
  const slides: StorySlide[] = [
    {
      id: 'intro',
      kind: 'intro',
      kicker: 'SEMESTER WRAPPED',
      value: null,
      digits: 0,
      suffix: '',
      line: `${model.semesterLabel}. Here is yours.`,
      numeric: false,
    },
  ];
  if (model.hero.numeric) {
    slides.push({
      id: 'hero',
      kind: 'stat',
      kicker: model.hero.kicker,
      value: model.hero.value,
      digits: model.hero.digits,
      suffix: '',
      line: model.hero.line,
      numeric: true,
    });
  }
  const second = model.support.find((item) => item.value >= 3);
  if (second) {
    slides.push({
      id: `support-${second.id}`,
      kind: 'stat',
      kicker: second.kicker,
      value: second.value,
      digits: second.digits,
      suffix: '',
      line: second.line,
      numeric: true,
    });
  }
  if (model.flex) {
    slides.push({
      id: 'flex',
      kind: 'flex',
      kicker: '',
      value: model.flex.value,
      digits: 0,
      suffix: model.flex.suffix,
      line: model.flex.caption,
      numeric: model.flex.value != null,
    });
  }
  slides.push({
    id: 'card',
    kind: 'card',
    kicker: '',
    value: null,
    digits: 0,
    suffix: '',
    line: '',
    numeric: false,
  });
  return slides;
}

export function shareMessage(model: Pick<StudyCardModel, 'inviteCode' | 'inviteUrl'>): string {
  if (model.inviteCode) {
    return `My semester on PaperStack. Join with my code ${model.inviteCode}\n${model.inviteUrl}`;
  }
  return `My semester on PaperStack.\n${model.inviteUrl || 'https://paperstack.ng'}`;
}
