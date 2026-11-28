export interface StackyChatSummary {
  id: string;
  title: string;
  preview: string;
  updatedAt: number;
  paper: {
    id: string;
    code: string;
    title?: string;
    year?: string;
    semester?: string;
    courseId?: string;
    departmentId?: string;
  } | null;
}

export function chatTitleFromMessage(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  if (clean.length <= 48) return clean;
  return `${clean.slice(0, 47).trimEnd()}…`;
}

export function createStackyChatId(): string {
  const bytes = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  return `c${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function stackyChatIdOk(id: string): boolean {
  return /^c[a-f0-9]{18}$/.test(id);
}

export function groupStackyChats<T extends { updatedAt: number }>(chats: T[], now = Date.now()): { today: T[]; earlier: T[] } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today: T[] = [];
  const earlier: T[] = [];
  for (const chat of chats) {
    if (chat.updatedAt >= start.getTime()) today.push(chat);
    else earlier.push(chat);
  }
  return { today, earlier };
}
