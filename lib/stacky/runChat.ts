import {
  courseCodeFromMessage,
  detectModeAndLanguage,
  cacheQuestionNumber,
  explanationCacheId,
  questionIdentity,
} from './cache.js';
import {
  createReplyFilter,
  isCacheableAnswer,
  isIncompleteStop,
  sanitizeStackyOutput,
  withContinueOffer,
} from './output.js';
import {
  choosePapers,
  codesMatch,
  formatPaperChoices,
  formatPaperMissing,
  mentionedCourseCode,
  type StackyPaperHit,
} from './resolvePaper.js';
import { emptyGrounding, focusQuestion, limitGrounding, type GroundingBundle, type GroundingQuery } from './grounding.js';
import { extractMemoryFromMessage, isStandingPidginNote, mergeMemoryNotes, messageLooksLikeMemory, type MemoryNote } from './memory.js';
import { stackyMaxOutput, stackyModelForTier, type StackyTier } from './models.js';
import type { StackyPaperFile } from './paperFile.js';
import {
  isBlindAnswer,
  messageWithQuestion,
  PAPER_UNREADABLE_REPLY,
  shouldAttachPaperFile,
} from './paperText.js';
import { buildStackySystemPrompt, lastStudentMessage, trimHistory, type HistoryTurn, type StudentContext } from './prompt.js';
import { decideQuota, type QuotaDecision } from './quota.js';
import { rateLimitMessage, type RateDecision } from './rateLimit.js';
import { flagExcerpt, guardStackyReply, inspectInbound, type SafetyFlag } from './safety.js';
import { heuristicDecision, routeStackyRequest } from './router.js';
import {
  aboutPaperStackReply,
  applyScopeTier,
  classifyScope,
  isBroadProductQuestion,
  isSectionRequest,
  outputCapForScope,
  STACKY_DECLINE_REPLY,
  type StackyFacts,
} from './scope.js';
import { toolsForMessage, type StackyToolName } from './tools.js';

export class StackyRequestError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'StackyRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface StackyPaperContext {
  id: string;
  code: string;
  title?: string;
  year?: string;
  semester?: string;
  courseId?: string;
  departmentId?: string;
}

export interface StackyImage {
  mimeType: string;
  data: string;
}

export interface StackyChatInput {
  message: string;
  paper: StackyPaperContext | null;
  history: unknown;
  image: StackyImage | null;
}

export interface CachedExplanation {
  text: string;
  model: string;
  tier: string;
}

export interface StackyGenerateRequest {
  tier: StackyTier;
  model: string;
  system: string;
  history: HistoryTurn[];
  message: string;
  image: StackyImage | null;
  paperFile: StackyPaperFile | null;
  toolNames: StackyToolName[];
  maxOutputTokens: number;
  onDelta: (text: string) => void;
  onStop?: (reason: string) => void;
}

export interface PreparedPaper {
  grounding: GroundingBundle;
  file: StackyPaperFile | null;
  unreadable: boolean;
}

export interface StackyRuntime {
  enabled: boolean;
  consent: boolean;
  isPro: boolean;
  limit: number;
  freeLimit: number;
  proLimit: number;
  used: number;
  student: StudentContext;
  departmentId: string;
  memory: MemoryNote[];
  facts?: StackyFacts | null;
  lookupPapers?: (courseCode: string) => Promise<StackyPaperHit[]>;
  loadGrounding: (query: GroundingQuery) => Promise<GroundingBundle>;
  preparePaper?: (input: { paper: StackyPaperContext; message: string; grounding: GroundingBundle }) => Promise<PreparedPaper>;
  loadPaperFile?: (paperId: string) => Promise<StackyPaperFile | null>;
  readCache: (id: string) => Promise<CachedExplanation | null>;
  writeCache: (id: string, value: CachedExplanation & { questionId: string; mode: string; language: string }) => Promise<void>;
  reserve: () => Promise<QuotaDecision>;
  reserveRate?: () => Promise<RateDecision>;
  refund: () => Promise<void>;
  report?: (flag: SafetyFlag) => Promise<void> | void;
  saveMemory: (notes: MemoryNote[]) => Promise<void>;
  classify: (prompt: string) => Promise<string>;
  extractMemory: (prompt: string) => Promise<string>;
  generate: (request: StackyGenerateRequest) => Promise<string>;
  sampleReply: (message: string, paper: StackyPaperContext | null) => Promise<string>;
  log: (entry: Record<string, unknown>) => void;
}

export type StackyChatEvent =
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
  };

async function recordFlag(runtime: StackyRuntime, flag: SafetyFlag): Promise<void> {
  runtime.log({ event: 'safety_flag', kind: flag.kind, action: flag.action, rule: flag.rule });
  try {
    await runtime.report?.(flag);
  } catch (error) {
    runtime.log({ event: 'report_failed', message: safeError(error) });
  }
}

