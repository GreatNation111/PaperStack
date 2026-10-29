import type { Exam } from '../hooks/useData.ts';
import {
  areCourseTitlesSameSubject,
  parseOptionAndNotesCell,
  resolveDepartmentSpec,
} from '../data/curriculum.ts';
import {
  getExamKey,
  getExamLevelLabels,
  getExamLevels,
  getExamOptions,
} from './timetable.ts';
import { getConfiguredPdfJs, getPageTextContent } from './pdfjsConfig.ts';

export interface ImportedTimetableEntry extends Exam {
  departmentId?: string;
  departmentName?: string;
  rawDateLabel?: string;
  levels: string[];
  options: string[];
  scope: 'general' | 'option-specific' | 'unclassified';
  sessionLabel?: string;
  dateUnspecified?: boolean;
  timeUnspecified?: boolean;
  units?: number | null;
  unitsVerified?: boolean;
  sourcePage?: number;
  sourceNotes?: string[];
  unassignedDepartment?: boolean;
  studentsCount?: number | null;
}

export type ReconciliationStatus =
  | 'new'
  | 'exact_duplicate'
  | 'schedule_change'
  | 'multi_slot'
  | 'unassigned'
  | 'ambiguous';

export type ReconciliationAction =
  | 'create'
  | 'update'
  | 'replace'
  | 'keep_both'
  | 'skip'
  | 'stage_unassigned';

export interface ReconciledTimetableItem {
  id: string;
  incoming: ImportedTimetableEntry;
  targetDepartmentId: string;
  targetDepartmentName: string;
  status: ReconciliationStatus;
  recommendedAction: ReconciliationAction;
  selectedAction: ReconciliationAction;
  existingMatch?: Exam;
  existingMatchKey?: string;
  diffSummary?: string;
  warnings: string[];
}

export interface TimetableReconciliationReport {
  items: ReconciledTimetableItem[];
  summary: {
    totalIncoming: number;
    newCount: number;
    exactDuplicateCount: number;
    scheduleChangeCount: number;
    multiSlotCount: number;
    unassignedCount: number;
    ambiguousCount: number;
  };
}

function inferLevelFromCode(courseCode: string): string {
  const match = String(courseCode || '').match(/\b[A-Z]{2,5}\s*([1-5])\d{2}\b/i);
  if (match) {
    return `${match[1]}00L`;
  }
  return '100L';
}

function normalizeTime24(raw: string): string {
  const trimmed = String(raw || '').trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return '09:00';
  let hour = Number(match[1]);
  const minute = match[2] || '00';
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

const MONTH_INDEX_BY_ABBR: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

export function parseChecklistDate(rawDate: string, defaultYear = 2026): string {
  const cleaned = String(rawDate || '').trim();
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return cleaned;

  const dayMonthMatch = cleaned.match(
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)?\s*(\d{1,2})\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?/i
  );
  if (dayMonthMatch) {
    const day = Number(dayMonthMatch[1]);
    const monthAbbr = dayMonthMatch[2].slice(0, 3).toUpperCase();
    const year = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : defaultYear;
    const month = MONTH_INDEX_BY_ABBR[monthAbbr] || 11;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return `${defaultYear}-11-02`;
}

export function parseChecklistSessionTime(rawSession: string): {
  time: string;
  endTime?: string;
  sessionLabel: string;
  timeUnspecified: boolean;
} {
  const normalized = String(rawSession || '')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = normalized.toLowerCase();

  if (lower.includes('ced day') || lower.includes('no time printed')) {
    return {
      time: '09:00',
      endTime: '11:30',
      sessionLabel: normalized || 'CED day (no time printed)',
      timeUnspecified: true,
    };
  }

  if (lower.includes('time not printed')) {
    const isAfternoon = lower.includes('afternoon');
    return {
      time: isAfternoon ? '13:30' : '09:00',
      endTime: isAfternoon ? '16:00' : '11:30',
      sessionLabel: normalized,
      timeUnspecified: true,
    };
  }

  const explicitTimeMatch = normalized.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))\b/i);
  if (explicitTimeMatch) {
    const start24 = normalizeTime24(explicitTimeMatch[1]);
    const [h, m] = start24.split(':').map(Number);
    const endMinutes = h * 60 + m + 150; // 2.5h standard exam slot
    const endH = Math.floor(endMinutes / 60) % 24;
    const endM = endMinutes % 60;
    const endTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    return {
      time: start24,
      endTime,
      sessionLabel: normalized,
      timeUnspecified: false,
    };
  }

  if (lower.includes('evening')) {
    return {
      time: '15:00',
      endTime: '17:30',
      sessionLabel: normalized || 'Evening 3pm',
      timeUnspecified: false,
    };
  }
  if (lower.includes('afternoon')) {
    return {
      time: '13:30',
      endTime: '16:00',
      sessionLabel: normalized || 'Afternoon 1:30pm',
      timeUnspecified: false,
    };
  }
  return {
    time: '09:00',
    endTime: '11:30',
    sessionLabel: normalized || 'Morning 9am',
    timeUnspecified: false,
  };
}

