import { requireAdultEligibility } from '../lib/adultEligibility.js';
import { assertAppCheck } from '../lib/appCheck.js';
import { applyCors } from '../lib/http.js';
import { adminDb, verifyActiveIdToken } from '../lib/firebaseAdmin.js';
import { isPremiumActive } from '../lib/premium.js';

interface TargetGpaCalculation {
  currentAverage: number | null;
  completedSemesters: number;
  requiredFutureGpa: number | null;
  achievable: boolean;
  maxAchievableCgpa: number | null;
}

function calculateTargetGpa(
  currentGpas: number[],
  target: number,
  futureSemesters: number
): TargetGpaCalculation {
  const validGpas = currentGpas.filter(gpa => Number.isFinite(gpa) && gpa >= 0 && gpa <= 5);
  const completedSemesters = validGpas.length;
  const sumCompleted = validGpas.reduce((sum, gpa) => sum + gpa, 0);
  const currentAverage = completedSemesters ? sumCompleted / completedSemesters : null;
  const validTarget = Number.isFinite(target) && target >= 0 && target <= 5;
  const validFuture = Number.isFinite(futureSemesters) && futureSemesters > 0;

  const requiredFutureGpa =
    validTarget && validFuture
      ? (target * (completedSemesters + futureSemesters) - sumCompleted) / futureSemesters
      : null;

  const maxAchievableCgpa =
    validFuture && completedSemesters + futureSemesters > 0
      ? (sumCompleted + 5 * futureSemesters) / (completedSemesters + futureSemesters)
      : null;

  return {
    currentAverage,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa !== null && requiredFutureGpa >= 0 && requiredFutureGpa <= 5,
    maxAchievableCgpa,
  };
}

function calculateTargetCgpaFromSummary(
  currentCgpa: number,
  completedSemesters: number,
  targetCgpa: number,
  futureSemesters: number
): TargetGpaCalculation {
  const validCurrent = Number.isFinite(currentCgpa) && currentCgpa >= 0 && currentCgpa <= 5;
  const validCompleted = Number.isInteger(completedSemesters) && completedSemesters >= 0;
  const validTarget = Number.isFinite(targetCgpa) && targetCgpa >= 0 && targetCgpa <= 5;
  const validFuture = Number.isInteger(futureSemesters) && futureSemesters > 0;

  if (!validCurrent || !validCompleted || !validTarget || !validFuture) {
    return {
      currentAverage: validCurrent ? currentCgpa : null,
      completedSemesters: validCompleted ? completedSemesters : 0,
      requiredFutureGpa: null,
      achievable: false,
      maxAchievableCgpa: null,
    };
  }

  const totalSemesters = completedSemesters + futureSemesters;
  const completedSum = currentCgpa * completedSemesters;
  const requiredFutureGpa = (targetCgpa * totalSemesters - completedSum) / futureSemesters;
  const maxAchievableCgpa = (completedSum + 5 * futureSemesters) / totalSemesters;

  return {
    currentAverage: completedSemesters > 0 ? currentCgpa : null,
    completedSemesters,
    requiredFutureGpa,
    achievable: requiredFutureGpa >= 0 && requiredFutureGpa <= 5,
    maxAchievableCgpa,
  };
}

export default async function handler(req: any, res: any) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    await assertAppCheck(req);
    const header = String(req.headers?.authorization || '');
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Sign in to calculate your target plan.' });
    const user = await verifyActiveIdToken(header.slice(7));
    await requireAdultEligibility(user.uid, user.email_verified === true);
    const target = Number(req.body?.target);
    const futureSemesters = Number(req.body?.futureSemesters);
    const hasSummaryOverride = req.body?.currentCgpa !== undefined && req.body?.completedSemesters !== undefined;
    const currentCgpaInput = Number(req.body?.currentCgpa);
    const completedSemestersInput = Number(req.body?.completedSemesters);
    const currentGpas = Array.isArray(req.body?.semesterGpas)
      ? req.body.semesterGpas.map(Number).filter((value: number) => Number.isFinite(value) && value >= 0 && value <= 5)
      : [];

    if (!Number.isFinite(target) || target < 0 || target > 5 || !Number.isInteger(futureSemesters) || futureSemesters < 1 || futureSemesters > 20) {
      return res.status(400).json({ error: 'Enter a target CGPA between 0.00 and 5.00 and between 1 and 20 future semesters.' });
    }
    if (
      hasSummaryOverride &&
      (!Number.isFinite(currentCgpaInput) ||
        currentCgpaInput < 0 ||
        currentCgpaInput > 5 ||
        !Number.isInteger(completedSemestersInput) ||
        completedSemestersInput < 0 ||
        completedSemestersInput > 20)
    ) {
      return res.status(400).json({ error: 'Enter a current CGPA between 0.00 and 5.00 and a valid number of completed semesters.' });
    }

    const result = hasSummaryOverride
      ? calculateTargetCgpaFromSummary(currentCgpaInput, completedSemestersInput, target, futureSemesters)
      : calculateTargetGpa(currentGpas, target, futureSemesters);

    if (result.requiredFutureGpa === null) {
      return res.status(400).json({ error: 'Check your target CGPA and semester numbers and try again.' });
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
      if (!premium) {
        transaction.set(usageRef, { userId: user.uid, month: monthKey, count: used + 1, updatedAt: new Date() }, { merge: true });
      }
    });

    return res.status(200).json({ ...result, used: premium ? null : used + 1, limit: premium ? null : 3 });
  } catch (error: any) {
    if (error?.code === 'age/required') return res.status(403).json({ error: 'Confirm your age before using PaperStack.' });
    if (error?.code === 'LIMIT_REACHED' || error?.message === 'LIMIT_REACHED') {
      return res.status(429).json({ error: 'You have used your 3 free target plans this month. Get Pro to continue creating target plans.' });
    }
    if (error?.statusCode === 401 || error?.code === 'auth/email-not-verified') {
      return res.status(error.code === 'auth/email-not-verified' ? 403 : 401).json({
        error: error.code === 'auth/email-not-verified' ? 'Verify your email, then try again.' : 'Sign in to calculate your target plan.',
      });
    }
    console.error('Academic planner error:', error);
    return res.status(500).json({ error: 'Could not calculate that target plan. Please try again.' });
  }
}
