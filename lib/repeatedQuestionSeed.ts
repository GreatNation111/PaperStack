import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  applyTextHints,
  isDraftPaper,
  resolvePaperContext,
  type CatalogPaper,
  type ResolvedPaper,
  type SeedCatalog,
} from './repeatedQuestionCatalog.js';
import { extractQuestionsFromPdfBuffer } from './repeatedQuestionPdf.js';
import {
  clusterRepeatedQuestions,
  extractQuestionsFromText,
  planSeedWrites,
  type ExistingSeedGroup,
  type PaperQuestion,
  type SeedGroup,
  type SeedWritePlan,
} from './repeatedQuestionExtract.js';

export const SEED_FILE_VERSION = 1;

export interface PaperFailure {
  paperId: string;
  courseId: string;
  courseCode: string;
  departmentId: string;
  storagePath: string;
  pdfUrl: string;
  status: 'failed' | 'unreadable' | 'no_questions' | 'unmapped' | 'no_file';
  reason: string;
}

export interface CourseSeedCount {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  departmentId: string;
  level: string;
  groups: number;
  exact: number;
  near: number;
}

export interface SeedSummary {
  papersSeen: number;
  papersExtracted: number;
  papersFailed: number;
  papersUnreadable: number;
  papersWithoutQuestions: number;
  papersUnmapped: number;
  questionsExtracted: number;
  groupCount: number;
  exactGroups: number;
  nearGroups: number;
  byDepartment: Record<string, {
    name: string;
    papers: number;
    groups: number;
    levels: Record<string, number>;
  }>;
  byCourse: CourseSeedCount[];
}

export interface RepeatedQuestionsSeedFile {
  version: 1;
  generatedAt: string;
  groups: SeedGroup[];
  failures: PaperFailure[];
  summary: SeedSummary;
}

export interface SeedWriteResult {
  created: number;
  updated: number;
  skipped: number;
  skippedReasons: Array<{ id: string; reason: string }>;
}

function emptySummary(): SeedSummary {
  return {
    papersSeen: 0,
    papersExtracted: 0,
    papersFailed: 0,
    papersUnreadable: 0,
    papersWithoutQuestions: 0,
    papersUnmapped: 0,
    questionsExtracted: 0,
    groupCount: 0,
    exactGroups: 0,
    nearGroups: 0,
    byDepartment: {},
    byCourse: [],
  };
}

