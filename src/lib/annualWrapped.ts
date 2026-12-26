import { cardNameLines, displayLevel, firstNameOf, inviteHost, type CardStat, type StudyCardModel } from './studyCard';

export type AnnualCounts = {
  papersSession: number | null;
  coursesSession: number | null;
  activeDaysSession: number | null;
  longestStreak: number | null;
  stackySession: number | null;
  downloadsSession: number | null;
  bookmarksSession: number | null;
  contributorCount?: number | null;
  topCourse?: { label: string; papers: number } | null;
  percentile?: { topPercent: number; cohort: number } | null;
};
export type AnnualCardModel = StudyCardModel & {
  campaignId: string;
  sessionLabel: string;
  dateLabel: string;
  stats: CardStat[];
  topCourse: {label: string; papers: number} | null;
  sparse: boolean;
  incomplete: boolean;
  preview?: boolean;
};
type Identity = {
  name: string; department: string; school: string; level: string;
  sessionLabel: string; campaignId: string; studyStartsOn: string; studyEndsOn: string;
  inviteCode?: string; inviteUrl?: string; preview?: boolean;
};
const number = (value: unknown): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
const fmt = (value: number) => value.toLocaleString('en-NG');
function makeStat(id: string, value: number | null | undefined, label: string, line: string): CardStat | null {
  const n = number(value);
  if (n === null || n < 1) return null;
  return { id, value: n, display: fmt(n), kicker: 'THIS SESSION', label, line, digits: 0, numeric: true };
}
function shortDate(day: string) {
  const date = new Date(day + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date) : '';
}

export function buildAnnualCardModel(identity: Identity, facts: AnnualCounts): AnnualCardModel {
  const name = identity.name.trim() || 'Student';
  const stats = [
    makeStat('papers', facts.papersSession, facts.papersSession === 1 ? 'Past paper opened' : 'Past papers opened', 'Distinct past papers you opened on PaperStack.'),
    makeStat('days', facts.activeDaysSession, facts.activeDaysSession === 1 ? 'Active day' : 'Active days', 'Days you showed up on PaperStack.'),
    makeStat('streak', facts.longestStreak && facts.longestStreak >= 2 ? facts.longestStreak : 0, 'Longest streak', 'Consecutive recorded active days in this session.'),
    makeStat('courses', facts.coursesSession, facts.coursesSession === 1 ? 'Course explored' : 'Courses explored', 'Distinct courses in your recorded activity.'),
    makeStat('stacky', facts.stackySession, facts.stackySession === 1 ? 'Stacky request' : 'Stacky requests', 'Requests counted by Stacky’s usage meter, not exam answers or marks.'),
    makeStat('downloads', facts.downloadsSession, facts.downloadsSession === 1 ? 'Paper saved offline' : 'Papers saved offline', 'Papers with a recorded offline save during this session.'),
    makeStat('saved', facts.bookmarksSession, facts.bookmarksSession === 1 ? 'Course bookmarked' : 'Courses bookmarked', 'Courses still saved with a recorded bookmark during this session.'),
    makeStat('contributions', facts.contributorCount, facts.contributorCount === 1 ? 'Paper contributed' : 'Papers contributed', 'Contributions recorded for this session.'),
  ].filter((value): value is CardStat => value !== null);
  const essentials = [facts.papersSession, facts.activeDaysSession, facts.coursesSession, facts.stackySession, facts.downloadsSession, facts.bookmarksSession];
  const incomplete = essentials.some(value => number(value) === null);
  // Never substitute lifetime activity, arbitrary member order, Pro status, or a
  // ranking for actual session records. Even a single genuine action is worth sharing.
  const hero = stats.find(s => s.id === 'papers') || stats.find(s => s.id === 'days') || stats[0] || {
    id: 'open', value: 0, display: 'A fresh page.', kicker: 'THIS SESSION', label: 'A fresh page', line: 'The next chapter is yours to write.', digits: 0, numeric: false,
  };
  const support = stats.filter(s => s.id !== hero.id).slice(0, 4);
  const top = facts.topCourse;
  const topCourse = top && typeof top.label === 'string' && top.label.trim() && (number(top.papers) || 0) > 1
    ? { label: top.label.trim().slice(0, 120), papers: top.papers } : null;
  // Percentile is deliberately not shown until server cohort coverage supports an
  // apples-to-apples session comparison. A past semester's rank is never reused.
  const inviteUrl = identity.inviteUrl || 'https://paperstack.ng';
  return {
    campaignId: identity.campaignId, sessionLabel: identity.sessionLabel, semesterLabel: identity.sessionLabel,
    dateLabel: [shortDate(identity.studyStartsOn), shortDate(identity.studyEndsOn)].filter(Boolean).join(' – '),
    name, firstName: firstNameOf(name), nameLines: cardNameLines(name), department: identity.department,
    school: identity.school, level: displayLevel(identity.level), pro: false, memberText: '', hero, support,
    stats, topCourse, sparse: !stats.length, incomplete, flex: null,
    inviteUrl, inviteCode: identity.inviteCode || '', inviteHost: inviteHost(inviteUrl), photoUrl: null, seed: identity.campaignId,
    preview: identity.preview,
  };
}