function safeError(error: unknown): string {
  return String((error as { message?: string })?.message || error).replace(/key=[^&\s]+/gi, 'key=redacted').slice(0, 300);
}

function cacheIsUsable(cached: CachedExplanation | null, enabled: boolean): cached is CachedExplanation {
  if (!cached?.text?.trim()) return false;
  if (enabled && cached.model === 'sample') return false;
  return true;
}

export async function runStackyChat(
  input: StackyChatInput,
  runtime: StackyRuntime,
  emit: (event: StackyChatEvent) => void,
): Promise<void> {
  const message = input.message.trim();
  if (!message) {
    throw new StackyRequestError(400, 'empty', 'Type a question first.');
  }
  if (message.length > 4000) {
    throw new StackyRequestError(400, 'too_long', 'That message is too long. Shorten it and try again.');
  }
  if (runtime.enabled && !runtime.consent) {
    throw new StackyRequestError(403, 'consent_required', 'Stacky needs your OK before a question is sent to our AI partner.');
  }

  const started = Date.now();
  const history = trimHistory(input.history);
  if (runtime.reserveRate) {
    const rate = await runtime.reserveRate();
    if (!rate.allow && rate.reason !== 'ok') {
      throw new StackyRequestError(429, 'rate', rateLimitMessage(rate.reason));
    }
  }
  const inbound = inspectInbound({ message, history });
  if (inbound.flagged) {
    await recordFlag(runtime, {
      kind: inbound.kind,
      action: 'refused',
      rule: inbound.rule,
      excerpt: flagExcerpt(message),
      reply: inbound.refusal,
    });
    throw new StackyRequestError(400, 'blocked', inbound.refusal);
  }
  let memory = runtime.memory;

  if (runtime.enabled && messageLooksLikeMemory(message)) {
    try {
      const drafts = await extractMemoryFromMessage(message, runtime.extractMemory);
      if (drafts.length) {
        memory = mergeMemoryNotes(memory, drafts);
        try {
          await runtime.saveMemory(memory);
        } catch (error) {
          runtime.log({ event: 'memory_save_failed', message: safeError(error) });
        }
      }
    } catch (error) {
      runtime.log({ event: 'memory_extract_failed', message: safeError(error) });
    }
  }

  const emitPlain = (text: string, model: string) => {
    const decision = decideQuota({ used: runtime.used, limit: runtime.limit, cacheHit: true });
    emit({
      type: 'meta',
      tier: 'simple',
      model,
      cached: false,
      counted: false,
      remaining: decision.remaining,
      limit: decision.limit,
      isPro: runtime.isPro,
      cacheKey: '',
      questionId: '',
    });
    emit({
      type: 'done',
      text,
      remaining: decision.remaining,
      counted: false,
      cached: false,
      tier: 'simple',
      model,
      cacheKey: '',
      questionId: '',
    });
  };

  let paper = input.paper;
  let scope = classifyScope(message, { hasPaper: Boolean(paper), hasImage: Boolean(input.image) });
  if (scope === 'decline') {
    emitPlain(STACKY_DECLINE_REPLY, 'policy');
    return;
  }
  if (isBroadProductQuestion(message)) {
    emitPlain(aboutPaperStackReply(runtime.facts), 'facts');
    return;
  }

  const namedCode = mentionedCourseCode(message, history);
  const openMatches = Boolean(paper?.id && namedCode && (!paper.code || codesMatch(paper.code, namedCode)));
  if (namedCode && !input.image && !openMatches && runtime.lookupPapers) {
    try {
      const found = await runtime.lookupPapers(namedCode);
      const choice = choosePapers(found, message);
      if (choice.kind === 'one') {
        paper = {
          id: choice.paper.id,
          code: choice.paper.code || namedCode,
          title: choice.paper.title || '',
          year: choice.paper.year || '',
          semester: choice.paper.semester || '',
          courseId: choice.paper.courseId || '',
          departmentId: choice.paper.departmentId || '',
        };
        scope = 'paper';
      } else if (choice.kind === 'choose') {
        emitPlain(formatPaperChoices(namedCode, choice.papers), 'lookup');
        return;
      } else {
        emitPlain(formatPaperMissing(namedCode), 'lookup');
        return;
      }
    } catch (error) {
      runtime.log({ event: 'lookup_failed', message: safeError(error) });
    }
  }
  if (paper?.id && isSectionRequest(message)) scope = 'paper';

  const query: GroundingQuery = {
    paperId: paper?.id || '',
    courseId: paper?.courseId || '',
    courseCode: paper?.code || courseCodeFromMessage(message) || '',
    departmentId: paper?.departmentId || runtime.departmentId || '',
    message,
  };
  let grounding = emptyGrounding(query);
  try {
    grounding = limitGrounding(await runtime.loadGrounding(query), message);
  } catch (error) {
    runtime.log({ event: 'grounding_failed', message: safeError(error) });
  }

  const hadRows = grounding.questions.length > 0;
  let preparedFile: StackyPaperFile | null = null;
  if (scope === 'paper' && !hadRows && paper?.id && runtime.preparePaper) {
    try {
      const prepared = await runtime.preparePaper({ paper, message, grounding });
      grounding = limitGrounding(prepared.grounding, message);
      preparedFile = prepared.file;
      if (prepared.unreadable) {
        const decision = decideQuota({ used: runtime.used, limit: runtime.limit, cacheHit: true });
        runtime.log({ tier: 'simple', model: 'paper', cached: false, counted: false, latencyMs: Date.now() - started });
        emit({
          type: 'meta',
          tier: 'simple',
          model: 'paper',
          cached: false,
          counted: false,
          remaining: decision.remaining,
          limit: decision.limit,
          isPro: runtime.isPro,
          cacheKey: '',
          questionId: '',
        });
        emit({
          type: 'done',
          text: PAPER_UNREADABLE_REPLY,
          remaining: decision.remaining,
          counted: false,
          cached: false,
          tier: 'simple',
          model: 'paper',
          cacheKey: '',
          questionId: '',
        });
        return;
      }
    } catch (error) {
      runtime.log({ event: 'paper_read_failed', message: safeError(error) });
    }
  }
  if (isSectionRequest(message) && grounding.questions.length > 5) {
    grounding = { ...grounding, questions: grounding.questions.slice(0, 5) };
  }

  const { mode, language } = detectModeAndLanguage(message);
  const questionNumber = cacheQuestionNumber(message);
  const questionId = questionIdentity({ message, paperId: paper?.id, questionNumber });
  const cacheKey = explanationCacheId({ questionId, mode, language });
  const personal = memory.length > 0 || Boolean(input.image);

  let cached: CachedExplanation | null = null;
  if (!personal) {
    try {
      cached = await runtime.readCache(cacheKey);
      if (cached?.text) cached = { ...cached, text: sanitizeStackyOutput(cached.text) };
    } catch (error) {
      runtime.log({ event: 'cache_read_failed', message: safeError(error) });
    }
  }

  if (cacheIsUsable(cached, runtime.enabled) && isCacheableAnswer(cached.text) && (hadRows || !isBlindAnswer(cached.text))) {
    const decision = decideQuota({ used: runtime.used, limit: runtime.limit, cacheHit: true });
    runtime.log({
      tier: cached.tier || 'fast',
      model: cached.model,
      cached: true,
      counted: false,
      latencyMs: Date.now() - started,
    });
    emit({
      type: 'meta',
      tier: cached.tier || 'fast',
      model: cached.model,
      cached: true,
      counted: false,
      remaining: decision.remaining,
      limit: decision.limit,
      isPro: runtime.isPro,
      cacheKey,
      questionId,
    });
    emit({
      type: 'done',
      text: cached.text,
      remaining: decision.remaining,
      counted: false,
      cached: true,
      tier: cached.tier || 'fast',
      model: cached.model,
      cacheKey,
      questionId,
    });
    return;
  }

  const slot = await runtime.reserve();
  if (!slot.allow) {
    throw new StackyRequestError(429, 'limit', `That's today's ${slot.limit}.`, {
      remaining: 0,
      limit: slot.limit,
      isPro: runtime.isPro,
      freeLimit: runtime.freeLimit,
      proLimit: runtime.proLimit,
    });
  }

  let reserved = true;
  try {
    if (!runtime.enabled) {
      const text = await runtime.sampleReply(message, paper);
      if (!personal) {
        await runtime.writeCache(cacheKey, {
          text,
          model: 'sample',
          tier: 'sample',
          questionId,
          mode,
          language,
        }).catch((error) => runtime.log({ event: 'cache_write_failed', message: safeError(error) }));
      }
      runtime.log({ tier: 'sample', model: 'sample', cached: false, counted: true, latencyMs: Date.now() - started });
      emit({
        type: 'meta',
        tier: 'sample',
        model: 'sample',
        cached: false,
        counted: true,
        remaining: slot.remaining,
        limit: slot.limit,
        isPro: runtime.isPro,
        cacheKey,
        questionId,
      });
      emit({
        type: 'done',
        text,
        remaining: slot.remaining,
        counted: true,
        cached: false,
        tier: 'sample',
        model: 'sample',
        cacheKey,
        questionId,
      });
      reserved = false;
      return;
    }

    const focused = focusQuestion(grounding, message);
    const routed = scope === 'paper'
      ? await routeStackyRequest({
        message,
        hasImage: Boolean(input.image),
        hasDiagram: Boolean(focused?.hasDiagram),
        questionText: focused?.questionText,
        previousStudentMessage: lastStudentMessage(history),
      }, runtime.classify)
      : applyScopeTier(heuristicDecision({
        message,
        hasImage: Boolean(input.image),
        hasDiagram: Boolean(focused?.hasDiagram),
        questionText: focused?.questionText,
        previousStudentMessage: lastStudentMessage(history),
      }), scope, message);
    const tier = isSectionRequest(message) ? 'hard' : routed.tier;
    const reason = isSectionRequest(message) ? 'section' : routed.reason;
    const model = stackyModelForTier(tier);
    let paperFile = preparedFile;
    if (scope === 'paper' && !paperFile && paper?.id && shouldAttachPaperFile(message) && runtime.loadPaperFile) {
      try {
        paperFile = await runtime.loadPaperFile(paper.id);
      } catch (error) {
        runtime.log({ event: 'paper_file_failed', message: safeError(error) });
        paperFile = null;
      }
    }
    const namedHere = courseCodeFromMessage(message);
    const toolNames = scope === 'paper' && paper?.id && (!namedHere || codesMatch(paper.code || '', namedHere))
      ? []
      : toolsForMessage(message);
    const paperLabel = paper ? [paper.code, paper.year, paper.title].filter(Boolean).join(' · ') : '';
    const standingPidgin = memory.some((note) => isStandingPidginNote(note.text));
    const system = buildStackySystemPrompt({
      student: runtime.student,
      memory,
      grounding,
      pidgin: language === 'pcm' || standingPidgin,
      scope,
      facts: runtime.facts,
      paperLabel,
      paperFileAttached: Boolean(paperFile),
      toolsEnabled: toolNames.length > 0,
      batch: isSectionRequest(message),
    });
    const modelMessage = messageWithQuestion(message, grounding, Boolean(paperFile));

    emit({
      type: 'meta',
      tier,
      model,
      cached: false,
      counted: true,
      remaining: slot.remaining,
      limit: slot.limit,
      isPro: runtime.isPro,
      cacheKey,
      questionId,
    });

    const filter = createReplyFilter();
    let stopReason = 'STOP';
    let rawText = '';
    try {
      rawText = (await runtime.generate({
        tier,
        model,
        system,
        history,
        message: modelMessage,
        image: input.image,
        paperFile,
        toolNames,
        maxOutputTokens: outputCapForScope(stackyMaxOutput(tier, model), scope, reason),
        onStop: (next) => {
          if (next) stopReason = next;
        },
        onDelta: (delta) => {
          const safe = filter.push(delta);
          if (safe) emit({ type: 'delta', text: safe });
        },
      })).trim();
    } catch (error) {
      const partial = filter.text();
      const recoverable = /timed out|timeout|max.?tokens|abort/i.test(safeError(error));
      if (!partial || !recoverable) throw error;
      rawText = partial;
      stopReason = 'TIMEOUT';
    }
    let text = sanitizeStackyOutput(rawText);
    if (!text) text = "I couldn't read that cleanly. Ask me again in one short line.";
    if (isIncompleteStop(stopReason) || isSectionRequest(message)) text = withContinueOffer(text);
    const guarded = guardStackyReply(text);
    text = guarded.text;
    if (guarded.leaked) {
      await recordFlag(runtime, {
        kind: 'identity_leak',
        action: 'rewritten',
        rule: guarded.rule,
        excerpt: flagExcerpt(message),
        reply: text,
      });
    }

    const cacheAnswer = !personal && !guarded.leaked && !isIncompleteStop(stopReason) && isCacheableAnswer(text);
    if (cacheAnswer) {
      await runtime.writeCache(cacheKey, { text, model, tier, questionId, mode, language })
        .catch((error) => runtime.log({ event: 'cache_write_failed', message: safeError(error) }));
    }

    runtime.log({
      tier,
      model,
      reason,
      cached: false,
      counted: true,
      latencyMs: Date.now() - started,
    });
    emit({
      type: 'done',
      text,
      remaining: slot.remaining,
      counted: true,
      cached: false,
      tier,
      model,
      cacheKey,
      questionId,
    });
    reserved = false;
  } catch (error) {
    if (reserved) {
      await runtime.refund().catch((refundError) => {
        runtime.log({ event: 'quota_refund_failed', message: safeError(refundError) });
      });
    }
    throw error;
  }
}
