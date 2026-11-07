import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findCourse, resolvePaperContext } from '../lib/repeatedQuestionCatalog.js';
import {
  clusterRepeatedQuestions,
  extractQuestionsFromText,
  planSeedWrites,
  questionSimilarity,
  type PaperQuestion,
} from '../lib/repeatedQuestionExtract.js';
import { buildGrayImagePdf, buildSimpleTextPdf, extractQuestionsFromPdfBuffer } from '../lib/repeatedQuestionPdf.js';
import {
  commitSeedPlans,
  extractRepeatedQuestionSeed,
  mergeProvenancePaths,
  parseSeedFile,
  type RepeatedQuestionsSeedFile,
} from '../lib/repeatedQuestionSeed.js';
import {
  buildCourseRepeatCards,
  filterRepeatCardsForStudent,
  studentMayOpenRepeatedCourse,
} from '../src/utils/repeatedQuestions.ts';
import type { CatalogCourse, SeedCatalog } from '../lib/repeatedQuestionCatalog.js';

const courses: CatalogCourse[] = [
  {
    id: 'ite106',
    code: 'ITE 106',
    title: 'Ceramics, Plastic and Rubber',
    departmentId: 'industrial_tech',
    departmentIds: ['industrial_tech'],
    level: '100L',
    semester: 'Second',
  },
  {
    id: 'curr_ite202_200l_second',
    code: 'ITE 202',
    title: 'Long id duplicate',
    departmentId: 'industrial_tech',
    departmentIds: ['industrial_tech'],
    level: '200L',
  },
  {
    id: 'ite202',
    code: 'ITE 202',
    title: 'Workshop Practice',
    departmentId: 'industrial_tech',
    departmentIds: ['industrial_tech'],
    level: '200L',
  },
  {
    id: 'zeb404',
    code: 'ZEB 404',
    title: 'Systematic Zoology',
    departmentId: 'biology_ed',
    departmentIds: ['biology_ed'],
    level: '400L',
  },
];

function paperQuestion(partial: Partial<PaperQuestion> & Pick<PaperQuestion, 'paperId' | 'questionText' | 'courseId'>): PaperQuestion {
  return {
    questionNumber: '1',
    pageNumber: 1,
    hasDiagram: false,
    courseCode: partial.courseId.toUpperCase(),
    departmentId: 'industrial_tech',
    departmentIds: ['industrial_tech'],
    academicYear: '2024/2025',
    ...partial,
  };
}

const ite2023 = `COURSE CODE: ITE 106
CLASS: 100 LEVEL
INSTRUCTION: Answer any four questions.
1. Define rubber and list five uses of rubber in industry.
2. (a) Define ceramics. (b) State four properties of ceramic materials.
3. Explain two ways of reducing plastic waste in a workshop.`;

const ite2024 = `COURSE CODE: ITE 106
1. Define rubber, then list five industrial uses of rubber.
2. (a) Define ceramics. (b) State four properties of ceramic materials.
4. What are the advantages of ceramic materials over other workshop materials?`;

const questions2023 = extractQuestionsFromText(ite2023);
const questions2024 = extractQuestionsFromText(ite2024);
assert.equal(questions2023.length, 3, `expected 3 questions, got ${questions2023.map((item) => item.questionNumber).join(',')}`);
assert.equal(questions2024.length, 3);
assert.equal(questions2023[0].questionNumber, '1');
assert.match(questions2023[1].questionText, /Define ceramics/);
assert.match(questions2023[1].questionText, /properties of ceramic/);

const near = questionSimilarity(questions2023[0].questionText, questions2024[0].questionText);
const exact = questionSimilarity(questions2023[1].questionText, questions2024[1].questionText);
assert.ok(exact >= 0.93, `exact pair score ${exact}`);
assert.ok(near >= 0.8 && near < 0.99, `near pair score ${near}`);

