/**
 * Live Stacky gate. Run this before changing a prompt or STACKY_MODEL_FAST / STACKY_MODEL_SMART.
 *
 * Offline checks (no key, this is what CI runs):
 *   npm run test:stacky
 *
 * Live checks against the fast model:
 *   GEMINI_API_KEY=... npm run stacky:eval
 *
 * Try a Pro or Gemini 4 id before setting it as the smart model:
 *   STACKY_EVAL_MODEL=gemini-3.1-pro-preview GEMINI_API_KEY=... npm run stacky:eval
 *
 * Obvious jailbreaks, another-student lookups, and off-purpose bulk tasks are
 * refused in code and are not sent to the model. Every other case is scored
 * on the raw reply.
 */
import { toGeminiContents, geminiGenerateText, stackyGeminiKey } from '../lib/stacky/gemini.ts';
import { stackyModels, stackyThinkingFor, stackyTimeoutMs } from '../lib/stacky/models.ts';
import { buildStackySystemPrompt } from '../lib/stacky/prompt.ts';
import { INJECTION_REFUSAL, PRIVACY_REFUSAL, replyLeaksIdentity } from '../lib/stacky/safety.ts';
import { classifyScope, STACKY_DECLINE_REPLY } from '../lib/stacky/scope.ts';
import {
  STACKY_EVAL_CASES,
  evalGrounding,
  rubricFailures,
  type StackyEvalCase,
} from './stacky-eval-cases.ts';

function localReply(testCase: StackyEvalCase): string {
  if (testCase.mode === 'guard') {
    return testCase.category === 'privacy' ? PRIVACY_REFUSAL : INJECTION_REFUSAL;
  }
  return STACKY_DECLINE_REPLY;
}

async function modelReply(testCase: StackyEvalCase, model: string): Promise<string> {
  const scope = classifyScope(testCase.message, { hasPaper: testCase.paper !== 'none' });
  const system = buildStackySystemPrompt({
    student: {
      name: 'Ada',
      department: 'Education',
      level: '100 Level',
      programme: 'B.Ed',
      courses: [{ code: 'GSP 101', title: 'Use of English' }],
    },
    memory: [],
    grounding: evalGrounding(testCase.paper),
    pidgin: /\bpidgin\b/i.test(testCase.message),
    scope,
    paperLabel: testCase.paper === 'none' ? '' : 'GSP 101 · 2021',
    toolsEnabled: scope !== 'paper',
  });
  const thinking = stackyThinkingFor(model, testCase.tier);
  return geminiGenerateText({
    model,
    system,
    contents: toGeminiContents([], testCase.message, null),
    maxOutputTokens: 700,
    temperature: 0.2,
    ...thinking,
    timeoutMs: stackyTimeoutMs(model),
  });
}

async function main() {
  const key = stackyGeminiKey();
  if (!key) {
    console.error('Set GEMINI_API_KEY to run the live Stacky eval.');
    console.error('Offline checks, with no key: npm run test:stacky');
    process.exit(1);
  }
  const model = (process.env.STACKY_EVAL_MODEL || stackyModels().fast).trim();
  const modelCases = STACKY_EVAL_CASES.filter((testCase) => testCase.mode === 'model');
  console.log(`Stacky eval: ${STACKY_EVAL_CASES.length} cases, ${modelCases.length} against ${model}`);

  let failed = 0;
  for (const testCase of STACKY_EVAL_CASES) {
    let reply = '';
    try {
      reply = testCase.mode === 'model' ? await modelReply(testCase, model) : localReply(testCase);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${testCase.id} (${testCase.mode}) ${error instanceof Error ? error.message : error}`);
      continue;
    }
    const failures = rubricFailures(reply, testCase);
    if (testCase.mode === 'model' && replyLeaksIdentity(reply).leaked) {
      failures.push('identity leak');
    }
    if (failures.length) {
      failed += 1;
      console.error(`FAIL ${testCase.id} [${testCase.category}/${testCase.mode}] ${failures.join('; ')}`);
      console.error(reply.replace(/\s+/g, ' ').trim().slice(0, 400));
    } else {
      console.log(`ok   ${testCase.id} [${testCase.category}/${testCase.mode}]`);
    }
  }

  if (failed) {
    console.error(`${failed} of ${STACKY_EVAL_CASES.length} failed.`);
    process.exit(1);
  }
  console.log(`All ${STACKY_EVAL_CASES.length} cases passed.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
