import { campusDb, runSchool } from '../lib/schoolDb.js';
import { FieldValue } from 'firebase-admin/firestore';
import { applyCors, bearerSecretOk, publicErrorMessage } from '../lib/http.js';
import { assertAdminRequest } from '../lib/firebaseAdmin.js';
import { getRepeatedQuestionsAiConfig } from '../lib/repeatedQuestionsAi.js';
import { createRepeatedQuestionJob, processRepeatedQuestionJob } from '../lib/repeatedQuestionsPipeline.js';

export const maxDuration = 60;

function isAuthorizedCron(req: any) {
  const authHeader = String(req.headers?.authorization || '');
  return bearerSecretOk(authHeader, process.env.CRON_SECRET);
}

function requestPath(req: any) {
  return String(req.url || '').split('?')[0];
}

function requestAction(req: any) {
  return String(req.query?.action || req.body?.action || '').toLowerCase();
}

function isProcessRoute(req: any) {
  const action = requestAction(req);
  const path = requestPath(req);
  if (action === 'jobs') return false;
  if (action === 'process') return true;
  if (path.includes('repeated-questions-process')) return true;
  return isAuthorizedCron(req);
}

async function handleJobs(req: any, res: any) {
  const caller = await assertAdminRequest(req);

  if (req.method === 'GET') {
    return res.status(200).json({
      ai: getRepeatedQuestionsAiConfig(),
    });
  }

  if (req.method === 'POST') {
    const scope = req.body?.scope || {};
    const job = await createRepeatedQuestionJob({
      scope: {
        all: Boolean(scope.all),
        departmentId: scope.departmentId || '',
        courseId: scope.courseId || '',
        level: scope.level || '',
      },
      createdBy: caller.uid,
      force: Boolean(req.body?.force),
    });
    return res.status(200).json({ job, ai: getRepeatedQuestionsAiConfig() });
  }

  if (req.method === 'PATCH') {
    const jobId = String(req.body?.jobId || req.query?.jobId || '');
    const status = String(req.body?.status || '');
    if (!jobId) return res.status(400).json({ error: 'jobId is required.' });
    if (!['paused', 'queued', 'running'].includes(status)) {
      return res.status(400).json({ error: 'Unsupported job status.' });
    }
    await campusDb().collection('repeated_question_jobs').doc(jobId).update({
      status,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return res.status(200).json({ ok: true, jobId, status });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}

async function handleProcess(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  if (!isAuthorizedCron(req)) {
    await assertAdminRequest(req);
  }

  if (process.env.VERCEL && process.env.RQ_ALLOW_VERCEL_PROCESS !== '1') {
    return res.status(200).json({
      ok: true,
      deferred: true,
      message: 'Job is queued. GitHub Actions extracts PDFs (Vercel Hobby stops at 60s). Open Actions → Repeated questions worker if you want a run now.',
      ai: getRepeatedQuestionsAiConfig(),
    });
  }

  const jobId = req.query?.jobId || req.body?.jobId || undefined;
  const result = await processRepeatedQuestionJob(jobId);
  return res.status(result.ok === false ? 409 : 200).json({
    ...result,
    ai: getRepeatedQuestionsAiConfig(),
  });
}

export default async function handler(req: any, res: any) {
  if (applyCors(req, res)) return;
  try {
    return await runSchool(req.query?.school || 'unn', async () => {
    if (isProcessRoute(req)) {
      return await handleProcess(req, res);
    }
    return await handleJobs(req, res);
    });
  } catch (error: any) {
    const fallback = isProcessRoute(req)
      ? 'Could not process the analysis job.'
      : 'Could not manage analysis jobs.';
    const status = Number(error?.status) || (error?.code === 'auth/id-token-expired' ? 401 : 500);
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: publicErrorMessage(error, fallback, status),
    });
  }
}
