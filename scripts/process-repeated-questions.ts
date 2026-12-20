import { adminDb } from '../lib/firebaseAdmin.js';
import { runSchool } from '../lib/schoolDb.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { processRepeatedQuestionJob } from '../lib/repeatedQuestionsPipeline.js';

function loadEnvLocal() {
  if (process.env.GEMINI_API_KEY && process.env.FB_SA_PRIVATE_KEY) return;
  try {
    const text = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      if (process.env[key]) continue;
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value.replace(/\\n/g, '\n');
    }
  } catch {
    // GitHub Actions injects env; .env.local is only for local runs.
  }
}

function summarize(result: Record<string, any>) {
  return {
    ok: result.ok,
    idle: result.idle,
    deferred: result.deferred,
    completed: result.completed,
    jobId: result.jobId,
    paperId: result.paperId,
    groupedCourseId: result.groupedCourseId,
    processed: result.processed,
    total: result.total,
    message: result.message,
    error: result.error,
    progress: result.progress,
  };
}

async function main() {
  loadEnvLocal();

  const budgetMs = Number(process.env.RQ_TICK_BUDGET_MS || 12 * 60 * 1000);
  const maxPapers = Number(process.env.RQ_TICK_MAX_PAPERS || 6);
  const started = Date.now();
  let count = 0;

  console.log(
    JSON.stringify({
      start: true,
      timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 180000),
      budgetMs,
      maxPapers,
    })
  );

  while (count < maxPapers) {
    const remaining = budgetMs - (Date.now() - started);
    if (remaining < 30_000) {
      console.log(JSON.stringify({ stop: 'time_budget', processed: count, remaining }));
      break;
    }

    let result: any = await processRepeatedQuestionJob();
    if (result.idle) {
      const schools = await adminDb().collection('schools').get();
      for (const school of schools.docs) {
        result = await runSchool(school.id, () => processRepeatedQuestionJob());
        if (!result.idle) break;
      }
    }
    count += 1;
    console.log(JSON.stringify({ tick: count, remaining, ...summarize(result) }));

    if (result.ok === false) {
      process.exitCode = 1;
      break;
    }
    if (result.idle || result.deferred) break;
  }
}

main().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