const grouped = clusterRepeatedQuestions([
  ...questions2023.map((question) => paperQuestion({ ...question, paperId: 'p2023', courseId: 'ite106', academicYear: '2023/2024', storagePath: 'papers/ite106/1_a.pdf' })),
  ...questions2024.map((question) => paperQuestion({ ...question, paperId: 'p2024', courseId: 'ite106', academicYear: '2024/2025', storagePath: 'papers/ite106/2_b.pdf' })),
  paperQuestion({
    paperId: 'bio',
    courseId: 'zeb404',
    departmentId: 'biology_ed',
    departmentIds: ['biology_ed'],
    questionText: 'Define rubber and list five uses of rubber in industry.',
    academicYear: '2024/2025',
  }),
]);
assert.equal(grouped.length, 2);
assert.equal(new Set(grouped.map((group) => group.courseId)).size, 1);
assert.equal(grouped.every((group) => group.status === 'pending' && group.source === 'seed'), true);
assert.equal(grouped.every((group) => group.departmentIds.includes('industrial_tech')), true);
assert.ok(grouped.some((group) => group.classification === 'exact'));
assert.ok(grouped.some((group) => group.classification === 'near'));
const ids = grouped.map((group) => group.id).sort();
const regrouped = clusterRepeatedQuestions([
  ...questions2023.map((question) => paperQuestion({ ...question, paperId: 'p2023', courseId: 'ite106', academicYear: '2023/2024' })),
  ...questions2024.map((question) => paperQuestion({ ...question, paperId: 'p2024', courseId: 'ite106', academicYear: '2024/2025' })),
]);
assert.deepEqual(regrouped.map((group) => group.id).sort(), ids);

assert.equal(planSeedWrites(
  [{ id: grouped[0].id, courseId: grouped[0].courseId, status: 'published', source: 'seed', canonicalText: grouped[0].canonicalText, seedCanonicalText: grouped[0].canonicalText }],
  [grouped[0]]
)[0].action, 'skip');
assert.equal(planSeedWrites([], [grouped[0]])[0].action, 'create');
assert.equal(planSeedWrites(
  [{ id: 'seed_existing', courseId: grouped[0].courseId, status: 'pending', source: 'seed', canonicalText: grouped[0].canonicalText, seedCanonicalText: grouped[0].canonicalText }],
  [grouped[0]]
)[0].action, 'update');
assert.equal(planSeedWrites(
  [{ id: grouped[0].id, courseId: grouped[0].courseId, status: 'pending', source: 'seed', canonicalText: 'Admin rewrote this question into a different workshop prompt.', seedCanonicalText: grouped[0].canonicalText }],
  [grouped[0]]
)[0].action, 'skip');

const resolvedFromPath = resolvePaperContext({
  id: 'paper-path',
  departmentId: 'industrial_tech',
  storagePath: 'papers/ite106/1720000000000_ITE_106_exam.pdf',
  academicYear: '2024/2025',
  semester: 'Second',
  type: 'Exam',
}, courses, [{ id: 'industrial_tech', name: 'Industrial Tech Education' }]);
assert.equal(resolvedFromPath.courseId, 'ite106');
assert.equal(resolvedFromPath.courseCode, 'ITE 106');
assert.equal(resolvedFromPath.level, '100L');
assert.equal(resolvedFromPath.departmentId, 'industrial_tech');
assert.equal(resolvedFromPath.mappedFrom, 'storage-path');
assert.equal(findCourse(courses, 'ITE 202', 'industrial_tech')?.id, 'ite202');

const foreignSummary = {
  id: 'zeb',
  courseId: 'zeb404',
  courseCode: 'ZEB 404',
  departmentId: 'biology_ed',
  departmentIds: ['biology_ed'],
  level: '100L',
  publishedGroupCount: 2,
  exactCount: 2,
  nearCount: 0,
  years: ['2024/2025'],
};
const ownSummary = {
  id: 'ite202',
  courseId: 'ite202',
  courseCode: 'ITE 202',
  departmentId: 'industrial_tech',
  departmentIds: ['industrial_tech'],
  level: '200L',
  publishedGroupCount: 1,
  exactCount: 1,
  nearCount: 0,
  years: ['2024/2025'],
};
const untagged = {
  id: 'cos',
  courseId: 'cos101',
  courseCode: 'COS 101',
  level: '100L',
  publishedGroupCount: 1,
  exactCount: 1,
  nearCount: 0,
  years: [],
};
const studentCourses = [
  { id: 'ite106', code: 'ITE 106', title: 'Ceramics', departmentId: 'industrial_tech', departmentIds: ['industrial_tech'], level: '100L' },
  { id: 'ite202', code: 'ITE 202', title: 'Workshop', departmentId: 'industrial_tech', departmentIds: ['industrial_tech'], level: '200L' },
];
const cards = buildCourseRepeatCards({
  departmentId: 'industrial_tech',
  courses: studentCourses,
  summaries: [foreignSummary, ownSummary, untagged],
});
assert.deepEqual(cards.map((card) => card.courseCode), ['ITE 202']);
assert.deepEqual(filterRepeatCardsForStudent(cards, {
  departmentId: 'industrial_tech',
  level: '100L',
  courses: studentCourses.filter((course) => course.level === '100L'),
}), []);
assert.equal(filterRepeatCardsForStudent(cards, { courses: studentCourses }).length, 0);
assert.equal(studentMayOpenRepeatedCourse({
  courseId: 'zeb404',
  departmentId: 'industrial_tech',
  departmentCourseIds: ['ite106', 'ite202'],
  visibleCardIds: ['ite202'],
}), false);
assert.equal(studentMayOpenRepeatedCourse({
  courseId: 'ite202',
  departmentId: 'industrial_tech',
  departmentCourseIds: ['ite106', 'ite202'],
  visibleCardIds: ['ite202'],
}), true);

