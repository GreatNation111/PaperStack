import { courseCodeFromMessage } from './cache.js';

/**
 * Read-only Stacky tools. Routing and trimming are pure.
 * Firestore reads live in toolData.ts.
 */

export const STACKY_TOOL_NAMES = [
  'list_departments',
  'get_department_courses',
  'find_papers',
  'get_repeated_questions',
  'get_my_timetable',
  'get_my_plan',
] as const;

export type StackyToolName = (typeof STACKY_TOOL_NAMES)[number];

export const STACKY_PERSONAL_TOOLS = new Set<StackyToolName>(['get_my_timetable', 'get_my_plan']);

export const STACKY_MAX_TOOL_CALLS = 3;

const PERSONAL = /\b(my timetable|my exams?|my plan|my pro|am i pro|on pro|stacky left|explanations left|what(?:'s| is) on (?:today|tomorrow)|when is my)\b/i;

export function asksAboutSelf(message: string): boolean {
  return PERSONAL.test(message);
}

const CATALOG = /\b(how many courses|which courses|what courses|departments?|papers? for|find (?:a )?paper|past papers|repeated questions?|what papers)\b/i;

export function toolsForMessage(message: string): StackyToolName[] {
  const text = message.trim();
  if (!text) return [];
  const personal = asksAboutSelf(text);
  const catalog = CATALOG.test(text) || /\b(offer|offers|run|runs)\b/i.test(text) && /\b(courses?|papers?)\b/i.test(text);
  const code = courseCodeFromMessage(text);
  if (!personal && !catalog && !code) return [];
  const names: StackyToolName[] = [];
  if (catalog || /\bdepartment/i.test(text)) {
    names.push('list_departments', 'get_department_courses', 'find_papers', 'get_repeated_questions');
  } else if (/\bpapers?\b/i.test(text) || code) {
    names.push('find_papers');
    if (code) names.push('get_repeated_questions');
  }
  if (personal && /\b(timetable|exam|tomorrow|today|this week)\b/i.test(text)) names.push('get_my_timetable');
  if (personal && /\b(plan|pro|premium|expir|left|explanations)\b/i.test(text)) names.push('get_my_plan');
  if (personal && !names.some((name) => STACKY_PERSONAL_TOOLS.has(name))) {
    names.push('get_my_timetable', 'get_my_plan');
  }
  return [...new Set(names)];
}

export interface StackyToolDeclaration {
  name: StackyToolName;
  description: string;
  parameters: Record<string, unknown>;
}

const DECLARATIONS: Record<StackyToolName, StackyToolDeclaration> = {
  list_departments: {
    name: 'list_departments',
    description: 'List departments PaperStack has past papers for. Read only.',
    parameters: { type: 'object', properties: {} },
  },
  get_department_courses: {
    name: 'get_department_courses',
    description: 'Courses saved for one department. Pass the department name or short name, such as Industrial Tech. Read only. If empty, say we do not have it yet.',
    parameters: {
      type: 'object',
      properties: {
        department: { type: 'string', description: 'Department name or short name.' },
      },
      required: ['department'],
    },
  },
  find_papers: {
    name: 'find_papers',
    description: 'Find past papers by course code or a short query. Returns course, year, and paper id. Read only.',
    parameters: {
      type: 'object',
      properties: {
        courseCode: { type: 'string', description: 'Course code such as MTH 114.' },
        query: { type: 'string', description: 'A short course name or code when courseCode is empty.' },
      },
    },
  },
  get_repeated_questions: {
    name: 'get_repeated_questions',
    description: 'Published repeated-question notes for one course. Pass courseId or courseCode. Read only.',
    parameters: {
      type: 'object',
      properties: {
        courseId: { type: 'string' },
        courseCode: { type: 'string' },
      },
    },
  },
  get_my_timetable: {
    name: 'get_my_timetable',
    description: 'The signed-in student timetable only. Call this only when they ask about their own exams.',
    parameters: {
      type: 'object',
      properties: {
        range: { type: 'string', enum: ['today', 'tomorrow', 'this_week'] },
      },
      required: ['range'],
    },
  },
  get_my_plan: {
    name: 'get_my_plan',
    description: 'The signed-in student Pro status, plan, expiry, and Stacky explanations left today. Call this only when they ask about their own plan.',
    parameters: { type: 'object', properties: {} },
  },
};

export function toolDeclarations(names: StackyToolName[]): StackyToolDeclaration[] {
  return names.map((name) => DECLARATIONS[name]).filter(Boolean);
}

export function isStackyToolName(value: string): value is StackyToolName {
  return (STACKY_TOOL_NAMES as readonly string[]).includes(value);
}

export type ToolCallCheck =
  | { ok: true; name: StackyToolName; args: Record<string, unknown> }
  | { ok: false; error: string };

function asArgs(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? value as Record<string, unknown> : {};
}

/** Personal tools ignore a uid in the arguments and always use the signed-in student. */
export function requestedOtherAccount(args: Record<string, unknown>, uid: string): boolean {
  const requested = String(args.uid || args.userId || '').trim();
  return Boolean(requested) && requested !== uid;
}

export function evaluateToolCall(name: string, rawArgs: unknown, message: string): ToolCallCheck {
  if (!isStackyToolName(name)) return { ok: false, error: 'That lookup is not available.' };
  if (STACKY_PERSONAL_TOOLS.has(name) && !asksAboutSelf(message)) {
    return { ok: false, error: 'Only when the student asks about their own timetable or plan.' };
  }
  const args = asArgs(rawArgs);
  if (name === 'get_department_courses' && !String(args.department || '').trim()) {
    return { ok: false, error: 'Name the department.' };
  }
  if (name === 'find_papers' && !String(args.courseCode || '').trim() && !String(args.query || '').trim()) {
    return { ok: false, error: 'Give a course code or a short query.' };
  }
  if (name === 'get_repeated_questions' && !String(args.courseId || '').trim() && !String(args.courseCode || '').trim()) {
    return { ok: false, error: 'Give a course id or course code.' };
  }
  if (name === 'get_my_timetable') {
    const range = String(args.range || 'this_week');
    if (range !== 'today' && range !== 'tomorrow' && range !== 'this_week') {
      return { ok: false, error: 'Range must be today, tomorrow, or this_week.' };
    }
    args.range = range;
  }
  return { ok: true, name, args };
}

export function normLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function departmentMatches(query: string, department: { name?: string; code?: string }): boolean {
  const wanted = normLabel(query);
  if (!wanted) return false;
  const name = normLabel(department.name || '');
  const code = normLabel(department.code || '').replace(/\s/g, '');
  const compact = wanted.replace(/\s/g, '');
  if (code && (code === compact || compact === code)) return true;
  if (!name) return false;
  if (name === wanted || name.includes(wanted) || wanted.includes(name)) return true;
  const wantedTokens = wanted.split(' ').filter((token) => token.length > 2);
  const nameTokens = name.split(' ').filter((token) => token.length > 2);
  if (!wantedTokens.length || !nameTokens.length) return false;
  return wantedTokens.every((token) => nameTokens.some((part) => part.startsWith(token) || token.startsWith(part)));
}

export interface TimetableEntry {
  date: string;
  courseCode: string;
  title: string;
  time: string;
}

export type TimetableRange = 'today' | 'tomorrow' | 'this_week';

function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function timetableInRange(entries: TimetableEntry[], range: TimetableRange, today: string): TimetableEntry[] {
  const start = range === 'tomorrow' ? addDays(today, 1) : today;
  const end = range === 'today' ? today : range === 'tomorrow' ? addDays(today, 1) : addDays(today, 6);
  return entries
    .filter((entry) => entry.date >= start && entry.date <= end)
    .sort((left, right) => left.date.localeCompare(right.date) || left.courseCode.localeCompare(right.courseCode))
    .slice(0, 12);
}

export function trimList<T>(items: T[], limit: number): { items: T[]; count: number; truncated: boolean } {
  return {
    items: items.slice(0, limit),
    count: items.length,
    truncated: items.length > limit,
  };
}

export function emptyToolResult(kind: string): Record<string, unknown> {
  return { empty: true, kind, note: 'Nothing saved for that yet.' };
}
