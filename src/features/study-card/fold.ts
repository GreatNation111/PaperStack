import { annualCardAccessibleText, drawAnnualCard } from './annualCardRenderer';
import type { AnnualCardModel } from '@/lib/annualWrapped';
import type { CardStat, StudyCardModel } from '@/lib/studyCard';

export const FOLD = { base: '#15194B', ink: '#F9F4E8', accent: '#D6F96A', secondary: '#AAA9FF', line: '#696FAD' } as const;
const sans = 'Inter, sans-serif';
const mono = '"DM Mono", monospace';
const W = 1080;
const H = 1920;

const labels: Record<string, [string, string]> = {
  papers: ['Past papers opened', 'Past papers'],
  stacky: ['Stacky questions', 'Stacky questions'],
  streak: ['Days in a row', 'Day streak'],
  days: ['Active study days', 'Active days'],
  downloads: ['Papers saved offline', 'Saved offline'],
  saved: ['Courses saved', 'Courses saved'],
  courses: ['Courses opened', 'Courses opened'],
  member: ['PaperStack member', 'Member'],
  open: ['Your semester is open', ''],
};

export const cardStatLabel = (stat: CardStat, short = false) => labels[stat.id]?.[short ? 1 : 0] || stat.label;
export const cardStatScope = (stat: CardStat) => stat.kicker === 'SO FAR' ? 'All time' : stat.kicker === 'IN A ROW' ? 'Current streak' : stat.kicker === 'THIS SEMESTER' ? 'This semester' : '';
export function cardAccessibleText(model: StudyCardModel) {
  if ('campaignId' in model) return annualCardAccessibleText(model as AnnualCardModel);
  const statText = (stat: CardStat) => [stat.display, cardStatLabel(stat), cardStatScope(stat)].filter(Boolean).join(' ');
  return ['My Study Wrapped', model.semesterLabel, model.name, model.department, model.level, model.school, statText(model.hero), ...model.support.map(statText), model.flex?.text, model.inviteCode && 'Invite code ' + model.inviteCode, 'paperstack.ng'].filter(Boolean).join('. ');
}

/** Render the same editorial vector composition for the live card and 1080×1920 PNG.
 * All text is measured in the loaded fonts and constrained to its own region.
 */
