import { cn } from '@/app/components/ui/utils';

export function ProBadge({ className }: { className?: string }) {
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center rounded-full bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500 px-1.5 py-px text-[10px] font-black uppercase tracking-wide text-amber-950',
                className,
            )}
        >
            Pro
        </span>
    );
}
