import { useMemo, useState, type ComponentType } from 'react';
import { motion } from 'motion/react';
import { Pressable } from '@/app/components/ui/pressable';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/app/components/ui/sheet';

export interface QueueItem {
  id: string;
  title: string;
  detail: string;
  meta: string;
  status: 'open' | 'resolved';
  note?: string;
}

interface AdminQueueProps {
  title: string;
  subtitle: string;
  icon: ComponentType<{ className?: string; strokeWidth?: string | number }>;
  items: QueueItem[];
  loading: boolean;
  error: string;
  empty: string;
  busyId: string;
  onToggle: (item: QueueItem) => void;
}

export function AdminQueue({
  title,
  subtitle,
  icon: Icon,
  items,
  loading,
  error,
  empty,
  busyId,
  onToggle,
}: AdminQueueProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [selected, setSelected] = useState<QueueItem | null>(null);
  const openCount = items.filter((item) => item.status === 'open').length;
  const resolvedCount = items.length - openCount;
  const visible = useMemo(
    () => items.filter((item) => filter === 'all' || item.status === filter),
    [items, filter],
  );

  return (
    <div className="p-4 lg:p-8 space-y-6">
      <div className="flex flex-col gap-6 rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="h-6 w-6" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">{title}</h1>
            <p className="mt-1 text-sm text-secondary">{subtitle}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            ['Open', openCount],
            ['Resolved', resolvedCount],
            ['Total', items.length],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-2xl border border-border bg-background px-4 py-3">
              <div className="text-2xl font-black text-foreground">{value}</div>
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-secondary/70">{label}</div>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          {(['open', 'resolved', 'all'] as const).map((value) => (
            <Pressable
              key={value}
              onClick={() => setFilter(value)}
              className={`h-10 rounded-full px-4 text-xs font-bold uppercase tracking-wider ${filter === value ? 'bg-primary text-primary-foreground' : 'bg-muted text-secondary'}`}
            >
              {value}
            </Pressable>
          ))}
        </div>
      </div>

      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      {loading && <p className="text-sm text-secondary">Loading…</p>}
      {!loading && !visible.length && !error && (
        <div className="rounded-[2rem] border border-dashed border-border px-6 py-16 text-center text-sm text-secondary">
          {empty}
        </div>
      )}

      <div className="space-y-3">
        {visible.map((item, index) => (
          <motion.article
            key={item.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34, delay: Math.min(index, 8) * 0.03 }}
            className="rounded-2xl border border-border bg-card p-4"
          >
            <button type="button" onClick={() => setSelected(item)} className="pressable w-full text-left">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${item.status === 'resolved' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-700'}`}>
                  {item.status === 'resolved' ? 'Resolved' : 'Open'}
                </span>
                <span className="text-xs font-semibold text-secondary">{item.meta}</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-foreground">{item.title}</p>
              {item.detail && <p className="mt-1 line-clamp-2 text-sm text-secondary">{item.detail}</p>}
            </button>
            <Pressable
              disabled={busyId === item.id}
              onClick={() => onToggle(item)}
              className="mt-3 h-10 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            >
              {item.status === 'resolved' ? 'Reopen' : 'Resolve'}
            </Pressable>
          </motion.article>
        ))}
      </div>

      <Sheet open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent side="bottom" className="max-h-[85vh] rounded-t-3xl">
          <SheetHeader>
            <SheetTitle>{selected?.title}</SheetTitle>
          </SheetHeader>
          <div className="space-y-3 overflow-y-auto px-4 pb-6 text-sm">
            <p className="text-secondary">{selected?.meta}</p>
            {selected?.detail && <p className="whitespace-pre-wrap leading-relaxed text-foreground">{selected.detail}</p>}
            {selected?.note && <p className="text-secondary">Note: {selected.note}</p>}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
