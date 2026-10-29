import assert from 'node:assert/strict';
import {
  parseBatchFileName,
  matchFileToCourse,
  searchCatalog,
  suggestCodeFromText,
} from '../src/utils/batchPaperMatch.ts';
import {
  squareToQuad,
  applyHomography,
  validateQuad,
  computeOutputSize,
  warpPerspective,
  detectPageQuadFromGray,
  reorderItems,
  FULL_IMAGE_QUAD,
} from '../src/utils/scannerMath.ts';
import { applyEnhancementToRgba } from '../src/utils/scannerEngine.ts';

// ---------- Batch filename parsing & matching ----------
const catalog = [
  { id: 'it222', code: 'IT 222', title: 'Introduction to Information Technology', departmentId: 'comp', level: '200L' },
  { id: 'vt101', code: 'VT 101', title: 'Introduction to Vocational Technology', departmentId: 'voc', level: '100L' },
  { id: 'csc201', code: 'CSC 201', title: 'Computer Programming I', departmentId: 'comp', level: '200L' },
  { id: 'mth102-a', code: 'MTH 102', title: 'Elementary Mathematics II', departmentId: 'comp', level: '100L' },
  { id: 'mth102-b', code: 'MTH 102', title: 'Elementary Mathematics II', departmentId: 'bio', level: '100L' },
  { id: 'ite222', code: 'ITE 222', title: 'Information Technology Essentials', departmentId: 'ite', level: '200L' },
];

let parsed = parseBatchFileName('IT 222.pdf');
assert.equal(parsed.code, 'IT222');
let result = matchFileToCourse(parsed, catalog);
assert.equal(result.status, 'matched');
assert.equal(result.courseId, 'it222');

parsed = parseBatchFileName('IT 222 - Introduction to Information Technology.pdf');
assert.equal(parsed.code, 'IT222');
assert.match(parsed.titleHint, /introduction to information technology/i);
result = matchFileToCourse(parsed, catalog);
assert.equal(result.status, 'matched', 'filename with a matching title is matched');

parsed = parseBatchFileName('VT101.pdf');
assert.equal(matchFileToCourse(parsed, catalog).courseId, 'vt101');
assert.equal(matchFileToCourse(parseBatchFileName('csc_201 2023-2024 first exam.pdf'), catalog).status, 'matched');
const withMeta = parseBatchFileName('csc_201 2023-2024 first exam.pdf');
assert.equal(withMeta.academicYear, '2023/2024');
assert.equal(withMeta.semester, 'First');
assert.equal(withMeta.type, 'Exam');

// Ambiguous: same code, two catalogue records => must be reviewed, never auto-assigned
result = matchFileToCourse(parseBatchFileName('MTH 102.pdf'), catalog);
assert.equal(result.status, 'needs_review');
assert.equal(result.courseId, null);
assert.equal(result.candidates.length, 2);

// Title mismatch => needs review
result = matchFileToCourse(parseBatchFileName('IT 222 - Organic Chemistry.pdf'), catalog);
assert.equal(result.status, 'needs_review');
assert.equal(result.courseId, null);

// Similar-but-not-exact code never auto-assigns
result = matchFileToCourse(parseBatchFileName('IT 223.pdf'), catalog);
assert.notEqual(result.status, 'matched');
assert.equal(result.courseId, null);
assert.ok(result.candidates.some(c => c.course.id === 'it222'), 'IT 223 should suggest IT 222');

// Generic filename (Genius Scan default) => unmatched
result = matchFileToCourse(parseBatchFileName('Scan 2026-03-01 10.22.pdf'), catalog);
assert.equal(result.status, 'unmatched');

// Multiple codes in the filename => review
result = matchFileToCourse(parseBatchFileName('CSC 201 and MTH 101.pdf'), catalog);
assert.equal(result.status, 'needs_review');

