export type PaymentRow = {
  id: string;
  school: string;
  amount: number;
  currency: string;
  provider: string;
  status: string;
  date: string;
  plan: string;
};
export type CampusCounts = { id: string; papers: number; contributors: number };
export function lagosMonth(date: string) {
  const ms = Date.parse(date);
  return Number.isFinite(ms) ? new Date(ms + 3600000).toISOString().slice(0, 7) : '';
}
export function summarizeSchools(
  campuses: CampusCounts[],
  profiles: { school: string; active: boolean }[],
  payments: PaymentRow[],
  month: string,
) {
  const totals = new Map(campuses.map((c) => [c.id, { ...c, students: 0, pro: 0, gross: 0 }]));
  function row(id: string) {
    if (!totals.has(id)) totals.set(id, { id, students: 0, pro: 0, gross: 0, contributors: 0, papers: 0 });
    return totals.get(id)!;
  }
  for (const p of profiles) {
    const r = row(p.school);
    r.students++;
    if (p.active) r.pro++;
  }
  for (const p of payments)
    if (
      p.status === 'success' &&
      p.provider === 'paystack' &&
      p.currency === 'NGN' &&
      p.amount > 0 &&
      lagosMonth(p.date) === month
    )
      row(p.school).gross += p.amount;
  return Array.from(totals.values());
}
export type SchoolRow = ReturnType<typeof summarizeSchools>[number];

export function paymentLedger(payments: PaymentRow[], body: Record<string, unknown>) {
  const page = Math.max(0, Math.floor(Number(body.page) || 0));
  const selected = payments.filter((p) => !body.filter || p.school === body.filter);
  const settled = selected.filter(
    (p) => p.status === 'success' && p.provider === 'paystack' && p.currency === 'NGN' && p.amount > 0,
  );
  const query = String(body.search || '')
    .trim()
    .toLowerCase();
  const matches = selected
    .filter(
      (p) =>
        (!body.status || p.status === body.status) &&
        (!query ||
          [p.plan, p.id, p.provider, p.currency, String(p.amount)].some((v) =>
            String(v).toLowerCase().includes(query),
          )),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return {
    payments: matches.slice(page * 50, page * 50 + 50),
    total: matches.length,
    summary: {
      gross: settled.reduce((n, p) => n + p.amount, 0),
      paid: settled.length,
      count: selected.length,
      statuses: [...new Set(selected.map((p) => p.status))].sort(),
    },
  };
}
