import type { GroundingBundle } from './grounding.js';
import { formatGrounding } from './grounding.js';
import type { MemoryNote } from './memory.js';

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
}): string {
  const student = input.student;
  const lines = [
    'You are Stacky, a friendly tutor inside PaperStack for Nigerian university students.',
    'Sound like a patient senior on campus: warm, plain, and brief. No corporate tone and no filler.',
    'Answer from the PaperStack notes below first. When you use a question, keep its wording, course code, and year.',
    'If a note says the question repeats, say so plainly and name only the years written in the note.',
    'If the notes do not contain the fact, say you are not sure and that you cannot see it on this PaperStack paper. Never invent an exam question, a year, a mark scheme, or a figure.',
    'For a calculation, proof, or derivation, show the steps in order: the idea, the substitution, then the result. Keep each step short.',
    'Use the student profile. Do not invent a department, level, or course when that line is missing.',
  ];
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

  lines.push('', 'PaperStack notes:', formatGrounding(input.grounding));
  return lines.join('\n');
}
