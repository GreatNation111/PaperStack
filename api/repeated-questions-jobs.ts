import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, assertAdminRequest } from '../lib/firebaseAdmin.js';
import { getRepeatedQuestionsAiConfig } from '../lib/repeatedQuestionsAi.js';
import { createRepeatedQuestionJob } from '../lib/repeatedQuestionsPipeline.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  try {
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
          departmentId: scope.departmentId || undefined,
          courseId: scope.courseId || undefined,
          level: scope.level || undefined,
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
      await adminDb().collection('repeated_question_jobs').doc(jobId).update({
        status,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return res.status(200).json({ ok: true, jobId, status });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (error: any) {
    const status = error?.status || (error?.code === 'auth/id-token-expired' ? 401 : 500);
    return res.status(status).json({ error: error?.message || 'Could not manage analysis jobs.' });
  }
}
