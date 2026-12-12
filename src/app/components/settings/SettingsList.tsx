import { Children, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Pressable } from '@/app/components/ui/pressable';
import { Switch } from '@/app/components/ui/switch';
import { cn } from '@/app/components/ui/utils';
import { lightHaptic } from '@/lib/haptics';

/** Shared outline weight for every profile icon and chevron. */
export const SETTINGS_STROKE = 1.75;
export const settingsIconClass = 'h-[18px] w-[18px]';

const chevronClass = 'h-[18px] w-[18px] shrink-0';

function IconTile({ children, tone }: { children: ReactNode; tone: 'default' | 'destructive' }) {
  return (
    <span
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
        tone === 'destructive' ? 'bg-destructive/10 text-destructive' : 'bg-accent/10 text-accent',
      )}
    >
      {children}
    </span>
  );
}

function RowCopy({
  title,
  subtitle,
  subtitleClassName,
  tone,
}: {
  title: string;
  subtitle?: string;
  subtitleClassName?: string;
  tone: 'default' | 'destructive';
}) {
  return (
    <span className="min-w-0 flex-1">
      <span className={cn('block truncate text-base font-semibold leading-5', tone === 'destructive' ? 'text-destructive' : 'text-foreground')}>
        {title}
      </span>
      {subtitle ? (
        <span className={cn('block truncate text-sm font-normal leading-5', subtitleClassName ?? 'text-secondary')}>
          {subtitle}
        </span>
      ) : null}
    </span>
  );
}

export function SettingsSection({
  title,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & {
  title?: string;
  children: ReactNode;
}) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;

  return (
    <section className={cn('mb-4', className)} {...props}>
      {title ? (
        <h2 className="mb-1.5 px-1 text-[13px] font-medium uppercase tracking-[0.06em] text-secondary">
          {title}
        </h2>
      ) : null}
      <div className="rounded-2xl border border-border bg-card">
        {rows.map((row, index) => (
          <div
            key={index}
            className={cn(
              index === 0 && 'overflow-hidden rounded-t-2xl',
              index === rows.length - 1 && 'overflow-hidden rounded-b-2xl',
            )}
          >
            {index > 0 ? <div className="ml-[60px] h-px bg-border" aria-hidden="true" /> : null}
            {row}
          </div>
        ))}
      </div>
    </section>
  );
}

type RowProps = {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  subtitleClassName?: string;
  trailing?: ReactNode;
  chevron?: boolean;
  tone?: 'default' | 'destructive';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'>;

export function SettingsRow({
  icon,
  title,
  subtitle,
  subtitleClassName,
  trailing,
  chevron,
  tone = 'default',
  className,
  onClick,
  type = 'button',
  ...props
}: RowProps) {
  const showChevron = chevron ?? (trailing == null && typeof onClick === 'function');
  const body = (
    <>
      <IconTile tone={tone}>{icon}</IconTile>
      <RowCopy title={title} subtitle={subtitle} subtitleClassName={subtitleClassName} tone={tone} />
      {trailing}
      {showChevron ? (
        <ChevronRight
          className={cn(chevronClass, tone === 'destructive' ? 'text-destructive/45' : 'text-secondary/70')}
          strokeWidth={SETTINGS_STROKE}
        />
      ) : null}
    </>
  );
  const rowClass = 'flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left';
  if (typeof onClick !== 'function') {
    return <div className={cn(rowClass, className)}>{body}</div>;
  }
  return (
    <Pressable
      type={type}
      onClick={(event) => {
        lightHaptic();
        onClick(event);
      }}
      className={cn(rowClass, 'active:bg-muted/50', className)}
      {...props}
    >
      {body}
    </Pressable>
  );
}

export function SettingsValueRow({
  icon,
  title,
  value,
}: {
  icon: ReactNode;
  title: string;
  value: string;
}) {
  return (
    <div className="flex min-h-[60px] items-center gap-3 px-4 py-3">
      <IconTile tone="default">{icon}</IconTile>
      <span className="min-w-0 flex-1 truncate text-base font-semibold leading-5 text-foreground">{title}</span>
      <span className="shrink-0 text-sm text-secondary">{value}</span>
    </div>
  );
}

export function SettingsToggleRow({
  icon,
  title,
  subtitle,
  checked,
  disabled,
  onCheckedChange,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-[60px] items-center gap-3 px-4 py-3">
      <IconTile tone="default">{icon}</IconTile>
      <RowCopy title={title} subtitle={subtitle} tone="default" />
      <Switch
        checked={checked}
        disabled={disabled}
        aria-label={title}
        onCheckedChange={(next) => {
          lightHaptic();
          onCheckedChange(next);
        }}
      />
    </div>
  );
}
