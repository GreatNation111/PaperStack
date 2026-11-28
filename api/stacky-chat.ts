import { verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { getPricingConfig } from '../lib/premium.js';
import { stackyDayKey } from '../src/lib/pricingPlans.js';
import { sampleAnswerSource } from '../src/features/ai/answerSource.js';
import { toGeminiContents, geminiGenerateText, geminiStreamText } from '../lib/stacky/gemini.js';
import { mergeMemoryNotes } from '../lib/stacky/memory.js';
import { stackyEnabled, stackyModels, stackyThinkingLevel } from '../lib/stacky/models.js';
import { decideQuota, limitForStudent } from '../lib/stacky/quota.js';
import {
  StackyRequestError,
  runStackyChat,
  type StackyChatEvent,
  type StackyImage,
  type StackyPaperContext,
} from '../lib/stacky/runChat.js';
import {
  deleteStackyMemory,
  loadStackyGrounding,
  loadStackyMemory,
  loadStackyProfile,
  publicMemory,
  readExplanationCache,
  readStackyUsed,
  refundStackyQuota,
  reserveStackyQuota,
  saveStackyMemory,
  writeExplanationCache,
  writeStackyConsent,
  writeStackyFeedback,
} from '../lib/stacky/store.js';

export const maxDuration = 60;

function readBody(req: any): Record<string, unknown> {
  const body = req.body;
  if (body && typeof body === 'object') return body as Record<string, unknown>;
  if (typeof body === 'string' && body.trim()) {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return {};
}

function cleanText(value: unknown, max: number): string {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanDocId(value: unknown): string {
  const text = String(value || '').trim();
  if (!text || text.length > 200 || /[/\s]/.test(text)) return '';
  return text;
}

async function requireUser(req: any): Promise<{ uid: string }> {
  const header = String(req.headers?.authorization || req.headers?.Authorization || '');
  if (!header.startsWith('Bearer ')) {
    throw new StackyRequestError(401, 'auth', 'Sign in to ask Stacky.');
  }
  try {
    const decoded = await verifyActiveIdToken(header.slice(7).trim());
    return { uid: decoded.uid };
  } catch (error) {
    const code = String((error as { code?: string })?.code || '');
    if (code === 'auth/email-not-verified') {
      throw new StackyRequestError(403, 'email', 'Verify your email, then ask Stacky.');
    }
    if (code.startsWith('auth/') || (error as { status?: number })?.status === 401) {
      throw new StackyRequestError(401, 'auth', 'Sign in to ask Stacky.');
    }
    throw error;
  }
}

function sendJson(res: any, status: number, payload: Record<string, unknown>) {
  res.status(status).json(payload);
}

function sendFailure(res: any, error: unknown, started: boolean) {
  const requestError = error instanceof StackyRequestError
    ? error
    : null;
  const message = requestError?.message || 'Stacky could not finish that. Try again in a moment.';
  if (!requestError) {
    console.info(JSON.stringify({
      scope: 'stacky',
      event: 'failed',
      message: String((error as { message?: string })?.message || error).replace(/key=[^&\s]+/gi, 'key=redacted').slice(0, 300),
    }));
  }
  if (started) {
    try {
      res.write(`data: ${JSON.stringify({ type: 'error', message })}\n\n`);
      res.end();
    } catch {
      // The client already went away.
    }
    return;
  }
  const status = requestError?.status || (error as { status?: number })?.status || 502;
  sendJson(res, status >= 400 && status < 600 ? status : 502, {
    error: message,
    code: requestError?.code || 'failed',
    ...(requestError?.details || {}),
  });
}

function beginSse(res: any) {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
}

function readPaper(value: unknown): StackyPaperContext | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const id = cleanDocId(record.id);
  const code = cleanText(record.code, 40);
  if (!id && !code) return null;
  return {
    id,
    code,
    title: cleanText(record.title, 160),
    year: cleanText(record.year, 40),
    semester: cleanText(record.semester, 40),
    courseId: cleanDocId(record.courseId),
    departmentId: cleanDocId(record.departmentId),
  };
}

function readImage(value: unknown): StackyImage | null {
  if (value == null || value === '') return null;
  if (!value || typeof value !== 'object') {
    throw new StackyRequestError(400, 'image', 'That photo could not be read.');
  }
  const mimeType = String((value as { mimeType?: string }).mimeType || '');
  if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) {
    throw new StackyRequestError(400, 'image', 'Send a JPEG, PNG, or WebP photo.');
  }
  const data = String((value as { data?: string }).data || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
  if (data.length > 1_600_000) {
    throw new StackyRequestError(400, 'image', 'That photo is too big. Try one under 1 MB.');
  }
  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data)) {
    throw new StackyRequestError(400, 'image', 'That photo could not be read.');
  }
  return { mimeType, data };
}