export function drawFold(canvas: HTMLCanvasElement, model: StudyCardModel, heroDisplay = model.hero.display) {
  if ('campaignId' in model) { drawAnnualCard(canvas, model as AnnualCardModel); return; }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = W;
  canvas.height = H;
  const { base, ink, accent, secondary, line } = FOLD;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, maxWidth: number, opts: { align?: CanvasTextAlign; family?: string; tracking?: number; min?: number } = {}) => {
    const tracking = opts.tracking ?? 0;
    const characters = Array.from(value);
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'alphabetic';
    const setFont = () => { ctx.font = `${weight} ${size}px ${opts.family ?? sans}`; };
    setFont();
    const measured = () => ctx.measureText(value).width + Math.max(0, characters.length - 1) * tracking;
    const width = measured();
    if (width > maxWidth) {
      size = Math.max(opts.min ?? 15, Math.floor(size * maxWidth / width));
      setFont();
    }
    ctx.fillStyle = color;
    // Use native letter spacing where available; on older WebKit use fitText maxWidth
    // rather than risk overflow. Canvas fillText maxWidth shrinks unusually long strings.
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = tracking + 'px';
    ctx.fillText(value, x, y, maxWidth);
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  };
  const path = (d: string, fill?: string, stroke?: string, sw = 3) => {
    const p = new Path2D(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = sw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(p); }
  };
  const rule = (y: number) => path(`M76 ${y} H1004`, undefined, line, 2);
  ctx.save();
  ctx.translate(74, 109);
  ctx.scale(49/320, 49/320);
  [
    'M157 13C198 43 244 77 287 93C246 114 198 135 156 146C149 148 143 145 136 140C100 116 66 90 33 65L157 13Z',
    'M33 99L48 92L155 163L273 111L287 120L155 184L33 99Z',
    'M33 131L48 124L155 195L273 142L287 151L155 216L33 131Z',
    'M33 163L48 156L155 228L273 174L287 183L155 249L33 163Z',
    'M48 192L150 263C142 284 138 304 135 324L33 256C35 234 40 212 48 192Z',
  ].forEach((d) => path(d, ink));
  ctx.restore();
  text('PaperStack', 137, 151, 42, 700, ink, 390, {tracking: -1.8});
  const semester = model.semesterLabel.trim().toUpperCase();
  const year = semester.match(/\b20\d{2}(?:[\/–-]20\d{2})?\b/)?.[0] ?? '';
  const semesterName = year ? semester.replace(year, '').replace(/[·•,\s]+$/,'').trim() : semester;
  text(semesterName, 1006, 142, 24, 500, secondary, 438, {align: 'right',family: mono, tracking: 1.5});
  if (year) text(year, 1006, 175, 24, 500, secondary, 438, {align:'right', family: mono, tracking: 1.5});
  rule(207);
  text('MY STUDY', 74, 329, 104, 800, ink, 930, { tracking: -5 });
  text('WRAPPED.', 74, 426, 104, 800, accent, 930, { tracking: -5 });
  text(model.name.toUpperCase(), 78, 490, 32, 500, ink, 924, { family: mono, tracking: 1.1 });
  const level = model.level.replace(/^(\d{3}) level$/i, '$1L');
  const department = [model.department, level].filter(Boolean).join('  ·  ');
  text(department || model.school || 'PaperStack student', 78, 533, 28, 500, secondary, 924);
  if (department && model.school) text(model.school, 78, 566, 22, 500, secondary, 924);
  path('M605 606 L1065 765 L917 1165 L461 1006 Z', '#262D75');
  for (let i=0;i<5;i++) path(`M${625-15*i} ${599+30*i} L${1026-15*i} ${735+30*i} L${870-15*i} ${1126+30*i} L${482-15*i} ${990+30*i} Z`, undefined, '#4F56B1');
  path('M758 590 L1080 700 L1080 807 L724 685 Z', accent);
  path('M1048 941 L1080 951 L1080 1174 L964 1135 Z', '#5559EB');
  if (model.hero.numeric) {
    const tracking = heroDisplay.length <= 2 ? -30 : heroDisplay.length <= 4 ? -8 : 0;
    text(heroDisplay, 72, 1073, 518, 900, ink, 936, {tracking, min: 40});
  } else {
    text('YOUR', 76, 875, 180, 900, ink, 920, {tracking:-12});
    text('STUDY ERA.', 76, 1073, 157, 900, ink, 930, {tracking:-10});
  }
  const heroLabel = cardStatLabel(model.hero).toUpperCase();
  const words = heroLabel.split(' ');
  const last = words.pop()!;
  text(words.join(' '), 86, 1155, 48, 800, accent, 902, {tracking:-1.5});
  text(last, 86, 1212, 48, 800, accent, 902, {tracking:-1.5});
  const scope = cardStatScope(model.hero);
  if (scope && scope !== 'This semester') text(scope.toUpperCase(), 86, 1252, 21, 500, secondary, 902, {family:mono});
  rule(1290);
  if (model.support.length) {
    const step = 988/model.support.length;
    model.support.slice(0,3).forEach((stat,i) => {
      const x = 76 + step*i;
      text(stat.display, x, 1406, 69, 700, ink, step - 40, {tracking:-2});
      text(cardStatLabel(stat,true), x, 1452, 24, 500, secondary, step - 30);
      const s = cardStatScope(stat);
      if (s && s !== 'This semester') text(s, x, 1479, 18, 500, secondary, step - 30);
    });
  } else {
    const lineText = model.flex?.text || 'Every study journey starts somewhere.';
    text(lineText, 76, 1410, 34, 600, ink, 928);
    text('Make this semester count.', 76, 1452, 24, 500, secondary, 928);
  }
  rule(1490);
  ctx.fillStyle = accent;
  ctx.fillRect(76, 1548, 928, 168);
  text('READ IT BEFORE', 104, 1603, 30, 800, base, 780, {tracking:-0.5});
  text('YOU WRITE IT.', 104, 1650, 41, 800, base, 780, {tracking:-1.2});
  path('M924 1660 L970 1614 M940 1614 H970 V1644', undefined, base, 7);
  text(model.inviteHost || 'paperstack.ng', 77, 1818, 32, 700, ink, 470, {tracking:-1});
  text('Make your own recap',1003,1817,25,500,secondary,450,{align:'right'});
  if (model.inviteCode) text('INVITE CODE  ' + model.inviteCode, 77, 1856, 19, 500, secondary, 926,{family: mono,tracking:1});
}
