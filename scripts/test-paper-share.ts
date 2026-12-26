import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    SCAN_REASONS,
    escapeHtml,
    isScanReason,
    paperIdOk,
    paperShareDocument,
    paperShareText,
} from '../src/lib/paperShare.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = paperShareDocument({
    found: true,
    code: 'GSP 101',
    title: 'Use of <English>',
    year: '2023',
    image: 'https://paperstack.ng/og-image.jpg',
    pageUrl: 'https://paperstack.ng/share/abc',
    openUrl: 'https://paperstack.ng/view-paper/abc',
});

assert.match(html, /og:title" content="GSP 101 · 2023"/);
assert.match(html, /og:description" content="Past question for GSP 101\. Use of &lt;English&gt;\."/);
assert.match(html, /og:image" content="https:\/\/paperstack\.ng\/og-image\.jpg"/);
assert.match(html, /href="https:\/\/paperstack\.ng\/view-paper\/abc"/);
assert.doesNotMatch(html, /<English>/);
assert.equal(escapeHtml('<b>"'), '&lt;b&gt;&quot;');

const missing = paperShareDocument({
    found: false,
    pageUrl: 'https://paperstack.ng/share/missing',
    openUrl: 'https://paperstack.ng',
});
assert.match(missing, /not on PaperStack/);
assert.doesNotMatch(missing, /Open this paper/);

assert.equal(paperShareText('GSP 101', '2023', 'https://paperstack.ng/share/abc'), 'GSP 101 2023 on PaperStack. https://paperstack.ng/share/abc');
assert.deepEqual(SCAN_REASONS.map((reason) => reason.id), ['blurry', 'missing_page', 'wrong_course', 'copyright', 'other']);
assert.equal(isScanReason('copyright'), true);
assert.equal(isScanReason('blurry'), true);
assert.equal(isScanReason('spam'), false);
assert.equal(paperIdOk('abc_123'), true);
assert.equal(paperIdOk('../secrets'), false);

const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
assert.match(rules, /match \/scan_reports\/\{reportId\}/);
assert.match(rules, /request\.resource\.data\.reason in \['blurry', 'missing_page', 'wrong_course', 'copyright', 'other'\]/);
assert.match(rules, /request\.resource\.data\.resolved == false/);
assert.match(rules, /allow update: if isAdmin\(\)/);
assert.match(rules, /allow delete: if false;/);
const block = rules.slice(rules.indexOf('match /scan_reports/'), rules.indexOf('match /scan_reports/') + 1800);
assert.match(block, /allow create: if legacyAccess\(\) && \(isAuthenticated\(\)/);
assert.equal(SCAN_REASONS.find(reason => reason.id === 'copyright')?.label, 'Content rights concern');
assert.doesNotMatch(block, /allow create, update/);

const vercel = readFileSync(join(root, 'vercel.json'), 'utf8');
assert.match(vercel, /\/share\/:paperId/);
assert.match(vercel, /\/api\/send-push\?paper=:paperId/);
const sendPush = readFileSync(join(root, 'api/send-push.ts'), 'utf8');
assert.match(sendPush, /handlePaperShare/);
assert.match(sendPush, /assertAdminRequest/);

console.log('paper share checks passed');