async function handleStatus(uid: string, res: any) {
  const now = new Date();
  const [profile, memory, pricing, used] = await Promise.all([
    loadStackyProfile(uid),
    loadStackyMemory(uid),
    getPricingConfig(),
    readStackyUsed(uid, now),
  ]);
  const limit = limitForStudent(profile.isPro, pricing);
  const remaining = decideQuota({ used, limit, cacheHit: true }).remaining;
  sendJson(res, 200, {
    enabled: stackyEnabled(),
    consent: profile.consent,
    remaining,
    limit,
    freeLimit: pricing.stacky.freeDailyLimit,
    proLimit: pricing.stacky.proDailyLimit,
    isPro: profile.isPro,
    day: stackyDayKey(now),
    memory: publicMemory(memory),
  });
}

async function handleChat(uid: string, body: Record<string, unknown>, res: any) {
  const now = new Date();
  const [profile, memory, pricing, used] = await Promise.all([
    loadStackyProfile(uid),
    loadStackyMemory(uid),
    getPricingConfig(),
    readStackyUsed(uid, now),
  ]);
  const limit = limitForStudent(profile.isPro, pricing);
  const fast = stackyModels().fast;
  let started = false;

  try {
    await runStackyChat({
      message: String(body.message || ''),
      paper: readPaper(body.paper),
      history: body.history,
      image: readImage(body.image),
    }, {
      enabled: stackyEnabled(),
      consent: profile.consent,
      isPro: profile.isPro,
      limit,
      freeLimit: pricing.stacky.freeDailyLimit,
      proLimit: pricing.stacky.proDailyLimit,
      used,
      student: profile.student,
      departmentId: profile.departmentId,
      memory,
      loadGrounding: (query) => loadStackyGrounding(query),
      readCache: (id) => readExplanationCache(id),
      writeCache: (id, value) => writeExplanationCache(id, value),
      reserve: () => reserveStackyQuota(uid, limit, now),
      refund: () => refundStackyQuota(uid, now),
      saveMemory: (notes) => saveStackyMemory(uid, notes),
      classify: (prompt) => geminiGenerateText({
        model: fast,
        system: 'You label tutor requests. Reply with JSON only.',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        maxOutputTokens: 64,
        temperature: 0,
        thinkingLevel: 'minimal',
        json: true,
        timeoutMs: 15000,
      }),
      extractMemory: (prompt) => geminiGenerateText({
        model: fast,
        system: 'You extract short tutor memories. Reply with JSON only.',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        maxOutputTokens: 256,
        temperature: 0,
        thinkingLevel: 'minimal',
        json: true,
        timeoutMs: 15000,
      }),
      generate: (request) => geminiStreamText({
        model: request.model,
        system: request.system,
        contents: toGeminiContents(request.history, request.message, request.image),
        maxOutputTokens: request.maxOutputTokens,
        temperature: 0.4,
        thinkingLevel: stackyThinkingLevel(request.tier),
        timeoutMs: 50000,
      }, request.onDelta),
      sampleReply: async (message, paper) => {
        const reply = await sampleAnswerSource.reply({
          message,
          paper: paper ? {
            id: paper.id,
            code: paper.code,
            title: paper.title,
            year: paper.year,
            semester: paper.semester,
          } : null,
        });
        return reply.text;
      },
      log: (entry) => {
        console.info(JSON.stringify({ scope: 'stacky', uid, ...entry }));
      },
    }, (event: StackyChatEvent) => {
      if (!started) {
        beginSse(res);
        started = true;
      }
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    });
    if (started) res.end();
  } catch (error) {
    sendFailure(res, error, started);
  }
}

export default async function handler(req: any, res: any) {
  try {
    const user = await requireUser(req);
    if (req.method === 'GET') {
      await handleStatus(user.uid, res);
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    const body = readBody(req);
    const action = String(body.action || req.query?.action || 'chat').toLowerCase();

    if (action === 'status') {
      await handleStatus(user.uid, res);
      return;
    }

    if (action === 'consent') {
      await writeStackyConsent(user.uid);
      sendJson(res, 200, { ok: true, consent: true });
      return;
    }

    if (action === 'forget') {
      await deleteStackyMemory(user.uid, String(body.noteId || ''));
      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === 'feedback') {
      const vote = body.vote === 'up' || body.vote === 'down' ? body.vote : '';
      if (!vote) {
        sendJson(res, 400, { error: 'Choose thumbs up or thumbs down.' });
        return;
      }
      const note = String(body.note || '').replace(/\s+/g, ' ').trim().slice(0, 500);
      await writeStackyFeedback({
        uid: user.uid,
        vote,
        note,
        cacheKey: cleanText(body.cacheKey, 128),
        questionId: cleanText(body.questionId, 200),
        paperId: cleanDocId(body.paperId),
      });
      let memory = await loadStackyMemory(user.uid);
      if (vote === 'down' && note) {
        memory = mergeMemoryNotes(memory, [{ kind: 'correction', text: note }]);
        await saveStackyMemory(user.uid, memory);
      }
      sendJson(res, 200, { ok: true, memory: publicMemory(memory) });
      return;
    }

    await handleChat(user.uid, body, res);
  } catch (error) {
    sendFailure(res, error, false);
  }
}
