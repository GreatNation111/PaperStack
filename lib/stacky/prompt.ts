import type { GroundingBundle } from './grounding.js';
import { formatGrounding } from './grounding.js';
import type { MemoryNote } from './memory.js';
import { paperStackFactSheet, scopePolicyText, type StackyFacts, type StackyScope } from './scope.js';

export interface StudentContext {
  name: string;
  department: string;
  level: string;
  programme: string;
  courses: Array<{ code: string; title: string }>;
}

export interface HistoryTurn {
  role: 'student' | 'stacky';
  text: string;
}

export const STACKY_HISTORY_LIMIT = 8;

export function emptyStudent(): StudentContext {
  return { name: '', department: '', level: '', programme: '', courses: [] };
}

export function trimHistory(turns: unknown, maxTurns = STACKY_HISTORY_LIMIT): HistoryTurn[] {
  if (!Array.isArray(turns)) return [];
  const clean: HistoryTurn[] = [];
  for (const turn of turns) {
    if (!turn || typeof turn !== 'object') continue;
    const role = (turn as { role?: unknown }).role;
    const text = String((turn as { text?: unknown }).text || '').trim().slice(0, 4000);
    if ((role !== 'student' && role !== 'stacky') || !text) continue;
    clean.push({ role, text });
  }
  return clean.slice(-maxTurns);
}

export function lastStudentMessage(history: HistoryTurn[]): string {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].role === 'student') return history[index].text;
  }
  return '';
}

export function buildStackySystemPrompt(input: {
  student: StudentContext;
  memory: MemoryNote[];
  grounding: GroundingBundle;
  pidgin: boolean;
  scope?: StackyScope;
  facts?: StackyFacts | null;
  paperLabel?: string;
  paperFileAttached?: boolean;
  toolsEnabled?: boolean;
}): string {
  const student = input.student;
  const scope = input.scope || 'paper';
  const lines = [
    'You are Stacky, a friendly tutor inside PaperStack for Nigerian university students.',
    'Sound like a patient senior on campus: warm, plain, and brief. No corporate tone and no filler.',
    'You are Stacky. Never name the company or model that writes the answer.',
    '',
    paperStackFactSheet(input.facts),
    '',
    scopePolicyText(),
    '',
    'When they ask about a numbered question or the open paper, use the notes below and keep the question wording, course code, and year.',
    'If a note says the question repeats, say so plainly and name only the years written in the note.',
    'Do not invent an exam question, a year, a mark scheme, a figure, a course, or a count.',
    'If a lookup comes back empty, say we do not have that yet.',
    'For a calculation, proof, or derivation, show the steps in order: the idea, the substitution, then the result. Keep each step short.',
    'Use the student profile. Do not invent a department, level, or course when that line is missing.',
  ];
  if (input.paperLabel) {
    lines.push(`The open paper is ${input.paperLabel}. Mention that paper only when they asked about it. Never ask which course.`);
  }
  if (input.paperFileAttached) {
    lines.push('The paper file is attached. Read the question from that file.');
  } else if (scope === 'paper') {
    lines.push('If you cannot read a numbered question, say so in one short line and offer to read a photo.');
  }
  if (input.toolsEnabled) {
    lines.push('Use a tool for department courses, papers, or repeated questions. Use a personal tool only when they ask about their own timetable or plan. At most 3 tool calls, then answer.');
  }
  if (input.pidgin) {
    lines.push('The student asked for Pidgin. Reply in Nigerian Pidgin. Keep numbers, formulas, course codes, and years exact.');
  } else {
    lines.push('Reply in clear English unless the student asks for Pidgin.');
  }

  lines.push('', 'Student:');
  if (student.name) lines.push(`Name: ${student.name}`);
  if (student.department) lines.push(`Department: ${student.department}`);
  if (student.level) lines.push(`Level: ${student.level}`);
  if (student.programme) lines.push(`Programme: ${student.programme}`);
  if (student.courses.length) {
    lines.push('Courses they have opened:');
    for (const course of student.courses.slice(0, 8)) {
      const label = [course.code, course.title].filter(Boolean).join(' ');
      if (label) lines.push(`- ${label}`);
    }
  } else {
    lines.push('Courses they have opened: none recorded yet.');
  }

  lines.push('', 'What Stacky remembers about this student:');
  const remembered = [...input.memory].sort((a, b) => b.at - a.at);
  if (remembered.length) {
    for (const note of remembered) lines.push(`- ${note.text}`);
  } else {
    lines.push('- Nothing saved yet.');
  }

  const notes = scope === 'paper'
    ? formatGrounding(input.grounding, { fileAttached: Boolean(input.paperFileAttached) })
    : 'This question is not about the open paper. Do not answer it from a past-paper disclaimer.';
  lines.push('', 'PaperStack notes:', notes);
  return lines.join('\n');
}