export type AnnualChapter = { id: string; type: 'intro' | 'papers' | 'days' | 'courses' | 'stacky' | 'toolkit' | 'quiet' | 'recap'; kicker: string; title: string; stat?: CardStat; items?: CardStat[]; caption: string; duration: number };
export function annualChapters(model: AnnualCardModel): AnnualChapter[] {
  const get = (id: string) => model.stats.find(s => s.id === id);
  const list: AnnualChapter[] = [{
    id: 'intro', type: 'intro', kicker: 'THE ANNUAL REVEAL', title: 'Your year.\nUnfolded.', caption: 'Every recorded chapter. One recap.', duration: 5400,
  }];
  const papers = get('papers');
  if (papers) list.push({id: 'papers', type: 'papers', kicker:'THE PAPER TRAIL', title:'Pages of progress.', stat:papers, caption:papers.line, duration:6500});
  const days = get('days'), streak = get('streak');
  if (days || streak) list.push({id:'days', type:'days', kicker:'SHOWING UP', title:'You made time.', stat:days || streak, items:days && streak ? [streak] : [], caption:'Your recorded activity, one day at a time.', duration:6800});
  const courses = get('courses');
  if (courses || model.topCourse) list.push({id:'courses',type:'courses',kicker:'WIDER HORIZONS',title:'Curiosity took you places.',stat:courses,caption: model.topCourse ? 'The course with the most distinct papers opened:' : 'Different courses in your recorded PaperStack activity.',duration:7000});
  const stacky = get('stacky');
  if (stacky) list.push({id:'stacky',type:'stacky',kicker:'QUESTIONS WORTH ASKING',title:'You stayed curious.',stat:stacky,caption:'Recorded Stacky requests. Curiosity is a good habit.',duration:6400});
  const toolkit = ['downloads','saved','contributions'].map(get).filter((s): s is CardStat => !!s);
  if (toolkit.length) list.push({id:'toolkit',type:'toolkit',kicker:'THE LITTLE THINGS',title:'Built for the work.',items:toolkit,caption:'Your recorded saves and contributions in this session.',duration:6800});
  if (model.sparse) list.push({id:'quiet',type:'quiet',kicker:'A FRESH PAGE',title:'The next chapter\nis yours.',caption:model.incomplete ? 'There isn’t enough recorded activity to show a complete recap.' : 'No study activity is recorded for this session. Come back for the next.',duration:6200});
  list.push({id:'recap',type:'recap',kicker:'THE TAKEAWAY',title:'Your story to share.',caption:'Your academic session, in one card.',duration:0});
  return list;
}

export function annualShareMessage(model: AnnualCardModel): string {
  return 'My PaperStack Wrapped · ' + model.sessionLabel + (model.inviteCode ? '\nJoin with my code ' + model.inviteCode : '') + '\n' + model.inviteUrl;
}

export function sampleAnnualModel(): AnnualCardModel {
  return buildAnnualCardModel({
    name:'Amaka Okonkwo', department:'Computer Science', school:'University of Nigeria', level:'300L',
    campaignId:'sample-preview', sessionLabel:'2025/2026 Academic Session', studyStartsOn:'2025-09-01', studyEndsOn:'2026-08-31', preview:true,
  }, {papersSession:48, coursesSession:12, activeDaysSession:67, longestStreak:9, stackySession:31, downloadsSession:16, bookmarksSession:8, topCourse:{label:'CSC 301',papers:11}});
}