interface PdfPositionedItem {
  str: string;
  x: number;
  y: number;
}

const DATE_CELL_REGEX = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\d{1,2}\s+[A-Za-z]{3}$/i;
const COURSE_CODE_CELL_REGEX = /^[A-Z]{2,5}\s+\d{3}$/;
const LEVEL_HEADING_REGEX = /^([1-5]00)\s+LEVEL$/i;

/**
 * Parses a single page of the STE Department Checklist PDF using item coordinates.
 */
function parseChecklistPdfPageItems(
  items: PdfPositionedItem[],
  pageNumber: number,
  state: {
    currentDeptId?: string;
    currentDeptName?: string;
    currentLevel: string;
    isUnassignedSection: boolean;
  }
): ImportedTimetableEntry[] {
  const nonEmpty = items
    .map((item) => ({
      str: String(item.str || '').trim(),
      x: Number(item.x || 0),
      y: Number(item.y || 0),
    }))
    .filter((item) => item.str.length > 0);

  // Page 1 is the cover summary table ("How to use: each department starts on a new page")
  if (
    pageNumber === 1 &&
    nonEmpty.some((item) => item.str.includes('Checklist by department'))
  ) {
    return [];
  }

  // Group items by approximate y-line (within 3pt tolerance), sorted top-to-bottom (y descending)
  const sortedByY = [...nonEmpty].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; tokens: PdfPositionedItem[] }[] = [];

  for (const token of sortedByY) {
    // Skip page header banner at y < 40
    if (token.y < 40) continue;
    const existingLine = lines.find((line) => Math.abs(line.y - token.y) <= 3);
    if (existingLine) {
      existingLine.tokens.push(token);
      existingLine.tokens.sort((a, b) => a.x - b.x);
    } else {
      lines.push({ y: token.y, tokens: [token] });
    }
  }

  const parsedEntries: ImportedTimetableEntry[] = [];
  let activeRow: {
    rawDate: string;
    sessionParts: string[];
    courseCode: string;
    titleParts: string[];
    unitParts: string[];
    optionNoteParts: string[];
    levelRowParts: string[];
    studentsParts: string[];
    level: string;
    deptId?: string;
    deptName?: string;
    unassigned: boolean;
  } | null = null;

  const flushActiveRow = () => {
    if (!activeRow || !activeRow.courseCode) {
      activeRow = null;
      return;
    }

    const courseCode = activeRow.courseCode.replace(/\s+/g, ' ').trim().toUpperCase();
    const date = parseChecklistDate(activeRow.rawDate, 2026);
    const sessionRaw = activeRow.sessionParts.join(' ').replace(/\s+/g, ' ').trim();
    const sessionParsed = parseChecklistSessionTime(sessionRaw);

    if (activeRow.unassigned) {
      const levelRaw = activeRow.levelRowParts.join('').trim();
      const normalizedLevel = /^[1-5]00$/.test(levelRaw)
        ? `${levelRaw}L`
        : inferLevelFromCode(courseCode);
      const studentsRaw = activeRow.studentsParts.join('').trim();
      const studentsCount = /^\d+$/.test(studentsRaw) ? Number(studentsRaw) : null;

      parsedEntries.push({
        courseCode,
        title: courseCode,
        date,
        rawDateLabel: activeRow.rawDate,
        time: sessionParsed.time,
        endTime: sessionParsed.endTime,
        sessionLabel: sessionParsed.sessionLabel,
        timeUnspecified: sessionParsed.timeUnspecified,
        level: normalizedLevel,
        levels: [normalizedLevel],
        options: [],
        scope: 'unclassified',
        units: null,
        unitsVerified: false,
        sourcePage: pageNumber,
        sourceNotes: ['No department found in the curriculum PDF'],
        unassignedDepartment: true,
        studentsCount,
      });
      activeRow = null;
      return;
    }

    const title =
      activeRow.titleParts.join(' ').replace(/\s+/g, ' ').trim() || courseCode;
    const unitRaw = activeRow.unitParts.join('').trim();
    const units = /^\d+$/.test(unitRaw) ? Number(unitRaw) : null;
    const unitsVerified = units !== null && unitRaw !== '?';

    // Reconstruct option/notes text: join wrapped option continuations (e.g. ending with "And" / "&" / "/")
    // while keeping distinct option lines ("Art Education", "Art History", etc.) on separate lines.
    const mergedOptionLines: string[] = [];
    for (const part of activeRow.optionNoteParts) {
      const trimmedPart = part.trim();
      if (!trimmedPart) continue;
      const prev = mergedOptionLines[mergedOptionLines.length - 1];
      const isKnownNote = /^(?:Listed in 2\+ slots|Level differs from PDF|—|-)$/i.test(
        trimmedPart
      );
      const startsNewExplicitOption = /^Option\s+[A-Z0-9]+\s*:/i.test(trimmedPart);
      const prevNeedsContinuation =
        prev &&
        !isKnownNote &&
        !startsNewExplicitOption &&
        (/(?:\band|\b&|\/|:)$/i.test(prev) ||
          /^(?:Biotechnology|Environmental Biology|Automechanics|Electronics|Woodwork|Technology)$/i.test(
            trimmedPart
          ));
      if (prevNeedsContinuation) {
        mergedOptionLines[mergedOptionLines.length - 1] = `${prev} ${trimmedPart}`;
      } else {
        mergedOptionLines.push(trimmedPart);
      }
    }
    const rawOptionAndNotes = mergedOptionLines.join('\n');
    const { options, notes } = parseOptionAndNotesCell(rawOptionAndNotes);

    const scope: 'general' | 'option-specific' | 'unclassified' =
      options.length > 0 ? 'option-specific' : 'general';

    parsedEntries.push({
      departmentId: activeRow.deptId,
      departmentName: activeRow.deptName,
      courseCode,
      title,
      date,
      rawDateLabel: activeRow.rawDate,
      time: sessionParsed.time,
      endTime: sessionParsed.endTime,
      sessionLabel: sessionParsed.sessionLabel,
      timeUnspecified: sessionParsed.timeUnspecified,
      level: activeRow.level,
      levels: [activeRow.level],
      ...(options.length === 1 ? { option: options[0] } : {}),
      options,
      scope,
      units,
      unitsVerified,
      sourcePage: pageNumber,
      sourceNotes: notes,
      unassignedDepartment: false,
    });
    activeRow = null;
  };

  for (const line of lines) {
    const fullLineText = line.tokens
      .map((t) => t.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!fullLineText) continue;

    // Detect unassigned section heading (Pages 25-26)
    if (
      fullLineText.includes(
        'Timetable entries with NO department found in the curriculum PDF'
      )
    ) {
      flushActiveRow();
      state.isUnassignedSection = true;
      state.currentDeptId = undefined;
      state.currentDeptName = undefined;
      continue;
    }

    // Skip instructional sub-lines or table header rows
    if (
      fullLineText.startsWith('Second Semester Exam Timetable 2025/2026') ||
      fullLineText.startsWith('These course codes are on the timetable') ||
      (fullLineText.includes('Session / time') && fullLineText.includes('Course')) ||
      fullLineText === 'e'
    ) {
      continue;
    }

    // Detect Level heading ("100 LEVEL", "200 LEVEL", "300 LEVEL", "400 LEVEL")
    const levelMatch = fullLineText.match(LEVEL_HEADING_REGEX);
    if (levelMatch) {
      flushActiveRow();
      state.currentLevel = `${levelMatch[1]}L`;
      continue;
    }

    // Detect Department heading at left margin (x < 60) when not a date or level
    if (
      line.tokens.length === 1 &&
      line.tokens[0].x <= 60 &&
      !DATE_CELL_REGEX.test(fullLineText)
    ) {
      const spec = resolveDepartmentSpec(fullLineText);
      if (spec) {
        flushActiveRow();
        state.isUnassignedSection = false;
        state.currentDeptId = spec.id;
        state.currentDeptName = spec.name;
        continue;
      }
    }

    // Check if this line starts a new exam row (has a Date token around x = 70..90)
    const dateToken = line.tokens.find(
      (t) => t.x >= 65 && t.x <= 95 && DATE_CELL_REGEX.test(t.str)
    );

    if (dateToken) {
      flushActiveRow();
      activeRow = {
        rawDate: dateToken.str,
        sessionParts: [],
        courseCode: '',
        titleParts: [],
        unitParts: [],
        optionNoteParts: [],
        levelRowParts: [],
        studentsParts: [],
        level: state.currentLevel || '100L',
        deptId: state.currentDeptId,
        deptName: state.currentDeptName,
        unassigned: state.isUnassignedSection,
      };
    }

    if (!activeRow) continue;

    // Distribute tokens on this line into their respective columns by x-coordinate
    for (const token of line.tokens) {
      if (token === dateToken) continue;

      if (activeRow.unassigned) {
        // Unassigned table columns:
        // Session/time: x ~ 130..210
        // Course: x ~ 215..270
        // Level row: x ~ 275..320
        // Students: x ~ 325..375
        if (token.x >= 125 && token.x < 215) {
          activeRow.sessionParts.push(token.str);
        } else if (
          token.x >= 215 &&
          token.x < 275 &&
          COURSE_CODE_CELL_REGEX.test(token.str)
        ) {
          activeRow.courseCode = token.str;
        } else if (token.x >= 275 && token.x < 325) {
          activeRow.levelRowParts.push(token.str);
        } else if (token.x >= 325 && token.x < 380) {
          activeRow.studentsParts.push(token.str);
        }
      } else {
        // Department checklist table columns:
        // Session/time: x ~ 130..205
        // Course: x ~ 205..258
        // Title: x ~ 258..405
        // Unit: x ~ 405..430
        // Option(s) / note: x >= 430
        if (token.x >= 125 && token.x < 205) {
          activeRow.sessionParts.push(token.str);
        } else if (
          token.x >= 205 &&
          token.x < 260 &&
          COURSE_CODE_CELL_REGEX.test(token.str)
        ) {
          activeRow.courseCode = token.str;
        } else if (token.x >= 260 && token.x < 405) {
          activeRow.titleParts.push(token.str);
        } else if (token.x >= 405 && token.x < 432) {
          activeRow.unitParts.push(token.str);
        } else if (token.x >= 432) {
          activeRow.optionNoteParts.push(token.str);
        }
      }
    }
  }

  flushActiveRow();
  return parsedEntries;
}

