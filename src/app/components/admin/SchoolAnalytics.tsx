import { useEffect, useState } from 'react';
import { postAdminAct } from '@/lib/adminApi';
import type { PaymentRow, SchoolRow } from '@/lib/schoolMetrics';
import { PlatformFilter, usePlatformFilter } from './PlatformFilter';
type Result = { month?: string; rows?: SchoolRow[]; payments?: PaymentRow[]; total?: number };
export function SchoolAnalytics({ ledger = false }: { ledger?: boolean }) {
  const directory = usePlatformFilter();
  const [page, go] = useState(0);
  const [refresh, reload] = useState(0);
  const [data, set] = useState<Result | null>(null);
  const [error, fail] = useState('');
  const filter = ledger ? directory.filter : '';
  useEffect(() => {
    let active = true;
    set(null);
    fail('');
    postAdminAct('platform-metrics', { ledger, page, filter })
      .then((r) => {
        if (active) set(r);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [ledger, page, filter, refresh]);
  const rows = data?.rows?.filter((r) => !directory.filter || r.id === directory.filter) ?? [];
  const total = rows.reduce(
    (s, r) => ({
      students: s.students + r.students,
      pro: s.pro + r.pro,
      gross: s.gross + r.gross,
      papers: s.papers + r.papers,
      contributors: s.contributors + r.contributors,
    }),
    { students: 0, pro: 0, gross: 0, papers: 0, contributors: 0 },
  );
  const title = (id: string) => (id === ':none' ? 'Unassigned' : directory.label(id));
  const headings = ledger
    ? ['Date (Lagos)', 'School at checkout', 'Plan', 'Amount', 'Status', 'Provider', 'Reference']
    : ['School', 'Students', 'Active Pro', 'Pro share', 'Paystack gross', 'Papers', 'Contributors'];
  const cells = (values: (string | number)[]) =>
    values.map((v, i) => (
      <td key={i} className="p-4">
        {v}
      </td>
    ));
  const stats = (name: string, r: typeof total) =>
    cells([
      name,
      r.students,
      r.pro,
      r.students ? ((100 * r.pro) / r.students).toFixed(1) + '%' : '—',
      '₦' + r.gross.toLocaleString(),
      r.papers,
      r.contributors,
    ]);
  return (
    <section className="space-y-5 text-foreground min-w-0">
      <h1 className="text-3xl font-bold">{ledger ? 'Payments' : 'Schools analytics'}</h1>
      <div className="flex gap-3 justify-between flex-wrap">
        <PlatformFilter directory={directory} unknown="Unassigned" onChange={() => go(0)} />
        <button className="px-4 rounded-xl bg-card border border-border" onClick={() => reload((v) => v + 1)}>
          Refresh
        </button>
      </div>
      <p className="text-sm text-secondary">
        {ledger
          ? 'School is recorded when checkout starts. Older payments without a recorded school appear under Unassigned. Store amounts are estimates.'
          : `Student profiles and active Pro access reflect current enrollment, including complimentary access. Gross covers successful Paystack payments for ${data?.month || 'this month'} (Lagos), grouped by school at checkout. Unassigned includes missing school records.`}
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p role="status">Loading…</p>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap text-left tabular-nums">
            <thead className="text-secondary">
              <tr>
                {headings.map((h) => (
                  <th className="p-4" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ledger
                ? data.payments?.map((p) => (
                    <tr key={p.id} className="border-t border-border">
                      {cells([
                        p.date ? new Date(p.date).toLocaleString('en-GB', { timeZone: 'Africa/Lagos' }) : '—',
                        title(p.school),
                        p.plan,
                        p.currency + ' ' + p.amount.toLocaleString(),
                        p.status,
                        p.provider,
                        p.id,
                      ])}
                    </tr>
                  ))
                : rows.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      {stats(title(r.id), r)}
                    </tr>
                  ))}
            </tbody>
            {!ledger && (
              <tfoot className="font-bold border-t border-border">
                <tr>{stats('Total', total)}</tr>
              </tfoot>
            )}
          </table>
          {ledger && (
            <footer className="p-4 flex justify-between">
              <button disabled={!page} onClick={() => go(page - 1)}>
                Previous
              </button>
              {data.total} records · Page {page + 1}
              <button disabled={(page + 1) * 50 >= (data.total || 0)} onClick={() => go(page + 1)}>
                Next
              </button>
            </footer>
          )}
        </div>
      )}
    </section>
  );
}