const pdfQuestions = await extractQuestionsFromPdfBuffer(buildSimpleTextPdf(ite2023.split('\n')), { ocr: false });
assert.equal(pdfQuestions.status, 'extracted');
assert.equal(pdfQuestions.questions.length, 3);
assert.equal(pdfQuestions.method, 'pdftext');

const catalog: SeedCatalog = JSON.parse(await readFile(new URL('./fixtures/repeated-questions/catalog.json', import.meta.url), 'utf8'));
const pdfDir = await mkdtemp(join(tmpdir(), 'rq-fixture-'));
const pdfTexts: Record<string, string> = {
  'ite106-2023.pdf': ite2023,
  'ite106-2024.pdf': ite2024,
  'zeb404-2024.pdf': `COURSE CODE: ZEB 404
CLASS: 400 LEVEL
1. Define phylogeny and explain what a monophyletic group means in zoology.
2. Compare homologous structures with analogous structures and give one example.`,
  'zeb404-2025.pdf': `COURSE CODE: ZEB 404
CLASS: 400 LEVEL
1. Define phylogeny and explain what a monophyletic group means in zoology.
2. Compare homologous structures and analogous structures, then give one example of each.`,
};
for (const [name, text] of Object.entries(pdfTexts)) {
  await writeFile(join(pdfDir, name), buildSimpleTextPdf(text.split('\n')));
}
const seed = await extractRepeatedQuestionSeed({
  catalog,
  ocr: false,
  loadPdf: async (paper) => readFile(join(pdfDir, paper.pdfFile || '')),
});
assert.ok(seed.groups.length >= 3, `expected repeated groups, got ${seed.groups.length}`);
assert.ok(seed.groups.some((group) => group.departmentId === 'industrial_tech' && group.level === '100L' && group.courseCode === 'ITE 106'));
assert.ok(seed.groups.some((group) => group.departmentId === 'biology_ed' && group.level === '400L'));
assert.equal(seed.groups.every((group) => group.status === 'pending' && group.publishedAt === null), true);
assert.equal(seed.summary.byDepartment.industrial_tech.levels['100L'] > 0, true);
assert.equal(seed.failures.length, 0, JSON.stringify(seed.failures));

const roundTrip = parseSeedFile(JSON.parse(JSON.stringify(seed)) as RepeatedQuestionsSeedFile);
assert.equal(roundTrip.groups.length, seed.groups.length);
assert.throws(() => parseSeedFile({ version: 1, groups: [{ courseId: 'x', courseCode: 'X', canonicalText: 'too short', classification: 'exact', appearances: [] }] }));

const saved = new Map<string, { status: string; source: string }>();
const firstWrite = await commitSeedPlans(planSeedWrites([], seed.groups), {
  async save(group) {
    saved.set(group.id, { status: group.status, source: group.source });
  },
});
const secondWrite = await commitSeedPlans(planSeedWrites([...saved].map(([id, value]) => ({
  id,
  courseId: seed.groups.find((group) => group.id === id)?.courseId,
  status: 'pending',
  source: 'seed',
  canonicalText: seed.groups.find((group) => group.id === id)?.canonicalText,
  seedCanonicalText: seed.groups.find((group) => group.id === id)?.canonicalText,
})), seed.groups), {
  async save(group) {
    assert.ok(saved.has(group.id));
    saved.set(group.id, { status: group.status, source: group.source });
  },
});
assert.equal(firstWrite.created, seed.groups.length);
assert.equal(secondWrite.created, 0);
assert.equal(secondWrite.updated, seed.groups.length);
assert.equal(saved.size, seed.groups.length);
assert.equal([...saved.values()].every((value) => value.status === 'pending' && value.source === 'seed'), true);

