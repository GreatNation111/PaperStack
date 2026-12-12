import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { fetchActivityStats } from '@/lib/adminApi';

interface WeekBar {
  weekStart: string;
  active: number;
  returning: number | null;
  newUsers: number;
  recorded: boolean;
}

interface ActivityPayload {
  weeklyActive: number;
  weeklyReturning: number | null;
  newThisWeek: number;
  trend: WeekBar[];
}

const SAMPLE: ActivityPayload = {
  weeklyActive: 128,
  weeklyReturning: 74,
  newThisWeek: 19,
  trend: [40, 52, 48, 61, 70, 66, 90, 128].map((active, index) => ({
    weekStart: ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'][index],
    active,
    returning: Math.round(active * 0.6),
    newUsers: Math.round(active * 0.15),
    recorded: true,
  })),
};

function label(weekStart: string) {
  const date = new Date(`${weekStart}T12:00:00+01:00`);
  if (Number.isNaN(date.getTime())) return weekStart;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function AdminActivityCard() {
  const preview = import.meta.env.DEV
    && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('preview') === 'stats';
  const [stats, setStats] = useState<ActivityPayload | null>(preview ? SAMPLE : null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (preview) return;
    let active = true;
    void fetchActivityStats()
      .then((payload) => {
        if (!active) return;
        setStats({
          weeklyActive: Number(payload.weeklyActive) || 0,
          weeklyReturning: typeof payload.weeklyReturning === 'number' ? payload.weeklyReturning : null,
          newThisWeek: Number(payload.newThisWeek) || 0,
          trend: Array.isArray(payload.trend) ? payload.trend as WeekBar[] : [],
        });
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load activity.');
      });
    return () => {
      active = false;
    };
  }, [preview]);

  const peak = Math.max(1, ...(stats?.trend.map((week) => week.active) || [1]));

  return (
    <section className="rounded-[2rem] border border-border bg-card p-6 md:p-8">
      <div className="flex items-start gap-4">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Activity className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-xl font-black tracking-tight text-foreground">Students this week</h2>
          <p className="mt-1 text-sm text-secondary">Counts, not a full user read. Earlier weeks fill in from the daily snapshot.</p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ['Weekly active', stats ? String(stats.weeklyActive) : '—'],
          ['Returning', stats ? (stats.weeklyReturning == null ? '—' : String(stats.weeklyReturning)) : '—'],
          ['New this week', stats ? String(stats.newThisWeek) : '—'],
        ].map(([name, value]) => (
          <div key={name} className="rounded-2xl border border-border bg-background px-4 py-4">
            <div className="text-3xl font-black text-foreground">{value}</div>
            <div className="mt-1 text-[10px] font-black uppercase tracking-[0.16em] text-secondary/70">{name}</div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex h-28 items-end gap-2">
        {(stats?.trend || []).map((week) => (
          <div key={week.weekStart} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-20 w-full items-end">
              <div
                className={`w-full rounded-t-lg ${week.recorded ? 'bg-primary' : 'bg-muted'}`}
                style={{ height: `${Math.max(week.recorded ? 8 : 4, (week.active / peak) * 100)}%` }}
                title={`${week.active} active`}
              />
            </div>
            <span className="text-[10px] text-secondary">{label(week.weekStart)}</span>
          </div>
        ))}
      </div>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
  );
}
