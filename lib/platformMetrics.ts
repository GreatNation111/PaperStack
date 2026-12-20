import { adminDb } from './firebaseAdmin.js';
import { isPremiumActive } from './premium.js';
import { paymentSchool, schoolPath, validSchool } from '../src/lib/campus.js';
import { lagosMonth, summarizeSchools, type PaymentRow } from '../src/lib/schoolMetrics.js';

function iso(value: any) {
  const date = value?.toDate?.() ?? new Date(value ?? NaN);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}
export async function platformMetrics(body: Record<string, unknown>) {
  const db = adminDb();
  const ledger = body.ledger === true;
  const [users, admins, schools, transactions] = await Promise.all([
    ledger ? null : db.collection('users').select('departmentId', 'isPremium', 'premiumExpiresAt').get(),
    ledger ? null : db.collection('admins').select().get(),
    ledger ? null : db.collection('schools').select().get(),
    db
      .collection('payments')
      .select(
        'schoolId',
        'amount',
        'currency',
        'provider',
        'status',
        'paidAt',
        'createdAt',
        'planName',
        'planId',
      )
      .get(),
  ]);
  const payments: PaymentRow[] = transactions.docs.map((doc) => {
    const p = doc.data();
    return {
      id: doc.id,
      school: validSchool(p.schoolId) ? p.schoolId : ':none',
      amount: Number(p.amount) || 0,
      currency: p.currency || 'NGN',
      provider: p.provider || 'paystack',
      status: p.status || 'unknown',
      date: iso(p.paidAt) || (p.status === 'success' ? '' : iso(p.createdAt)),
      plan: p.planName || p.planId || '',
    };
  });
  if (ledger) {
    const page = Math.max(0, Math.floor(Number(body.page) || 0));
    const matches = payments
      .filter((p) => !body.filter || p.school === body.filter)
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    return { payments: matches.slice(page * 50, page * 50 + 50), total: matches.length };
  }
  const ids = new Set(['unn', ...schools!.docs.map((d) => d.id)]);
  const staff = new Set(admins!.docs.map((d) => d.id));
  const profiles = users!.docs
    .filter((d) => !staff.has(d.id))
    .map((d) => {
      const data = d.data();
      let school = null;
      try {
        school = paymentSchool(data);
      } catch {
        /* Treat invalid legacy profiles as unassigned. */
      }
      return { school: school || ':none', active: isPremiumActive(data) };
    });
  const campuses = await Promise.all(
    [...ids].map(async (id) => {
      const count = async (kind: string) =>
        (await db.collection(schoolPath(id, kind)).count().get()).data().count;
      const [papers, contributors] = await Promise.all([count('papers'), count('contributors')]);
      return { id, papers, contributors };
    }),
  );
  const month = lagosMonth(new Date().toISOString());
  return { month, rows: summarizeSchools(campuses, profiles, payments, month) };
}