/**
 * Extracts structured timetable entries from a PDF byte buffer using pdfjs-dist.
 * Automatically detects the multi-page STE Department Checklist table format and
 * falls back to line-based text parsing for generic PDF timetables.
 */
export async function extractExamTimetableFromPdfBytes(
  data: Uint8Array
): Promise<ImportedTimetableEntry[]> {
  const pdfjs = await getConfiguredPdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;

  try {
    const state = {
      currentDeptId: undefined as string | undefined,
      currentDeptName: undefined as string | undefined,
      currentLevel: '100L',
      isUnassignedSection: false,
    };

    const checklistEntries: ImportedTimetableEntry[] = [];
    let fullPlainText = '';

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const content = await getPageTextContent(page);
      const positionedItems: PdfPositionedItem[] = content.items
        .filter((item: any) => item && typeof item.str === 'string')
        .map((item: any) => ({
        str: String(item.str || ''),
        x: Number(item.transform?.[4] || 0),
        y: Number(item.transform?.[5] || 0),
      }));

      const pageChecklistEntries = parseChecklistPdfPageItems(
        positionedItems,
        pageNum,
        state
      );
      checklistEntries.push(...pageChecklistEntries);

      fullPlainText += `${positionedItems.map((i) => i.str).join(' ')}\n`;
    }

    if (checklistEntries.length > 0) {
      return checklistEntries;
    }

    return parseTimetableText(fullPlainText);
  } finally {
    await doc.destroy().catch(() => {});
  }
}