// A year such as 2023 is not mistaken for a code
assert.equal(parseBatchFileName('2023 paper.pdf').code, null);
assert.equal(suggestCodeFromText('FEDERAL POLYTECHNIC\nCSC 201 EXAMINATION'), 'CSC 201');
assert.equal(searchCatalog(catalog, 'it 22')[0].id, 'it222');
console.log('Batch matching tests passed.');

// ---------- Scanner geometry ----------
const m = squareToQuad(FULL_IMAGE_QUAD, 100, 200);
let p = applyHomography(m, 0.5, 0.5);
assert.ok(Math.abs(p.x - 50) < 1e-6 && Math.abs(p.y - 100) < 1e-6, 'identity-like mapping hits centre');

const skew = {
  topLeft: { x: 0.2, y: 0.1 },
  topRight: { x: 0.9, y: 0.2 },
  bottomRight: { x: 0.8, y: 0.9 },
  bottomLeft: { x: 0.1, y: 0.8 },
};
const ms = squareToQuad(skew, 1000, 1000);
for (const [u, v, expected] of [
  [0, 0, skew.topLeft],
  [1, 0, skew.topRight],
  [1, 1, skew.bottomRight],
  [0, 1, skew.bottomLeft],
]) {
  const q = applyHomography(ms, u, v);
  assert.ok(Math.abs(q.x - expected.x * 1000) < 1e-6 && Math.abs(q.y - expected.y * 1000) < 1e-6, 'corners map exactly');
}
assert.equal(validateQuad(skew).valid, true);
assert.equal(validateQuad({ ...skew, topLeft: skew.bottomRight, bottomRight: skew.topLeft }).valid, false, 'crossed quad is rejected');
assert.equal(
  validateQuad({ topLeft: { x: 0.4, y: 0.4 }, topRight: { x: 0.45, y: 0.4 }, bottomRight: { x: 0.45, y: 0.45 }, bottomLeft: { x: 0.4, y: 0.45 } }).valid,
  false,
  'tiny quad is rejected'
);

// Warp a 4x4 gradient image back to itself with the full quad
const src = { width: 4, height: 4, data: new Uint8ClampedArray(4 * 4 * 4) };
for (let i = 0; i < 16; i += 1) {
  src.data[i * 4] = i * 16;
  src.data[i * 4 + 1] = i * 16;
  src.data[i * 4 + 2] = i * 16;
  src.data[i * 4 + 3] = 255;
}
const warped = warpPerspective(src, FULL_IMAGE_QUAD, 4, 4);
for (let i = 0; i < 16; i += 1) assert.ok(Math.abs(warped[i * 4] - src.data[i * 4]) <= 1, 'identity warp preserves pixels');
assert.deepEqual(computeOutputSize(FULL_IMAGE_QUAD, 3000, 4000, 2000), { width: 1500, height: 2000 });

// Detection: bright page on dark table
const W = 80;
const H = 100;
const gray = new Uint8ClampedArray(W * H).fill(30);
for (let y = 10; y < 90; y += 1) for (let x = 15; x < 65; x += 1) gray[y * W + x] = 220;
const det = detectPageQuadFromGray(gray, W, H);
assert.equal(det.confidence, 'high');
assert.ok(Math.abs(det.quad.topLeft.x - 0.1875) < 0.03 && Math.abs(det.quad.topLeft.y - 0.1) < 0.03);
// No contrast => low confidence flagged for manual correction
const flat = new Uint8ClampedArray(W * H).fill(128);
assert.equal(detectPageQuadFromGray(flat, W, H).confidence, 'low');

// Enhancement produces pure black/white in B&W mode
const px = new Uint8ClampedArray(20 * 20 * 4);
for (let i = 0; i < px.length; i += 4) {
  const v = (i / 4) % 7 === 0 ? 40 : 200;
  px[i] = px[i + 1] = px[i + 2] = v;
  px[i + 3] = 255;
}
applyEnhancementToRgba(px, 20, 20, 'bw_high_contrast');
for (let i = 0; i < px.length; i += 4) assert.ok(px[i] === 0 || px[i] === 255);
assert.deepEqual(reorderItems([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
console.log('Scanner geometry tests passed.');
