import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { isPremiumActive } from '../lib/premium.js';
import { calculateTargetGpa } from '../src/utils/academic.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const header = String(req.headers?.authorization || '');
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Please sign in to use the planner.' });
    const user = await verifyActiveIdToken(header.slice(7));
    const target = Number(req.body?.target);
    const futureSemesters = Number(req.body?.futureSemesters);
    const currentGpas = Array.isArray(req.body?.semesterGpas) ? req.body.semesterGpas.map(Number).filter((value: number) => Number.isFinite(value) && value >= 0 && value <= 5) : [];
    if (!Number.isFinite(target) || target < 0 || target > 5 || !Number.isInteger(futureSemesters) || futureSemesters < 1 || futureSemesters > 20) {
      return res.status(400).json({ error: 'Enter a target between 0 and 5 and at least one future semester.' });
    }

    const profileSnap = await adminDb().doc(`users/${user.uid}`).get();
    const premium = isPremiumActive(profileSnap.data());
    const monthKey = new Date().toISOString().slice(0, 7);
    const usageRef = adminDb().doc(`academic_planner_usage/${user.uid}_${monthKey}`);
    let used = 0;
    await adminDb().runTransaction(async transaction => {
      const usageSnap = await transaction.get(usageRef);
      used = Number(usageSnap.data()?.count || 0);
      if (!premium && used >= 3) throw Object.assign(new Error('LIMIT_REACHED'), { code: 'LIMIT_REACHED' });
      if (!premium) transaction.set(usageRef, { userId: user.uid, month: monthKey, count: used + 1, updatedAt: new Date() }, { merge: true });
    });

    const result = calculateTargetGpa(currentGpas, target, futureSemesters);
    return res.status(200).json({ ...result, used: premium ? null : used + 1, limit: premium ? null : 3 });
  } catch (error: any) {
    if (error?.code === 'LIMIT_REACHED' || error?.message === 'LIMIT_REACHED') return res.status(429).json({ error: 'You have used your three free planning scenarios this month. Pro keeps planning unlimited.' });
    console.error('Academic planner error:', error);
    return res.status(500).json({ error: 'The planner could not complete that scenario.' });
  }
}