/**
 * Parses plain text, CSV, or checklist lines into ImportedTimetableEntry items.
 */
export function parseTimetableText(
  text: string,
  defaultDepartmentId?: string
): ImportedTimetableEntry[] {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const results: ImportedTimetableEntry[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  let currentDeptId = defaultDepartmentId;
  let currentDeptName: string | undefined;
  let currentLevel = '100L';
  let currentStickyDate: string | undefined;
  let isUnassignedSection = false;

  for (const line of lines) {
    if (
      line.includes('Timetable entries with NO department found in the curriculum PDF')
    ) {
      isUnassignedSection = true;
      currentDeptId = undefined;
      currentDeptName = undefined;
      continue;
    }

    const levelHeading = line.match(/^([1-5]00)\s*LEVEL$/i);
    if (levelHeading) {
      currentLevel = `${levelHeading[1]}L`;
      continue;
    }

    const deptSpec = resolveDepartmentSpec(line);
    if (deptSpec && !/\b[A-Z]{2,5}\s*\d{3}\b/.test(line)) {
      isUnassignedSection = false;
      currentDeptId = deptSpec.id;
      currentDeptName = deptSpec.name;
      continue;
    }

    // Support standalone date header lines (e.g. "Monday, 2 Nov 2026" or "2026-11-02")
    if (!/\b[A-Z]{2,5}\s*\d{3}\b/i.test(line)) {
      const headerIso = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      const headerChecklist = line.match(
        /\b((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day|sday|nesday|rsday|urday)?[,\s]+\d{1,2}\s+[A-Za-z]{3,9}(?:\s+\d{4})?)\b/i
      );
      if (headerIso) {
        currentStickyDate = headerIso[1];
        continue;
      }
      if (headerChecklist) {
        const cleanedHeader = headerChecklist[1].replace(
          /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+/i,
          (m) => `${m.slice(0, 3)} `
        );
        currentStickyDate = parseChecklistDate(cleanedHeader, 2026);
        continue;
      }
    }

    const codeMatch = line.match(/\b([A-Z]{2,5}\s*\d{3})\b/i);
    if (!codeMatch) continue;
    const courseCode = codeMatch[1].toUpperCase().replace(/\s+/g, ' ');

    // Support both YYYY-MM-DD and "Mon 2 Nov" date strings
    const isoDateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const checklistDateMatch = line.match(
      /\b((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\d{1,2}\s+[A-Za-z]{3})\b/i
    );
    const hasExplicitDate = Boolean(isoDateMatch || checklistDateMatch || currentStickyDate);
    const date = isoDateMatch
      ? isoDateMatch[1]
      : checklistDateMatch
      ? parseChecklistDate(checklistDateMatch[1], 2026)
      : currentStickyDate || todayIso;

    // Check for session labels or explicit times
    const sessionMatch = line.match(
      /\b(Morning\s+9am|Afternoon\s+1:30pm|Afternoon\s+12pm|Evening\s+3pm|Afternoon\s*\(time\s+not\s+printed\)|CED\s+day\s*\(no\s+time\s+printed\))\b/i
    );
    const timeMatches = [
      ...line.matchAll(/\b(\d{1,2}(?:[:.]\d{2})\s*(?:AM|PM)?|\d{1,2}\s*(?:AM|PM))\b/gi),
    ].map((m) => normalizeTime24(m[1]));

    const sessionInfo = sessionMatch
      ? parseChecklistSessionTime(sessionMatch[1])
      : {
          time: timeMatches[0] || '09:00',
          endTime: timeMatches[1] || undefined,
          sessionLabel: undefined,
          timeUnspecified: timeMatches.length === 0,
        };

    const level = currentLevel || inferLevelFromCode(courseCode);
    const { options, notes } = parseOptionAndNotesCell(line);
    if (!hasExplicitDate) {
      notes.push('Exam date could not be reliably extracted from the document');
    }

    const cleanedTitle = line
      .replace(codeMatch[0], '')
      .replace(isoDateMatch?.[0] || '', '')
      .replace(checklistDateMatch?.[0] || '', '')
      .replace(sessionMatch?.[0] || '', '')
      .replace(/\b\d{1,2}[:.]\d{2}\s*(?:AM|PM)?\b/gi, '')
      .replace(/Option\s+[A-Z0-9]+\s*:[^|;]+/gi, '')
      .replace(/Listed in 2\+ slots/gi, '')
      .replace(/Level differs from PDF/gi, '')
      .replace(/^[\s\-–—,:|]+|[\s\-–—,:|]+$/g, '')
      .trim();

    results.push({
      departmentId: isUnassignedSection ? undefined : currentDeptId,
      departmentName: isUnassignedSection ? undefined : currentDeptName,
      courseCode,
      title: cleanedTitle || courseCode,
      date,
      rawDateLabel: checklistDateMatch?.[1],
      time: sessionInfo.time,
      ...(sessionInfo.endTime ? { endTime: sessionInfo.endTime } : {}),
      ...(sessionInfo.sessionLabel ? { sessionLabel: sessionInfo.sessionLabel } : {}),
      dateUnspecified: !hasExplicitDate,
      timeUnspecified: sessionInfo.timeUnspecified,
      level,
      levels: [level],
      ...(options.length === 1 ? { option: options[0] } : {}),
      options,
      scope: isUnassignedSection
        ? 'unclassified'
        : options.length > 0
        ? 'option-specific'
        : 'general',
      sourceNotes: notes,
      unassignedDepartment: isUnassignedSection,
    });
  }

  return results;
}

export async function extractExamTimetableFromFile(
  file: File,
  defaultDepartmentId?: string
): Promise<ImportedTimetableEntry[]> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extracted = await extractExamTimetableFromPdfBytes(bytes);
    if (defaultDepartmentId) {
      return extracted.map((item) =>
        !item.departmentId && !item.unassignedDepartment
          ? { ...item, departmentId: defaultDepartmentId }
          : item
      );
    }
    return extracted;
  }

  const rawText = await file.text();
  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && item.courseCode)
          .map((item) => {
            const courseCode = String(item.courseCode).toUpperCase().trim();
            const level = String(item.level || inferLevelFromCode(courseCode));
            const levels = Array.isArray(item.levels)
              ? item.levels.map(String)
              : [level];
            const options = Array.isArray(item.options)
              ? item.options.map(String)
              : item.option
              ? [String(item.option)]
              : [];
            return {
              departmentId: item.departmentId || defaultDepartmentId,
              departmentName: item.departmentName,
              courseCode,
              title: String(item.title || item.courseTitle || courseCode).trim(),
              date: String(item.date || new Date().toISOString().slice(0, 10)),
              time: String(item.time || item.startTime || '09:00'),
              ...(item.endTime ? { endTime: String(item.endTime) } : {}),
              level,
              levels,
              ...(options.length === 1 ? { option: options[0] } : {}),
              options,
              scope:
                item.scope ||
                (item.unassignedDepartment
                  ? 'unclassified'
                  : options.length > 0
                  ? 'option-specific'
                  : 'general'),
              unassignedDepartment: Boolean(item.unassignedDepartment),
              sourceNotes: Array.isArray(item.sourceNotes) ? item.sourceNotes : [],
            };
          });
      }
    } catch {
      // Fall back to line-based parsing
    }
  }

  return parseTimetableText(rawText, defaultDepartmentId);
}

