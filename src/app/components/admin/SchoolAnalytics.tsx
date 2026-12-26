import { useEffect, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Users,
  Crown,
  Files,
  ArrowDownLeft,
  Clock3,
  ArrowUpRight,
  Info,
  Check,
  Copy,
  GraduationCap,
  X,
} from 'lucide-react';
import { postAdminAct } from '@/lib/adminApi';
import type { PaymentRow, SchoolRow, paymentLedger } from '@/lib/schoolMetrics';
import { usePlatformFilter } from './PlatformFilter';
import './insights.css';

type Result = Partial<ReturnType<typeof paymentLedger>> & { month?: string; rows?: SchoolRow[] };
const number = (v: number) => v.toLocaleString('en-NG', { maximumFractionDigits: 2 });
const money = (v: number, c = 'NGN') => (c === 'NGN' ? '₦' : c + ' ') + number(v);
const percent = (n: number, d: number) => (d ? number((n * 100) / d) + '%' : '—');
const colors = ['#9286ff', '#33c8af', '#ffb456', '#64b5ff', '#f588af'];
const statusName = (s: string) =>
  s === 'success' ? 'Paid' : s === 'initialized' ? 'Started' : s.charAt(0).toUpperCase() + s.slice(1);
function Transaction({ p, school }: { p: PaymentRow; school: string }) {
  const [copied, show] = useState('');
  const paid = p.status === 'success',
    failed = ['failed', 'abandoned', 'refunded'].includes(p.status);
  const Icon = paid ? ArrowDownLeft : failed ? ArrowUpRight : Clock3;
  const date = p.date
    ? new Date(p.date).toLocaleString('en-GB', {
        timeZone: 'Africa/Lagos',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Date unavailable';
  return (
    <details className="tx">
      <summary>
        <span className="tile">
          <Icon size={20} />
        </span>
        <span>
          <strong>{p.plan?.replaceAll('_', ' ') || 'Payment'}</strong>
          <small>{date}</small>
        </span>
        <span className="amount">
          <strong>{money(p.amount, p.currency)}</strong>
          <em className={paid ? 'paid' : failed ? 'failed' : 'pending'}>{statusName(p.status)}</em>
        </span>
        <ChevronRight className="arrow" size={15} />
      </summary>
      <dl>
        <dt>School at checkout</dt>
        <dd>{school}</dd>
        <dt>Provider</dt>
        <dd>
          {p.provider === 'paystack'
            ? 'Paystack'
            : p.provider === 'revenuecat'
              ? 'RevenueCat · estimated'
              : p.provider}
        </dd>
        <dt>Reference</dt>
        <dd>
          <button
            className="reference"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(p.id);
                show('Copied');
              } catch {
                show('Select the reference to copy');
              }
            }}
          >
            <span>{p.id}</span>
            {copied === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
          </button>
          <small role="status">{copied}</small>
        </dd>
      </dl>
    </details>
  );
}
function Wave() {
  return (
    <svg aria-hidden="true" className="wave" viewBox="0 0 250 155" preserveAspectRatio="none">
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={`M0 150 C100 ${130 - i * 4} 120 ${230 - i * 6} 183 ${105 - i * 3} S235 ${75 - i * 3} 265 ${40 - i * 3}`}
          fill="none"
          stroke="currentColor"
          strokeWidth=".85"
        />
      ))}
    </svg>
  );
}
export function SchoolAnalytics({ ledger = false }: { ledger?: boolean }) {
  const { filter, setFilter, label, schools, state } = usePlatformFilter();
  const [page, go] = useState(0),
    [refresh, reload] = useState(0);
  const [data, set] = useState<Result | null>(null),
    [error, fail] = useState('');
  const [input, type] = useState(''),
    [status, choose] = useState('');
  const [busy, loading] = useState(true);
  const [metric, pick] = useState<'students' | 'pro' | 'papers'>('students');
  const schoolFilter = ledger ? filter : '';
  useEffect(() => {
    let active = true;
    loading(true);
    fail('');
    const timer = setTimeout(
      () =>
        postAdminAct('platform-metrics', { ledger, page, filter: schoolFilter, status, search: input.trim() })
          .then((r) => {
            if (active) set(r);
          })
          .catch((e) => {
            if (active) fail(e.message);
          })
          .finally(() => {
            if (active) loading(false);
          }),
      input ? 280 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [ledger, page, schoolFilter, refresh, status, input]);
  const name = (id: string) => (id === ':none' ? 'Unassigned' : label(id));
  const rows = (data?.rows || [])
    .map((r, i) => ({ ...r, color: r.id === ':none' ? '#9caac2' : colors[i % colors.length] }))
    .filter((r) => !filter || r.id === filter);
  const sum = (key: keyof Omit<SchoolRow, 'id'>) => rows.reduce((s, r) => s + r[key], 0);
  const students = sum('students'),
    pro = sum('pro'),
    papers = sum('papers');
  const month = data?.month
    ? new Date(data.month + '-01T00:00:00Z').toLocaleDateString('en-GB', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
  const count = sum(metric);
  const summary = data?.summary;
  const total = data?.total || 0;
  let offset = 0;
  return (
    <section className="ps-insights">
      <header>
        <h1>{ledger ? 'Payments' : 'Schools analytics'}</h1>
        <button aria-label="Refresh" disabled={busy} onClick={() => reload((v) => v + 1)}>
          <RefreshCw size={18} className={busy ? 'animate-spin' : ''} />
        </button>
      </header>
      <div className="controls">
        <label>
          <Building2 size={17} />
          <span>{filter ? name(filter) : 'All schools'}</span>
          <ChevronDown size={16} />
          <select
            aria-label="School"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              go(0);
              choose('');
            }}
          >
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value=":none">Unassigned</option>
          </select>
        </label>
        {ledger && (
          <label>
            <SlidersHorizontal size={16} />
            <span>{status ? statusName(status) : 'Status'}</span>
            <select
              aria-label="Payment status"
              value={status}
              onChange={(e) => {
                go(0);
                choose(e.target.value);
              }}
            >
              <option value="">All statuses</option>
              {summary?.statuses.map((s) => (
                <option key={s} value={s}>
                  {statusName(s)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {state === 'error' && <p role="alert">School names are unavailable.</p>}
      {error ? (
        <p role="alert">
          {error} <button onClick={() => reload((v) => v + 1)}>Retry</button>
        </p>
      ) : !data ? (
        <div role="status" className="skeleton animate-pulse">
          Loading {ledger ? 'payments' : 'schools'}…
        </div>
      ) : (
        <>
          <div className="insight-grid">
            <div>
              <article className="overview">
                {ledger ? (
                  <Wave />
                ) : (
                  <svg viewBox="0 0 120 120" className="enrollment-ring" aria-hidden="true">
                    <circle cx="60" cy="60" r="49" stroke="#ffffff24" />
                    {rows.map((r) => {
                      const start = offset,
                        part = students ? (r.students * 100) / students : 0;
                      offset += part;
                      return (
                        part > 0 && (
                          <circle
                            key={r.id}
                            cx="60"
                            cy="60"
                            r="49"
                            pathLength="100"
                            stroke={r.color}
                            strokeDasharray={
                              Math.max(0.05, part - (part === 100 ? 0 : Math.min(part * 0.2, 1.1))) + ' 100'
                            }
                            strokeDashoffset={-start}
                          />
                        )
                      );
                    })}
                  </svg>
                )}
                <div className="lead">
                  <span>{ledger ? 'Paystack gross' : 'Total students'}</span>
                  <b>{ledger ? money(summary?.gross || 0) : number(students)}</b>
                  {ledger ? (
                    <span>All time · NGN</span>
                  ) : (
                    <span>
                      <i />
                      {number(students - (rows.find((r) => r.id === ':none')?.students || 0))} linked to a
                      school
                    </span>
                  )}
                </div>
                <div className="foot">
                  {ledger ? (
                    <>
                      <span>
                        Paid via Paystack<strong>{summary?.paid || 0}</strong>
                      </span>
                      <span>
                        All transactions<strong>{summary?.count || 0}</strong>
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        <Crown />
                        Active Pro<strong>{number(pro)}</strong>
                      </span>
                      <span>
                        Pro share<strong>{percent(pro, students)}</strong>
                      </span>
                      <span>
                        <Files />
                        Papers<strong>{number(papers)}</strong>
                      </span>
                    </>
                  )}
                </div>
              </article>
              {!ledger && (
                <div className="revenue">
                  <span className="tile">
                    <ArrowDownLeft size={20} />
                  </span>
                  <span>
                    <strong>Paystack gross</strong>
                    <small>{month} · Lagos</small>
                  </span>
                  <b>{money(sum('gross'))}</b>
                </div>
              )}
            </div>
            <div className="breakdown">
              <h2>
                {ledger ? 'Transactions' : 'School breakdown'}
                {ledger && <small>{total}</small>}
              </h2>
              {ledger ? (
                <div className="search">
                  <Search size={18} />
                  <input
                    aria-label="Search transactions"
                    type="text"
                    placeholder="Search reference, plan or amount"
                    value={input}
                    onChange={(e) => {
                      type(e.target.value);
                      go(0);
                    }}
                  />
                  {input && (
                    <button
                      aria-label="Clear search"
                      onClick={() => {
                        type('');
                        go(0);
                      }}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              ) : (
                <div className="segments">
                  {(['students', 'pro', 'papers'] as const).map((v, i) => (
                    <button key={v} aria-pressed={metric === v} onClick={() => pick(v)}>
                      {['Students', 'Active Pro', 'Papers'][i]}
                    </button>
                  ))}
                </div>
              )}
              <div className="records" aria-busy={busy}>
                {ledger
                  ? data.payments?.map((p) => <Transaction key={p.id} p={p} school={name(p.school)} />)
                  : rows.map((r) => {
                      const Icon = r.id === ':none' ? Users : GraduationCap;
                      return (
                        <details key={r.id}>
                          <summary>
                            <span
                              className="tile"
                              style={{ color: r.color, backgroundColor: r.color + '1c' }}
                            >
                              <Icon size={21} />
                            </span>
                            <span className="school">
                              <strong>{name(r.id)}</strong>
                              <span className="track">
                                <span
                                  style={{
                                    width: (count ? (r[metric] * 100) / count : 0) + '%',
                                    backgroundColor: r.color,
                                  }}
                                />
                              </span>
                            </span>
                            <span className="amount">
                              <strong>{number(r[metric])}</strong>
                              <small>{percent(r[metric], count)}</small>
                            </span>
                            <ChevronRight size={16} className="arrow" />
                          </summary>
                          <dl>
                            {[
                              ['Students', number(r.students)],
                              ['Active Pro', number(r.pro)],
                              ['Pro share', percent(r.pro, r.students)],
                              ['Papers', number(r.papers)],
                              ['Contributors', number(r.contributors)],
                              ['Gross · ' + month, money(r.gross)],
                            ].map(([key, value]) => (
                              <div key={key}>
                                <dt>{key}</dt>
                                <dd>{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      );
                    })}
                {!(ledger ? data.payments?.length : rows.length) && (
                  <p className="empty">
                    {ledger ? 'No matching transactions' : 'No records for this school'}
                  </p>
                )}
              </div>
              {ledger && (total > 50 || page > 0) && (
                <footer>
                  <button disabled={busy || !page} onClick={() => go(page - 1)}>
                    Previous
                  </button>
                  Page {page + 1}
                  <button disabled={busy || (page + 1) * 50 >= total} onClick={() => go(page + 1)}>
                    Next
                  </button>
                </footer>
              )}
              <details className="help">
                <summary>
                  <Info size={15} />
                  {ledger ? 'About these payments' : 'How these figures work'}
                </summary>
                <p>
                  {ledger
                    ? 'Totals cover the selected school across all dates. Search and status narrow the list only. Times are in Lagos. Unassigned means no school was recorded at checkout. Store amounts are estimates.'
                    : 'Student counts use current profiles. Active Pro includes complimentary access. The ring shows enrollment by school. Monthly gross includes successful NGN Paystack payments grouped by school at checkout. Unassigned means no school was recorded.'}
                </p>
              </details>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
