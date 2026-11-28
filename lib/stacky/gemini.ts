import type { HistoryTurn } from './prompt.js';

/**
 * Same key lookup as lib/repeatedQuestionsAi.ts. Stacky does not start a second client.
 */
export function stackyGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface GeminiCall {
  model: string;
  system: string;
  contents: GeminiContent[];
  maxOutputTokens: number;
  temperature: number;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  json?: boolean;
  timeoutMs?: number;
}

type FetchImpl = typeof fetch;

function fetchImpl(override?: FetchImpl): FetchImpl {
  return override || fetch;
}

export function toGeminiContents(
  history: HistoryTurn[],
  message: string,
  image: { mimeType: string; data: string } | null,
): GeminiContent[] {
  const contents: GeminiContent[] = [];
  for (const turn of history) {
    const role = turn.role === 'stacky' ? 'model' : 'user';
    const text = turn.text.trim();
    if (!text) continue;
    const previous = contents[contents.length - 1];
    if (previous && previous.role === role && previous.parts[0]?.text) {
      previous.parts[0].text = `${previous.parts[0].text}\n\n${text}`;
      continue;
    }
    contents.push({ role, parts: [{ text }] });
  }
  if (contents[0]?.role === 'model') contents.shift();

  const imagePart = image ? { inlineData: { mimeType: image.mimeType, data: image.data } } : null;
  const last = contents[contents.length - 1];
  if (last?.role === 'user' && last.parts[0]?.text) {
    if (last.parts[0].text !== message) last.parts[0].text = `${last.parts[0].text}\n\n${message}`;
    if (imagePart) last.parts.push(imagePart);
    return contents;
  }
  contents.push({ role: 'user', parts: imagePart ? [{ text: message }, imagePart] : [{ text: message }] });
  return contents;
}

export function textFromGeminiPayload(payload: unknown): string {
  const candidate = (payload as { candidates?: Array<{ content?: { parts?: Array<{ thought?: boolean; text?: string }> } }> })
    ?.candidates?.[0];
  const parts = candidate?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => part && !part.thought && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('');
}

function safeMessage(value: unknown, status: number): string {
  const message = String(value || `Gemini request failed (${status})`);
  return message.replace(/key=[^&\s]+/gi, 'key=redacted').slice(0, 300);
}

function requestBody(call: GeminiCall, includeThinking: boolean): Record<string, unknown> {
  const generationConfig: Record<string, unknown> = {
    temperature: call.temperature,
    maxOutputTokens: call.maxOutputTokens,
  };
  if (call.json) generationConfig.responseMimeType = 'application/json';
  if (includeThinking && call.thinkingLevel) {
    generationConfig.thinkingConfig = { thinkingLevel: call.thinkingLevel };
  }
  return {
    systemInstruction: { parts: [{ text: call.system }] },
    contents: call.contents,
    generationConfig,
  };
}

async function postGemini(
  call: GeminiCall,
  path: 'generateContent' | 'streamGenerateContent',
  includeThinking: boolean,
  fetchFn: FetchImpl,
): Promise<Response> {
  const apiKey = stackyGeminiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');
  const timeoutMs = call.timeoutMs ?? (path === 'streamGenerateContent' ? 50000 : 20000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const suffix = path === 'streamGenerateContent' ? '&alt=sse' : '';
  try {
    return await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(call.model)}:${path}?key=${apiKey}${suffix}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody(call, includeThinking)),
        signal: controller.signal,
      },
    );
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new Error(`Gemini timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw new Error('Stacky could not reach Gemini.');
  } finally {
    clearTimeout(timer);
  }
}

async function readError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => ({}));
  return safeMessage((payload as { error?: { message?: string } })?.error?.message, response.status);
}

function thinkingRejected(status: number, message: string): boolean {
  return status === 400 && /thinking/i.test(message);
}

export async function geminiGenerateText(call: GeminiCall, deps?: { fetch?: FetchImpl }): Promise<string> {
  const fetchFn = fetchImpl(deps?.fetch);
  let response = await postGemini(call, 'generateContent', true, fetchFn);
  if (!response.ok) {
    const message = await readError(response);
    if (thinkingRejected(response.status, message)) {
      response = await postGemini(call, 'generateContent', false, fetchFn);
    } else {
      throw new Error(message);
    }
  }
  if (!response.ok) throw new Error(await readError(response));
  const payload = await response.json().catch(() => ({}));
  const text = textFromGeminiPayload(payload);
  if (!text) throw new Error('Gemini returned an empty response.');
  return text;
}

function applyChunk(full: string, chunk: string): { full: string; delta: string } {
  if (!chunk) return { full, delta: '' };
  if (full && chunk.startsWith(full)) return { full: chunk, delta: chunk.slice(full.length) };
  return { full: full + chunk, delta: chunk };
}

async function readGeminiStream(response: Response, onText: (delta: string) => void): Promise<string> {
  if (!response.body) throw new Error('Gemini returned an empty stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  const consume = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') return;
    try {
      const next = applyChunk(full, textFromGeminiPayload(JSON.parse(data)));
      full = next.full;
      if (next.delta) onText(next.delta);
    } catch {
      // Ignore a partial SSE frame. The next chunk completes it.
    }
  };

  while (true) {
    const step = await reader.read();
    if (step.done) break;
    buffer += decoder.decode(step.value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) consume(line);
  }
  if (buffer.trim()) consume(buffer);
  return full;
}

export async function geminiStreamText(
  call: GeminiCall,
  onDelta: (delta: string) => void,
  deps?: { fetch?: FetchImpl },
): Promise<string> {
  const fetchFn = fetchImpl(deps?.fetch);
  let response = await postGemini(call, 'streamGenerateContent', true, fetchFn);
  if (!response.ok) {
    const message = await readError(response);
    if (thinkingRejected(response.status, message)) {
      response = await postGemini(call, 'streamGenerateContent', false, fetchFn);
    } else {
      throw new Error(message);
    }
  }
  if (!response.ok) throw new Error(await readError(response));
  const text = await readGeminiStream(response, onDelta);
  if (!text.trim()) throw new Error('Gemini returned an empty response.');
  return text;
}