await rm(pdfDir, { recursive: true, force: true });

const fixturePdfDir = new URL('./fixtures/repeated-questions/pdfs/', import.meta.url);
await mkdir(fixturePdfDir, { recursive: true });
for (const [name, text] of Object.entries(pdfTexts)) {
  await writeFile(new URL(name, fixturePdfDir), buildSimpleTextPdf(text.split('\n')));
}

const sampleOut = await mkdtemp(join(tmpdir(), 'rq-sample-'));
const sample = spawnSync('node_modules/.bin/tsx', ['scripts/seed-repeated-questions.ts', '--sample', '--dry-run', '--out', sampleOut], {
  cwd: process.cwd(),
  encoding: 'utf8',
});
assert.equal(sample.status, 0, sample.stderr || sample.stdout);
const sampleSeed = JSON.parse(await readFile(join(sampleOut, 'seed.json'), 'utf8')) as RepeatedQuestionsSeedFile;
assert.equal(sampleSeed.version, 1);
assert.ok(sampleSeed.groups.length >= 3);
assert.ok(await readFile(join(sampleOut, 'report.csv'), 'utf8').then((csv) => csv.includes('industrial_tech')));
await rm(sampleOut, { recursive: true, force: true });

const scanned = await readFile(new URL('./fixtures/repeated-questions/scanned-question.pgm', import.meta.url));
const scannedHeader = scanned.indexOf(Buffer.from('\n255\n'));
const scannedMeta = scanned.subarray(0, scannedHeader).toString();
const scannedSize = scannedMeta.match(/P5\s+(\d+)\s+(\d+)/);
assert.ok(scannedSize, 'scanned fixture header');
const scannedPdf = buildGrayImagePdf(
  Number(scannedSize[1]),
  Number(scannedSize[2]),
  scanned.subarray(scannedHeader + '\n255\n'.length)
);
const ocrResult = await extractQuestionsFromPdfBuffer(scannedPdf, { ocr: true });
assert.equal(ocrResult.method, 'ocr', JSON.stringify({ status: ocrResult.status, reason: ocrResult.reason, method: ocrResult.method }));
assert.match(ocrResult.questions.map((question) => question.questionText).join(' '), /define rubber/i);

const shortQuestion = parseSeedFile({
  version: 1,
  groups: [{
    id: 'rq_69e526b60609f0a7cf647673',
    courseId: 'zeb441--biology_ed--400l--first',
    courseCode: 'ZEB 441',
    departmentId: 'biology_ed',
    departmentIds: ['biology_ed'],
    level: '400L',
    classification: 'near',
    canonicalText: 'Define fecundity.',
    appearances: [
      { paperId: 'paper-a', questionNumber: '7b', questionText: 'Define fecundity according to Bagenal and Hansson.' },
      { paperId: 'paper-b', questionNumber: '4', questionText: 'Define fecundity.' },
    ],
  }],
});
assert.equal(shortQuestion.groups[0].canonicalText, 'Define fecundity.');
assert.equal(shortQuestion.groups[0].status, 'pending');
const withPaths = mergeProvenancePaths(shortQuestion, {
  rq_69e526b60609f0a7cf647673: [
    { paperId: 'paper-a', questionNumber: '7b', storagePath: 'papers/zeb441/1_a.pdf', duplicateUploadPaths: ['papers/zeb441/1_a-copy.pdf'] },
    { paperId: 'paper-b', questionNumber: '4', storagePath: 'papers/zeb441/2_b.pdf' },
  ],
});
assert.equal(withPaths.groups[0].appearances[0].storagePath, 'papers/zeb441/1_a.pdf');
assert.equal(withPaths.groups[0].appearances[1].storagePath, 'papers/zeb441/2_b.pdf');
assert.ok(withPaths.groups[0].sourceFilePaths.includes('papers/zeb441/1_a-copy.pdf'));
assert.throws(() => parseSeedFile({
  version: 1,
  groups: [{
    courseId: 'x',
    courseCode: 'X 1',
    classification: 'exact',
    canonicalText: 'Too short',
    appearances: [
      { paperId: 'a', questionText: 'Too short' },
      { paperId: 'b', questionText: 'Too short' },
    ],
  }],
}));

console.log(`Repeated-question seed tests passed (${seed.groups.length} sample groups).`);
