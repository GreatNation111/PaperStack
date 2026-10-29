// Regression: Safari/iOS lacks ReadableStream.prototype[Symbol.asyncIterator], which made pdf.js
// getTextContent() throw "undefined is not a function (near '...i of t...')".
// We simulate that environment, prove the stock call fails, and prove our helper succeeds.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getConfiguredPdfJs, getPageTextContent } from '../src/utils/pdfjsConfig.ts';
import { extractExamTimetableFromPdfBytes } from '../src/utils/documentImport.ts';

const pdfPath = 'scripts/fixtures/STE_2026_Exam_Timetable_Checklist_by_Department.pdf';
const bytes = new Uint8Array(fs.readFileSync(fs.existsSync(pdfPath) ? pdfPath : 'STE_2026_Exam_Timetable_Checklist_by_Department.pdf'));

// Simulate Safari
const original = ReadableStream.prototype[Symbol.asyncIterator];
delete ReadableStream.prototype[Symbol.asyncIterator];
delete ReadableStream.prototype.values;
assert.equal(typeof ReadableStream.prototype[Symbol.asyncIterator], 'undefined');

// 1. Stock pdf.js call without our polyfill reproduces the failure
const pdfjs = await getConfiguredPdfJs.call(null).catch(() => null);
// getConfiguredPdfJs installs the polyfill; remove again to reproduce stock behaviour
delete ReadableStream.prototype[Symbol.asyncIterator];
delete ReadableStream.prototype.values;
const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
const page = await doc.getPage(2);
let stockFailed = false;
try {
  await page.getTextContent();
} catch (error) {
  stockFailed = true;
  console.log('Reproduced stock failure:', error.message);
}
assert.ok(stockFailed, 'stock getTextContent should fail without ReadableStream async iteration');

// 2. Our helper works without any polyfill (reader-based)
const safe = await getPageTextContent(page);
assert.ok(safe.items.length > 0, 'getPageTextContent must return text items');
doc.destroy().catch(() => {}); // the failed stock call leaves a dangling stream; don't block on it

// 3. Full import under simulated Safari
delete ReadableStream.prototype[Symbol.asyncIterator];
const entries = await extractExamTimetableFromPdfBytes(bytes.slice());
assert.ok(entries.length > 100, `expected many entries, got ${entries.length}`);
console.log(`Extracted ${entries.length} entries under simulated Safari.`);

if (original) ReadableStream.prototype[Symbol.asyncIterator] = original;
console.log('Safari PDF regression test passed.');
