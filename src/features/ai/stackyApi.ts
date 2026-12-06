export interface StackyMemoryNote {
  id: string;
  text: string;
  kind: 'preference' | 'correction';
}

export interface StackyStatus {
  enabled: boolean;
  consent: boolean;
  remaining: number;
  limit: number;
  freeLimit: number;
  proLimit: number;
  isPro: boolean;
  day: string;
  memory: StackyMemoryNote[];
}

export interface StackyPaperPayload {
  id?: string;
  code?: string;
  title?: string;
  year?: string;
  semester?: string;
  courseId?: string;
  departmentId?: string;
}

export type StackyServerEvent =
  | {
    type: 'meta';
    tier: string;
    model: string;
    cached: boolean;
    counted: boolean;
    remaining: number;
    limit: number;
    isPro: boolean;
    cacheKey: string;
    questionId: string;
    chatId?: string;
  }
  | { type: 'delta'; text: string }
  | {
    type: 'done';
    text: string;
    remaining: number;
    counted: boolean;
    cached: boolean;
    tier: string;
    model: string;
    cacheKey: string;
    questionId: string;
    chatId?: string;
  }
  | { type: 'error'; message: string };

export interface StackyChatSummary {
  id: string;
  title: string;
  preview: string;
  updatedAt: number;
  paper: StackyPaperPayload | null;
}

export interface StackyStoredMessage {
  id: string;
  role: 'student' | 'stacky';
  text: string;
  createdAt: number;
  cacheKey?: string;
  questionId?: string;
  tier?: string;
  model?: string;
}

export class StackyApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'StackyApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const data = await response.json().catch(() => ({}));
  return data && typeof data === 'object' ? data as Record<string, unknown> : {};
}

async function postJson(token: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { apiHeaders } = await import('@/lib/apiHeaders');
  const response = await fetch('/api/stacky-chat', {
    method: 'POST',
    headers: await apiHeaders(token, true),
    body: JSON.stringify(body),
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw new StackyApiError(
      response.status,
      String(data.code || ''),
      String(data.error || 'Stacky could not finish that.'),
      data,
    );
  }
  return data;
}

export async function fetchStackyStatus(token: string): Promise<StackyStatus> {
  const { apiHeaders } = await import('@/lib/apiHeaders');
  const response = await fetch('/api/stacky-chat', {
    headers: await apiHeaders(token),
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw new StackyApiError(response.status, String(data.code || ''), String(data.error || 'Could not check today\'s explanations.'), data);
  }
  const memory = memoryList(data.memory);
  return {
    enabled: data.enabled !== false,
    consent: Boolean(data.consent),
    remaining: Math.max(0, Number(data.remaining) || 0),
    limit: Math.max(0, Number(data.limit) || 0),
    freeLimit: Math.max(0, Number(data.freeLimit) || 0),
    proLimit: Math.max(0, Number(data.proLimit) || 0),
    isPro: Boolean(data.isPro),
    day: String(data.day || ''),
    memory,
  };
}

export function acceptStackyConsent(token: string): Promise<Record<string, unknown>> {
  return postJson(token, { action: 'consent' });
}

export function forgetStackyNote(token: string, noteId: string): Promise<Record<string, unknown>> {
  return postJson(token, { action: 'forget', noteId });
}

function memoryList(value: unknown): StackyMemoryNote[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((note) => {
    if (!note || typeof note !== 'object') return [];
    const record = note as { id?: unknown; text?: unknown; kind?: unknown };
    const text = String(record.text || '').trim();
    const id = String(record.id || '').trim();
    if (!id || !text) return [];
    return [{
      id,
      text,
      kind: record.kind === 'correction' ? 'correction' as const : 'preference' as const,
    }];
  });
}

export async function listStackyChats(token: string): Promise<StackyChatSummary[]> {
  const data = await postJson(token, { action: 'chats' });
  return Array.isArray(data.chats) ? data.chats as StackyChatSummary[] : [];
}

export async function openStackyChat(token: string, chatId: string): Promise<{ chat: StackyChatSummary; messages: StackyStoredMessage[] }> {
  const data = await postJson(token, { action: 'open', chatId });
  const chat = data.chat as StackyChatSummary;
  const messages = Array.isArray(data.messages) ? data.messages as StackyStoredMessage[] : [];
  return { chat, messages };
}

export function renameStackyChat(token: string, chatId: string, title: string): Promise<Record<string, unknown>> {
  return postJson(token, { action: 'rename', chatId, title });
}

export function deleteStackyChat(token: string, chatId: string): Promise<Record<string, unknown>> {
  return postJson(token, { action: 'delete', chatId });
}

export async function sendStackyReport(token: string, input: {
  reason: 'wrong_answer' | 'wrong_question' | 'not_helpful' | 'other';
  note: string;
  question: string;
  answer: string;
  chatId?: string;
  paperId?: string;
  tier?: string;
  model?: string;
}): Promise<{ memory: StackyMemoryNote[] }> {
  const data = await postJson(token, { action: 'report', ...input });
  return { memory: memoryList(data.memory) };
}

export async function sendStackyFeedback(token: string, input: {
  vote: 'up' | 'down';
  note: string;
  cacheKey?: string;
  questionId?: string;
  paperId?: string;
}): Promise<{ memory: StackyMemoryNote[] }> {
  const data = await postJson(token, { action: 'feedback', ...input });
  return { memory: memoryList(data.memory) };
}

function parseEvent(chunk: string): StackyServerEvent | null {
  const line = chunk.split('\n').find((item) => item.startsWith('data:'));
  if (!line) return null;
  const data = line.slice(5).trim();
  if (!data) return null;
  return JSON.parse(data) as StackyServerEvent;
}

export async function streamStackyChat(token: string, input: {
  message: string;
  paper: StackyPaperPayload | null;
  history: Array<{ role: 'student' | 'stacky'; text: string }>;
  image: { mimeType: string; data: string } | null;
  chatId?: string | null;
}, onEvent: (event: StackyServerEvent) => void): Promise<void> {
  const { apiHeaders } = await import('@/lib/apiHeaders');
  const response = await fetch('/api/stacky-chat', {
    method: 'POST',
    headers: {
      ...(await apiHeaders(token, true)),
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({
      action: 'chat',
      message: input.message,
      paper: input.paper,
      history: input.history,
      image: input.image,
      chatId: input.chatId || '',
    }),
  });

  if (!response.ok) {
    const data = await readJson(response);
    throw new StackyApiError(
      response.status,
      String(data.code || ''),
      String(data.error || 'Stacky could not finish that.'),
      data,
    );
  }
  if (!response.body) throw new StackyApiError(502, 'failed', 'Stacky did not send a reply.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    buffer += decoder.decode(step.value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';
    for (const chunk of chunks) {
      const event = parseEvent(chunk);
      if (!event) continue;
      if (event.type === 'error') throw new StackyApiError(502, 'failed', event.message || 'Stacky could not finish that.');
      onEvent(event);
      if (event.type === 'done') finished = true;
    }
  }
  if (buffer.trim()) {
    const event = parseEvent(buffer);
    if (event?.type === 'error') throw new StackyApiError(502, 'failed', event.message || 'Stacky could not finish that.');
    if (event) onEvent(event);
    if (event?.type === 'done') finished = true;
  }
  if (!finished) throw new StackyApiError(502, 'failed', 'Stacky stopped before the answer finished.');
}
