import { useEffect, useState } from 'react';
import { Search, RefreshCw, ArrowDown, Ticket } from 'lucide-react';
import { postAdminAct } from '@/lib/adminApi';
import './insights.css';
type Person = { uid: string; email: string; name: string; code: string; joined: string };
type Step = { state: string; at: string; expiry: string; last: string; checked: string };
type Entry = {
  student: Person;
  inviter: Person | null;
  code: string;
  department: string;
  level: string;
  onboarding: Step;
  paid: Step;
  payment: string;
};
type Result = { account?: Person; missing?: boolean; incoming?: Entry; entries?: Entry[]; next?: string };
const date = (value: string) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        timeZone: 'Africa/Lagos',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Unknown';
export function ReferralDesk() {
  const [input, type] = useState(''),
    [term, search] = useState(''),
    [pages, go] = useState(['']),
    [rev, reload] = useState(0);
  const [data, set] = useState<Result>({}),
    [message, say] = useState(''),
    [busy, lock] = useState(false),
    [pending, wait] = useState(true);
  useEffect(() => {
    let live = true;
    wait(true);
    set({});
    postAdminAct('referrals', { term, cursor: pages[pages.length - 1] })
      .then((r) => {
        if (live) set(r);
      })
      .catch(() => {
        if (live) say('Could not load referrals. Refresh to retry.');
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [term, pages, rev]);
  function find(value: string) {
    say('');
    type(value);
    search(value.trim());
    go(['']);
  }
  async function retry(item: Entry, kind: 'onboarding' | 'paid') {
    if (
      busy ||
      !confirm(
        'Recheck ' +
          item.student.name +
          ' and credit ' +
          (kind === 'paid' ? 7 : 3) +
          ' days to ' +
          item.inviter?.name +
          ' if eligible?',
      )
    )
      return;
    lock(true);
    say('');
    try {
      const r = await postAdminAct('retry-referral', { userId: item.student.uid, kind });
      say(String(r.message));
      reload((v) => v + 1);
    } catch {
      say('Could not confirm credit. Refresh and check the reward before retrying.');
    } finally {
      lock(false);
    }
  }
  function profile(person: Person) {
    return (
      <button className="text-left w-full py-1" disabled={busy} onClick={() => find(person.uid)}>
        <strong>{person.name}</strong>
        <small>{person.email || person.uid}</small>
      </button>
    );
  }
  function entry(item: Entry) {
    return (
      <article className="rounded-3xl bg-card border border-border p-4 space-y-3" key={item.student.uid}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ticket size={17} />
            <b className="font-mono">{item.code}</b>
          </div>
          <small>{date(item.student.joined)}</small>
        </div>
        <div>
          {item.inviter ? profile(item.inviter) : 'Owner unavailable'}
          <small className="flex items-center gap-1">
            <ArrowDown size={13} /> Invited
          </small>
          {profile(item.student)}
          <small>{[item.department, item.level].filter(Boolean).join(' · ')}</small>
        </div>
        {(['onboarding', 'paid'] as const).map((k) => {
          const s = item[k];
          return (
            <div className="border-t border-border pt-3" key={k}>
              <div className="flex items-center justify-between gap-2">
                <strong>{k === 'paid' ? 'Upgrade · 7 days' : 'Setup · 3 days'}</strong>
                <em className={s.state === 'Granted' ? 'paid' : 'pending'}>{s.state}</em>
              </div>
              {s.at && <small>Credited {date(s.at)}</small>}
              {s.expiry && <small>Expiry after credit · {date(s.expiry)}</small>}
              {s.last && s.state !== 'Granted' && (
                <small>
                  Last check · {s.last} · {date(s.checked)}
                </small>
              )}
              {k === 'paid' && item.payment && <small>Payment · {item.payment}</small>}
              {s.state === 'Eligible' && (
                <button
                  disabled={busy}
                  className="mt-2 w-full rounded-xl bg-indigo-600 text-white py-3"
                  onClick={() => retry(item, k)}
                >
                  Recheck and credit
                </button>
              )}
            </div>
          );
        })}
      </article>
    );
  }
  return (
    <section className="ps-insights">
      <header>
        <h1>Referrals</h1>
        <button disabled={pending || busy} aria-label="Refresh" onClick={() => reload((v) => v + 1)}>
          <RefreshCw className={pending ? 'animate-spin' : ''} size={18} />
        </button>
      </header>
      <form
        className="search my-4"
        onSubmit={(e) => {
          e.preventDefault();
          find(input);
        }}
      >
        <input
          aria-label="Find a referral"
          placeholder="Email, account ID or invite code"
          value={input}
          onChange={(e) => type(e.target.value)}
        />
        <button disabled={busy} aria-label="Search">
          <Search size={18} />
        </button>
      </form>
      <small>
        Search either account to trace an invite. Times are in Lagos. Setup rewards are limited to 12 per
        inviter per day.
      </small>
      {term && (
        <button className="py-3 font-semibold" disabled={busy} onClick={() => find('')}>
          ← All linked invites
        </button>
      )}
      {message && (
        <p className="sticky top-20 z-10 bg-card p-3 rounded-xl border border-border" role="status">
          {message}
        </p>
      )}
      {pending ? (
        <p role="status" className="skeleton">
          Checking rewards…
        </p>
      ) : data.missing ? (
        <p className="skeleton">No account or invite code found.</p>
      ) : (
        <>
          {data.account && (
            <>
              <article className="overview">
                <b>{data.account.name}</b>
                <p>{data.account.email}</p>
                <p className="mt-3">Invite code · {data.account.code || 'None issued'}</p>
              </article>
              <h2>Invited by</h2>
              {data.incoming ? (
                entry(data.incoming)
              ) : (
                <p className="skeleton">
                  No referral code recorded at signup. A shared link alone cannot confirm attribution.
                </p>
              )}
            </>
          )}
          <h2>{term ? 'Invites sent' : 'Linked invites'}</h2>
          <div className="grid gap-4 xl:grid-cols-2">{data.entries?.map(entry)}</div>
          {data.entries?.length === 0 && <p className="skeleton">No linked invites.</p>}
          {(pages.length > 1 || data.next) && (
            <footer>
              <button disabled={busy || pages.length === 1} onClick={() => go(pages.slice(0, -1))}>
                Previous
              </button>
              Page {pages.length}
              <button disabled={busy || !data.next} onClick={() => go([...pages, data.next!])}>
                Next
              </button>
            </footer>
          )}
        </>
      )}
    </section>
  );
}