function normalizeOptionsKey(
  optionsOrResult?: string[] | { options?: string[] } | null
): string {
  const list = Array.isArray(optionsOrResult)
    ? optionsOrResult
    : Array.isArray(optionsOrResult?.options)
    ? optionsOrResult.options
    : [];
  return [...list]
    .map((o) => String(o).trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join('|');
}

/**
 * Reconciles incoming timetable entries against existing department timetables.
 * Detects exact duplicates, schedule changes (updated date/time), multi-slot exams,
 * unassigned department rows, and ambiguous rows requiring admin attention.
 */
export function reconcileTimetableImport(params: {
  incomingEntries: ImportedTimetableEntry[];
  existingExamsByDept: Record<string, Exam[]>;
  defaultDepartmentId?: string;
  resolveDepartmentDocId?: (deptIdOrName: string) => { id: string; name: string } | undefined;
}): TimetableReconciliationReport {
  const {
    incomingEntries,
    existingExamsByDept,
    defaultDepartmentId,
    resolveDepartmentDocId,
  } = params;

  // Count how many times each (deptId, courseCode) appears in incoming batch to detect multi-slot courses
  const incomingSlotCounts = new Map<string, number>();
  for (const entry of incomingEntries) {
    const rawDept = entry.unassignedDepartment
      ? '__unassigned__'
      : entry.departmentId || entry.departmentName || defaultDepartmentId || '';
    const resolved = rawDept && rawDept !== '__unassigned__' && resolveDepartmentDocId
      ? resolveDepartmentDocId(rawDept)?.id || rawDept
      : rawDept;
    const key = `${resolved}::${entry.courseCode.replace(/\s+/g, ' ').trim().toUpperCase()}`;
    incomingSlotCounts.set(key, (incomingSlotCounts.get(key) || 0) + 1);
  }

  const items: ReconciledTimetableItem[] = [];

  incomingEntries.forEach((incoming, idx) => {
    const normalizedCode = incoming.courseCode.replace(/\s+/g, ' ').trim().toUpperCase();
    const warnings: string[] = [];

    if (incoming.sourceNotes && incoming.sourceNotes.length > 0) {
      warnings.push(...incoming.sourceNotes);
    }
    if (
      incoming.dateUnspecified &&
      !warnings.some((w) => w.toLowerCase().includes('exam date could not be reliably extracted'))
    ) {
      warnings.push('Exam date could not be reliably extracted from the document');
    }
    if (incoming.timeUnspecified) {
      warnings.push('Exam time was not printed on the source timetable');
    }
    if (incoming.unitsVerified === false && !incoming.unassignedDepartment) {
      warnings.push('Credit units (?) are unverified in the source document');
    }

    // 1. Check if unassigned department
    if (incoming.unassignedDepartment && !incoming.departmentId) {
      items.push({
        id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
        incoming,
        targetDepartmentId: '',
        targetDepartmentName: 'Unassigned (No Department in PDF)',
        status: 'unassigned',
        recommendedAction: 'stage_unassigned',
        selectedAction: 'stage_unassigned',
        warnings: warnings.length
          ? warnings
          : ['No department found in curriculum PDF — assign a department or keep staged'],
      });
      return;
    }

    const rawDept = incoming.departmentId || incoming.departmentName || defaultDepartmentId || '';
    const resolvedDept =
      rawDept && resolveDepartmentDocId ? resolveDepartmentDocId(rawDept) : undefined;
    const targetDepartmentId = resolvedDept?.id || rawDept;
    const targetDepartmentName =
      resolvedDept?.name ||
      incoming.departmentName ||
      resolveDepartmentSpec(rawDept)?.name ||
      rawDept ||
      'Selected Department';

    const existingList = existingExamsByDept[targetDepartmentId] || [];
    const incomingLevels = getExamLevels(incoming);
    const incomingOptions = getExamOptions(incoming);
    const incomingOptKey = normalizeOptionsKey(incomingOptions);

    const batchSlotCount =
      incomingSlotCounts.get(`${targetDepartmentId}::${normalizedCode}`) || 1;
    const isMarkedMultiSlot =
      batchSlotCount > 1 ||
      Boolean(
        incoming.sourceNotes?.some((n) =>
          n.toLowerCase().includes('listed in 2+ slots')
        )
      );

    // Find matching existing exams in the same department with the same course code
    const sameCodeExams = existingList.filter(
      (ex) => ex.courseCode.replace(/\s+/g, ' ').trim().toUpperCase() === normalizedCode
    );

    // Check for exact duplicate (same code, date, time, overlapping level, and same option scope)
    const exactMatch = sameCodeExams.find((ex) => {
      const exLevels = getExamLevels(ex);
      const levelMatch =
        incomingLevels.length === 0 ||
        exLevels.length === 0 ||
        incomingLevels.some((l) => exLevels.includes(l));
      const exOptKey = normalizeOptionsKey(getExamOptions(ex));
      return (
        ex.date === incoming.date &&
        ex.time === incoming.time &&
        levelMatch &&
        exOptKey === incomingOptKey
      );
    });

    if (exactMatch) {
      items.push({
        id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
        incoming,
        targetDepartmentId,
        targetDepartmentName,
        status: 'exact_duplicate',
        recommendedAction: 'skip',
        selectedAction: 'skip',
        existingMatch: exactMatch,
        existingMatchKey: getExamKey(exactMatch),
        diffSummary: 'Identical date, time, level, and option already exist in timetable',
        warnings,
      });
      return;
    }

    // Check for same course + level + option scope with a changed date/time
    const scheduleChangeMatch = sameCodeExams.find((ex) => {
      const exLevels = getExamLevels(ex);
      const levelMatch =
        incomingLevels.length === 0 ||
        exLevels.length === 0 ||
        incomingLevels.some((l) => exLevels.includes(l));
      const exOptKey = normalizeOptionsKey(getExamOptions(ex));
      const sameSubject = areCourseTitlesSameSubject(ex.title, incoming.title);
      return levelMatch && exOptKey === incomingOptKey && sameSubject;
    });

    if (scheduleChangeMatch && !isMarkedMultiSlot) {
      const changes: string[] = [];
      if (scheduleChangeMatch.date !== incoming.date) {
        changes.push(`Date: ${scheduleChangeMatch.date} → ${incoming.date}`);
      }
      if (scheduleChangeMatch.time !== incoming.time) {
        changes.push(`Time: ${scheduleChangeMatch.time} → ${incoming.time}`);
      }
      if (
        incoming.venue &&
        scheduleChangeMatch.venue &&
        scheduleChangeMatch.venue !== incoming.venue
      ) {
        changes.push(`Venue: ${scheduleChangeMatch.venue} → ${incoming.venue}`);
      }

      items.push({
        id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
        incoming,
        targetDepartmentId,
        targetDepartmentName,
        status: 'schedule_change',
        recommendedAction: 'update',
        selectedAction: 'update',
        existingMatch: scheduleChangeMatch,
        existingMatchKey: getExamKey(scheduleChangeMatch),
        diffSummary:
          changes.join(' · ') ||
          `Updated schedule (${incoming.date} at ${incoming.time})`,
        warnings,
      });
      return;
    }

    if (isMarkedMultiSlot) {
      if (
        !warnings.some((w) => w.toLowerCase().includes('2+ slots'))
      ) {
        warnings.push('Course appears in multiple timetable slots');
      }
      items.push({
        id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
        incoming,
        targetDepartmentId,
        targetDepartmentName,
        status: 'multi_slot',
        recommendedAction: 'keep_both',
        selectedAction: 'keep_both',
        existingMatch: scheduleChangeMatch,
        existingMatchKey: scheduleChangeMatch
          ? getExamKey(scheduleChangeMatch)
          : undefined,
        diffSummary: scheduleChangeMatch
          ? `Additional slot alongside ${scheduleChangeMatch.date} (${scheduleChangeMatch.time})`
          : `Multiple exam slots in import (${incoming.date} at ${incoming.time})`,
        warnings,
      });
      return;
    }

    if (warnings.length > 0) {
      const defaultActionForAmbiguous: ReconciliationAction = incoming.dateUnspecified
        ? 'skip'
        : 'create';
      items.push({
        id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
        incoming,
        targetDepartmentId,
        targetDepartmentName,
        status: 'ambiguous',
        recommendedAction: defaultActionForAmbiguous,
        selectedAction: defaultActionForAmbiguous,
        warnings,
      });
      return;
    }

    items.push({
      id: `reconcile_${idx}_${normalizedCode.replace(/\s+/g, '_')}`,
      incoming,
      targetDepartmentId,
      targetDepartmentName,
      status: 'new',
      recommendedAction: 'create',
      selectedAction: 'create',
      warnings,
    });
  });

  const summary = {
    totalIncoming: items.length,
    newCount: items.filter((i) => i.status === 'new').length,
    exactDuplicateCount: items.filter((i) => i.status === 'exact_duplicate').length,
    scheduleChangeCount: items.filter((i) => i.status === 'schedule_change').length,
    multiSlotCount: items.filter((i) => i.status === 'multi_slot').length,
    unassignedCount: items.filter((i) => i.status === 'unassigned').length,
    ambiguousCount: items.filter((i) => i.status === 'ambiguous').length,
  };

  return { items, summary };
}

/**
 * Safely applies reconciled import decisions to an existing department's Exam[] array
 * without deleting or overwriting unrelated existing exams.
 */
export function applyTimetableReconciliationToDepartmentExams(
  existingExams: Exam[],
  reconciledItemsForDept: ReconciledTimetableItem[],
  importBatchId?: string
): {
  exams: Exam[];
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const result = existingExams.map((ex) => ({ ...ex }));
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  const toCleanExam = (
    incoming: ImportedTimetableEntry,
    fallback?: Exam
  ): Exam => {
    const levels = getExamLevelLabels(incoming);
    const options = getExamOptions(incoming).options;
    return {
      ...(fallback || {}),
      courseCode: incoming.courseCode.replace(/\s+/g, ' ').trim().toUpperCase(),
      title:
        incoming.title && incoming.title !== incoming.courseCode
          ? incoming.title
          : fallback?.title || incoming.courseCode,
      date: incoming.date,
      time: incoming.time,
      ...(incoming.endTime || fallback?.endTime
        ? { endTime: incoming.endTime || fallback?.endTime }
        : {}),
      ...(incoming.venue || fallback?.venue
        ? { venue: incoming.venue || fallback?.venue }
        : {}),
      level: levels[0] || incoming.level || fallback?.level || '100L',
      levels,
      ...(options.length === 1 ? { option: options[0] } : { option: undefined }),
      options,
      scope:
        incoming.scope ||
        (options.length > 0 ? 'option-specific' : 'general'),
      ...(incoming.sessionLabel ? { sessionLabel: incoming.sessionLabel } : {}),
      ...(incoming.timeUnspecified !== undefined
        ? { timeUnspecified: incoming.timeUnspecified }
        : {}),
      // NOTE: `units` and `unitsVerified` are display/checklist reference ONLY and must NEVER be written to timetable records
      ...(incoming.sourcePage !== undefined
        ? { sourcePage: incoming.sourcePage }
        : {}),
      ...(incoming.sourceNotes?.length
        ? { sourceNotes: incoming.sourceNotes }
        : {}),
      ...(importBatchId ? { importBatchId } : {}),
    };
  };

  for (const item of reconciledItemsForDept) {
    const action = item.selectedAction;
    if (action === 'skip' || action === 'stage_unassigned') {
      skippedCount += 1;
      continue;
    }

    if ((action === 'update' || action === 'replace') && item.existingMatch) {
      const matchIdx = result.findIndex(
        (ex) => getExamKey(ex) === getExamKey(item.existingMatch!)
      );
      if (matchIdx >= 0) {
        result[matchIdx] = toCleanExam(
          item.incoming,
          action === 'update' ? result[matchIdx] : undefined
        );
        updatedCount += 1;
        continue;
      }
    }

    // 'create' or 'keep_both' (or fallback if existingMatch wasn't found)
    const candidate = toCleanExam(item.incoming);
    const incomingOptKey = normalizeOptionsKey(getExamOptions(candidate));
    const incomingLevels = getExamLevels(candidate);

    const alreadyIdentical = result.some((ex) => {
      const exLevels = getExamLevels(ex);
      const levelMatch =
        incomingLevels.length === 0 ||
        exLevels.length === 0 ||
        incomingLevels.some((l) => exLevels.includes(l));
      return (
        ex.courseCode === candidate.courseCode &&
        ex.date === candidate.date &&
        ex.time === candidate.time &&
        levelMatch &&
        normalizeOptionsKey(getExamOptions(ex)) === incomingOptKey
      );
    });

    if (alreadyIdentical) {
      skippedCount += 1;
      continue;
    }

    result.push(candidate);
    createdCount += 1;
  }

  // Sort chronologically by date then start time then courseCode
  result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) ||
      a.courseCode.localeCompare(b.courseCode)
  );

  return { exams: result, createdCount, updatedCount, skippedCount };
}
