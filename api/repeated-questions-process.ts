import { assertAdminRequest } from '../lib/firebaseAdmin.js';
import { getRepeatedQuestionsAiConfig } from '../lib/repeatedQuestionsAi.js';
import { processRepeatedQuestionJob } from '../lib/repeatedQuestionsPipeline.js';

export const maxDuration = 60;

function isAuthorizedCron(req: any) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = String(req.headers?.authorization || '');
  return Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    if (!isAuthorizedCron(req)) {
      await assertAdminRequest(req);
    }

    const jobId = req.query?.jobId || req.body?.jobId || undefined;
    const result = await processRepeatedQuestionJob(jobId);
    return res.status(result.ok === false ? 409 : 200).json({
      ...result,
      ai: getRepeatedQuestionsAiConfig(),
    });
  } catch (error: any) {
    const status = error?.status || 500;
    return res.status(status).json({ error: error?.message || 'Could not process the analysis job.' });
  }
}
