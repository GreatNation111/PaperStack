import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeExamPlannerCard } from '../src/app/components/HomeExamPlannerCard';
import type { UnifiedTimetableItem } from '../src/utils/timetable';

const now = new Date('2026-12-25T08:00:00+01:00');
const personal: UnifiedTimetableItem = {
  id: 'private-fixture', source: 'personal', category: 'study', courseCode: 'PRIVATE 301',
  title: 'Personal revision fixture', date: '2026-12-26', startTime: '12:00', endTime: '13:00',
  venue: 'Private venue', notes: 'Private notes', countdownLabel: 'Tomorrow',
  status: 'upcoming', accentColor: 'emerald',
};
const base = {
  isPremium: false, profileLoading: false, timetableLoading: false, hasDepartment: true,
  now, exam: personal, more: [personal], examPaperCounts: {'PRIVATE 301': 10},
  onOpen: () => {}, onOpenMore: () => {}, onUpgrade: () => {},
};
const preview = renderToStaticMarkup(<HomeExamPlannerCard {...base} />);
assert.match(preview, /Sample only · not your timetable/);
assert.match(preview, /CSC 311/);
assert.match(preview, /Data Structures &amp; Algorithms Exam/);
assert.match(preview, /GST 312/);
assert.match(preview, /Entrepreneurship &amp; Innovation Paper/);
assert.match(preview, /9:00 AM/);
assert.match(preview, /2:00 PM/);
assert.equal((preview.match(/class="folio-sample-badge">Sample/g) || []).length, 2);
assert.match(preview, /Unlock Pro timetable/);
assert.doesNotMatch(preview, /PRIVATE 301|Personal revision fixture|Private venue|Private notes|10 past papers|Tomorrow/);
const loading = renderToStaticMarkup(<HomeExamPlannerCard {...base} profileLoading />);
assert.match(loading, /aria-busy="true"/);
assert.doesNotMatch(loading, /CSC 311|GST 312|Unlock Pro timetable|PRIVATE 301/);
const pro = renderToStaticMarkup(<HomeExamPlannerCard {...base} isPremium />);
assert.match(pro, /PRIVATE 301/);
assert.match(pro, /Private notes/);
assert.match(pro, /10 past papers/);
assert.doesNotMatch(pro, /Sample only|CSC 311|Unlock Pro timetable/);
const noDepartment = renderToStaticMarkup(<HomeExamPlannerCard {...base} isPremium exam={null} hasDepartment={false} />);
assert.match(noDepartment, /Set your department/);
const home = readFileSync('src/app/components/Home.tsx', 'utf8');
assert.match(home, /onOpen=\{\(\) => navigate\(isPremium && !profile\?\.departmentId \? '\/profile' : '\/timetable'\)\}/);
assert.match(home, /onUpgrade=\{\(\) => navigate\('\/premium\?reason=countdown'\)\}/);
assert.match(home, /useTimetable\(profile\?\.departmentId, isPremium\)/);
assert.match(home, /usePersonalTimetable\(user\?\.uid, isPremium\)/);
console.log('Home Exam Planner: sample-only preview, no free-tier personal leakage, loading/Pro states and original routes passed.');