export function summarizeSeed(groups: SeedGroup[], failures: PaperFailure[], departmentNames: Record<string, string> = {}): SeedSummary {
  const summary = emptySummary();
  const papers = new Set<string>();
  const papersByDepartment = new Map<string, Set<string>>();
  for (const group of groups) {
    summary.groupCount += 1;
    if (group.classification === 'exact') summary.exactGroups += 1;
    else summary.nearGroups += 1;
    const level = group.level || 'unspecified';
    const departmentIds = group.departmentIds.length ? group.departmentIds : [group.departmentId || 'unassigned'];
    for (const departmentId of departmentIds) {
      const bucket = summary.byDepartment[departmentId] || {
        name: departmentNames[departmentId] || departmentId,
        papers: 0,
        groups: 0,
        levels: {},
      };
      bucket.groups += 1;
      bucket.levels[level] = (bucket.levels[level] || 0) + 1;
      summary.byDepartment[departmentId] = bucket;
      const seen = papersByDepartment.get(departmentId) || new Set<string>();
      for (const appearance of group.appearances) {
        if (!appearance.paperId) continue;
        papers.add(appearance.paperId);
        seen.add(appearance.paperId);
      }
      papersByDepartment.set(departmentId, seen);
    }
  }
  for (const [departmentId, seen] of papersByDepartment) {
    if (summary.byDepartment[departmentId]) summary.byDepartment[departmentId].papers = seen.size;
  }
  summary.questionsExtracted = papers.size ? groups.reduce((sum, group) => sum + group.appearances.length, 0) : 0;

  const byCourse = new Map<string, CourseSeedCount>();
  for (const group of groups) {
    const current = byCourse.get(group.courseId) || {
      courseId: group.courseId,
      courseCode: group.courseCode,
      courseTitle: group.courseTitle,
      departmentId: group.departmentId || '',
      level: group.level || '',
      groups: 0,
      exact: 0,
      near: 0,
    };
    current.groups += 1;
    if (group.classification === 'exact') current.exact += 1;
    else current.near += 1;
    byCourse.set(group.courseId, current);
  }
  summary.byCourse = [...byCourse.values()].sort((a, b) => a.departmentId.localeCompare(b.departmentId) || a.courseCode.localeCompare(b.courseCode));

  for (const failure of failures) {
    if (failure.status === 'failed') summary.papersFailed += 1;
    else if (failure.status === 'unreadable') summary.papersUnreadable += 1;
    else if (failure.status === 'no_questions') summary.papersWithoutQuestions += 1;
    else if (failure.status === 'unmapped') summary.papersUnmapped += 1;
    else if (failure.status === 'no_file') summary.papersFailed += 1;
  }
  summary.papersSeen = Math.max(failures.length, papers.size);
  summary.papersExtracted = summary.papersExtracted || papers.size;
  return summary;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => asString(item)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function normalizeSeedGroup(value: unknown, index: number): SeedGroup {
  if (!value || typeof value !== 'object') throw new Error(`groups[${index}] must be an object.`);
  const raw = value as Record<string, unknown>;
  const courseId = asString(raw.courseId);
  const courseCode = asString(raw.courseCode);
  const canonicalText = asString(raw.canonicalText);
  if (!courseId) throw new Error(`groups[${index}] is missing courseId.`);
  if (!courseCode) throw new Error(`groups[${index}] is missing courseCode.`);
  // Short genuine prompts such as "Define fecundity." are kept. Empty and one-word scraps are not.
  if (canonicalText.length < 12) throw new Error(`groups[${index}] (${courseCode}) canonicalText is missing or too short.`);
  const classification = asString(raw.classification) === 'exact' ? 'exact' : asString(raw.classification) === 'near' ? 'near' : '';
  if (!classification) throw new Error(`groups[${index}] (${courseCode}) classification must be "exact" or "near".`);
  if (!Array.isArray(raw.appearances) || raw.appearances.length < 2) {
    throw new Error(`groups[${index}] (${courseCode}) needs at least two appearances.`);
  }
  const appearances = raw.appearances.map((item, appearanceIndex) => {
    if (!item || typeof item !== 'object') throw new Error(`groups[${index}].appearances[${appearanceIndex}] must be an object.`);
    const appearance = item as Record<string, unknown>;
    const paperId = asString(appearance.paperId);
    if (!paperId) throw new Error(`groups[${index}].appearances[${appearanceIndex}] is missing paperId.`);
    const pageNumber = typeof appearance.pageNumber === 'number' ? appearance.pageNumber : null;
    return {
      paperId,
      paperTitle: asString(appearance.paperTitle),
      pdfUrl: asString(appearance.pdfUrl),
      storagePath: asString(appearance.storagePath),
      pageNumber,
      questionNumber: asString(appearance.questionNumber),
      academicYear: asString(appearance.academicYear),
      academicYearKey: asString(appearance.academicYearKey),
      semester: asString(appearance.semester),
      examType: asString(appearance.examType),
      departmentId: asString(appearance.departmentId),
      departmentIds: asStringList(appearance.departmentIds),
      level: asString(appearance.level),
      questionText: asString(appearance.questionText),
      hasDiagram: Boolean(appearance.hasDiagram),
    };
  });
  const paperIds = new Set(appearances.map((appearance) => appearance.paperId));
  if (paperIds.size < 2) throw new Error(`groups[${index}] (${courseCode}) appearances must come from at least two papers.`);
  const departmentId = asString(raw.departmentId) || appearances.find((appearance) => appearance.departmentId)?.departmentId || '';
  const departmentIds = asStringList(raw.departmentIds);
  if (departmentId && !departmentIds.includes(departmentId)) departmentIds.push(departmentId);
  departmentIds.sort((a, b) => a.localeCompare(b));
  const id = asString(raw.id) || asString(raw.seedKey);
  const seedKey = id || `seed_${courseId}_${index}`;
  return {
    id: seedKey,
    seedKey,
    courseId,
    courseCode,
    courseTitle: asString(raw.courseTitle),
    departmentId: departmentId || null,
    departmentIds,
    level: asString(raw.level) || null,
    option: raw.option == null || raw.option === '' ? null : asString(raw.option),
    classification,
    status: 'pending',
    canonicalText,
    seedCanonicalText: asString(raw.seedCanonicalText) || canonicalText,
    appearanceCount: appearances.length,
    years: asStringList(raw.years).length ? asStringList(raw.years) : asStringList(appearances.map((appearance) => appearance.academicYear)),
    semesters: asStringList(raw.semesters).length ? asStringList(raw.semesters) : asStringList(appearances.map((appearance) => appearance.semester)),
    examTypes: asStringList(raw.examTypes).length ? asStringList(raw.examTypes) : asStringList(appearances.map((appearance) => appearance.examType)),
    appearances,
    confidence: typeof raw.confidence === 'number' ? raw.confidence : 0,
    source: 'seed',
    sourceFilePaths: asStringList(raw.sourceFilePaths).length
      ? asStringList(raw.sourceFilePaths)
      : asStringList(appearances.map((appearance) => appearance.storagePath)),
    publishedAt: null,
  };
}

export interface ProvenanceAppearance {
  paperId?: string;
  storagePath?: string;
  questionNumber?: string;
  pageNumber?: number | null;
  duplicateUploadPaths?: string[];
}

/** Copy Storage object paths from the extraction provenance onto each appearance. */
export function mergeProvenancePaths(
  file: RepeatedQuestionsSeedFile,
  provenance: Record<string, ProvenanceAppearance[]>
): RepeatedQuestionsSeedFile {
  const groups = file.groups.map((group) => {
    const entries = Array.isArray(provenance[group.id]) ? provenance[group.id] : [];
    const appearances = group.appearances.map((appearance) => {
      const match = entries.find((entry) =>
        asString(entry.paperId) === appearance.paperId
        && asString(entry.questionNumber) === asString(appearance.questionNumber)
      ) || entries.find((entry) => asString(entry.paperId) === appearance.paperId);
      const storagePath = appearance.storagePath || asString(match?.storagePath);
      return storagePath ? { ...appearance, storagePath } : appearance;
    });
    const duplicatePaths = entries.flatMap((entry) => asStringList(entry.duplicateUploadPaths));
    const sourceFilePaths = asStringList([
      ...group.sourceFilePaths,
      ...appearances.map((appearance) => appearance.storagePath),
      ...duplicatePaths,
    ]);
    return {
      ...group,
      appearances,
      sourceFilePaths,
      appearanceCount: appearances.length,
    };
  });
  return { ...file, groups };
}

export function parseSeedFile(value: unknown): RepeatedQuestionsSeedFile {
  if (!value || typeof value !== 'object') throw new Error('Seed file must be a JSON object.');
  const raw = value as Record<string, unknown>;
  const groupsValue = Array.isArray(raw.groups) ? raw.groups : Array.isArray(value) ? value as unknown[] : null;
  if (!groupsValue) throw new Error('Seed file must contain a groups array.');
  if (raw.version != null && raw.version !== 1) throw new Error(`Unsupported seed file version ${String(raw.version)}. Expected 1.`);
  const groups = groupsValue.map((group, index) => normalizeSeedGroup(group, index));
  const failures = Array.isArray(raw.failures) ? raw.failures as PaperFailure[] : [];
  const summary = summarizeSeed(groups, failures);
  return {
    version: 1,
    generatedAt: asString(raw.generatedAt) || new Date().toISOString(),
    groups,
    failures,
    summary,
  };
}

export function seedFileToCsv(file: RepeatedQuestionsSeedFile): string {
  const rows = [
    ['kind', 'departmentId', 'level', 'courseCode', 'courseTitle', 'classification', 'appearanceCount', 'years', 'status', 'storagePaths', 'reason', 'canonicalText'],
  ];
  for (const group of file.groups) {
    rows.push([
      'group',
      group.departmentId || '',
      group.level || '',
      group.courseCode,
      group.courseTitle,
      group.classification,
      String(group.appearanceCount),
      group.years.join('|'),
      group.status,
      group.sourceFilePaths.join('|'),
      '',
      group.canonicalText,
    ]);
  }
  for (const failure of file.failures) {
    rows.push([
      'failure',
      failure.departmentId,
      '',
      failure.courseCode,
      '',
      '',
      '',
      '',
      failure.status,
      failure.storagePath,
      failure.reason,
      '',
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function writeSeedReports(file: RepeatedQuestionsSeedFile, outDir: string) {
  await mkdir(outDir, { recursive: true });
  const jsonPath = `${outDir}/seed.json`;
  const csvPath = `${outDir}/report.csv`;
  const summaryPath = `${outDir}/summary.json`;
  await writeFile(jsonPath, `${JSON.stringify(file, null, 2)}\n`);
  await writeFile(csvPath, seedFileToCsv(file));
  await writeFile(summaryPath, `${JSON.stringify(file.summary, null, 2)}\n`);
  return { jsonPath, csvPath, summaryPath };
}

export async function writeSeedReportsAt(file: RepeatedQuestionsSeedFile, jsonPath: string) {
  await mkdir(dirname(jsonPath), { recursive: true });
  await writeFile(jsonPath, `${JSON.stringify(file, null, 2)}\n`);
  const csvPath = jsonPath.replace(/\.json$/i, '.csv');
  await writeFile(csvPath, seedFileToCsv(file));
  return { jsonPath, csvPath };
}

function failureFrom(resolved: ResolvedPaper, status: PaperFailure['status'], reason: string): PaperFailure {
  return {
    paperId: resolved.paper.id,
    courseId: resolved.courseId,
    courseCode: resolved.courseCode,
    departmentId: resolved.departmentId,
    storagePath: resolved.storagePath,
    pdfUrl: resolved.paper.pdfUrl || '',
    status,
    reason,
  };
}

export async function extractRepeatedQuestionSeed(params: {
  catalog: SeedCatalog;
  loadPdf: (paper: CatalogPaper) => Promise<Buffer | null>;
  ocr?: boolean;
  limit?: number;
  onPaper?: (message: string) => void;
}): Promise<RepeatedQuestionsSeedFile> {
  const questions: PaperQuestion[] = [];
  const failures: PaperFailure[] = [];
  const departmentNames = Object.fromEntries(params.catalog.departments.map((department) => [department.id, department.name]));
  const papers = params.catalog.papers.filter((paper) => !isDraftPaper(paper));
  const limited = params.limit ? papers.slice(0, params.limit) : papers;
  let extractedPapers = 0;

  for (const paper of limited) {
    const resolved = resolvePaperContext(paper, params.catalog.courses, params.catalog.departments);
    params.onPaper?.(`${resolved.courseCode || paper.id} ${resolved.storagePath || paper.id}`);
    if (!resolved.courseId || !resolved.departmentId) {
      failures.push(failureFrom(resolved, 'unmapped', 'Could not map this PDF to a course and department. Expected papers/<coursecode>/<timestamp>_<name>.pdf plus a courses document.'));
      continue;
    }
    if (resolved.mappedFrom === 'unmapped') {
      failures.push(failureFrom(resolved, 'unmapped', 'Course code from the file path or paper record is not in the courses collection.'));
      continue;
    }

    try {
      let extractedQuestions = paper.richTextContent && paper.richTextContent.trim().length > 40
        ? extractQuestionsFromText(paper.richTextContent)
        : [];
      const bytes = await params.loadPdf(paper);
      if (!bytes && !extractedQuestions.length) {
        failures.push(failureFrom(resolved, 'no_file', 'No PDF bytes were available for this paper.'));
        continue;
      }
      let pdfProblem: { status: PaperFailure['status']; reason: string } | null = null;
      if (bytes) {
        const extracted = await extractQuestionsFromPdfBuffer(bytes, { ocr: params.ocr !== false });
        if (extracted.questions.length >= extractedQuestions.length && extracted.questions.length) {
          extractedQuestions = extracted.questions;
        } else if (extracted.status === 'failed') {
          pdfProblem = { status: 'failed', reason: extracted.reason || 'PDF extraction failed.' };
        } else if (!extracted.questions.length) {
          pdfProblem = {
            status: extracted.status === 'unreadable' ? 'unreadable' : 'no_questions',
            reason: extracted.reason || 'No numbered questions were detected.',
          };
        }
      }
      if (!extractedQuestions.length) {
        failures.push(failureFrom(resolved, pdfProblem?.status || 'no_file', pdfProblem?.reason || 'No numbered questions were detected.'));
        continue;
      }
      const hinted = applyTextHints(resolved, extractedQuestions.map((question) => question.questionText).join('\n'));
      extractedPapers += 1;
      for (const question of extractedQuestions) {
        questions.push({
          ...question,
          paperId: paper.id,
          paperTitle: paper.title || `${hinted.courseCode} ${hinted.examType} ${hinted.academicYear}`.trim(),
          pdfUrl: paper.pdfUrl || '',
          storagePath: hinted.storagePath,
          courseId: hinted.courseId,
          courseCode: hinted.courseCode,
          courseTitle: hinted.courseTitle,
          departmentId: hinted.departmentId,
          departmentIds: hinted.departmentIds,
          level: hinted.level,
          option: hinted.option,
          semester: hinted.semester,
          examType: hinted.examType,
          academicYear: hinted.academicYear,
          academicYearKey: hinted.academicYearKey,
        });
      }
    } catch (error: any) {
      failures.push(failureFrom(resolved, 'failed', error?.message || 'Extraction failed.'));
    }
  }

  const groups = clusterRepeatedQuestions(questions);
  const summary = summarizeSeed(groups, failures, departmentNames);
  summary.papersSeen = limited.length;
  summary.papersExtracted = extractedPapers;
  summary.questionsExtracted = questions.length;
  return {
    version: SEED_FILE_VERSION,
    generatedAt: new Date().toISOString(),
    groups,
    failures,
    summary,
  };
}

export function planIncomingSeed(existing: ExistingSeedGroup[], file: RepeatedQuestionsSeedFile): SeedWritePlan[] {
  return planSeedWrites(existing, file.groups);
}

export async function commitSeedPlans(
  plans: SeedWritePlan[],
  store: {
    save(group: SeedGroup): Promise<void | { skipped: string }>;
  }
): Promise<SeedWriteResult> {
  const result: SeedWriteResult = { created: 0, updated: 0, skipped: 0, skippedReasons: [] };
  for (const plan of plans) {
    if (plan.action === 'skip') {
      result.skipped += 1;
      result.skippedReasons.push({ id: plan.id, reason: plan.reason || 'skipped' });
      continue;
    }
    const outcome = await store.save({ ...plan.group, id: plan.id, seedKey: plan.id, status: 'pending', source: 'seed', publishedAt: null });
    if (outcome && 'skipped' in outcome) {
      result.skipped += 1;
      result.skippedReasons.push({ id: plan.id, reason: outcome.skipped });
      continue;
    }
    if (plan.action === 'create') result.created += 1;
    else result.updated += 1;
  }
  return result;
}
