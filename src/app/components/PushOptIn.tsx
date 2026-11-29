import { Bell } from 'lucide-react';

export function PushOptIn({ onAllow, onLater }: { onAllow: () => void; onLater: () => void }) {
    return (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
            <Bell className="h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">Remind me before exams</span>
            <button type="button" onClick={onLater} className="text-xs font-bold text-secondary">
                Later
            </button>
            <button type="button" onClick={onAllow} className="text-xs font-black text-primary">
                On
            </button>
        </div>
    );
}
