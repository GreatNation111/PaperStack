import assert from 'node:assert/strict';

// Test 1: Single Paper Auto-Redirect vs Multi-Paper Selection Screen
function shouldAutoRedirect(papers) {
  return papers.length === 1;
}

assert.equal(shouldAutoRedirect([{ id: 'p1', title: '2023 Exam' }]), true, 'Courses with 1 paper must auto-redirect immediately');
assert.equal(shouldAutoRedirect([]), false, 'Courses with 0 papers must show empty state, not redirect');
assert.equal(shouldAutoRedirect([
  { id: 'p1', title: '2023 Exam' },
  { id: 'p2', title: '2024 Exam' }
]), false, 'Courses with 2+ papers must NOT auto-redirect; student must see papers list');

// Test 2: Formatting Paper Labels
function formatViewPaperLabel(paperCount) {
  const count = paperCount ?? 1;
  return `View ${count === 1 ? 'Paper' : 'Papers'}`;
}

assert.equal(formatViewPaperLabel(1), 'View Paper');
assert.equal(formatViewPaperLabel(2), 'View Papers');
assert.equal(formatViewPaperLabel(5), 'View Papers');

// Test 3: Thumbnail resolution fallback and extraction
function extractThumbnails(docs, batch) {
  const thumbMap = {};
  docs.forEach(data => {
    const thumb = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl.trim() : '';
    if (!thumb) return;
    if (data.courseId && !thumbMap[data.courseId]) {
      thumbMap[data.courseId] = thumb;
    }
    if (Array.isArray(data.courseIds)) {
      for (const cId of data.courseIds) {
        if (typeof cId === 'string' && !thumbMap[cId]) {
          thumbMap[cId] = thumb;
        }
      }
    }
  });
  return thumbMap;
}

const mockDocs = [
  { courseId: 'c1', thumbnailUrl: 'https://example.com/thumb1.png' },
  { courseId: 'c2', thumbnailUrl: '' },
  { courseId: 'c2', thumbnailUrl: 'https://example.com/thumb2.png' },
  { courseIds: ['c3'], thumbnailUrl: 'https://example.com/thumb3.png' }
];

const thumbs = extractThumbnails(mockDocs, ['c1', 'c2', 'c3']);
assert.equal(thumbs['c1'], 'https://example.com/thumb1.png');
assert.equal(thumbs['c2'], 'https://example.com/thumb2.png');
assert.equal(thumbs['c3'], 'https://example.com/thumb3.png');

console.log('✓ All course papers and thumbnail tests passed successfully!');
