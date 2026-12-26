import { Bell } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/app/components/ui/drawer';
import { Pressable } from '@/app/components/ui/pressable';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';

function SheetBody({
    busy,
    onNotNow,
    onTurnOn,
}: {
    busy: boolean;
    onNotNow: () => void;
    onTurnOn: () => void;
}) {
    return (
        <div className="mx-auto w-full max-w-md px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1">
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
                <Bell className="h-5 w-5" strokeWidth={2.25} />
            </div>
            <h2 className="text-center text-lg font-black tracking-tight text-foreground">Never miss your exam</h2>
            <p className="mt-1 text-center text-sm font-semibold text-foreground">Get a reminder before your exam?</p>
            <p className="mt-1 text-center text-sm text-secondary">Only exam reminders and study nudges. Nothing else.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
                <Pressable
                    onClick={onNotNow}
                    data-ps-back-dismiss
                    disabled={busy}
                    className="h-12 rounded-2xl bg-muted text-sm font-bold text-foreground disabled:opacity-60"
                >
                    Not now
                </Pressable>
                <Pressable
                    onClick={onTurnOn}
                    disabled={busy}
                    className="h-12 rounded-2xl bg-primary text-sm font-black text-primary-foreground disabled:opacity-60"
                >
                    Turn on
                </Pressable>
            </div>
        </div>
    );
}

export function ExamReminderSheet({
    open,
    busy = false,
    onNotNow,
    onTurnOn,
}: {
    open: boolean;
    busy?: boolean;
    onNotNow: () => void;
    onTurnOn: () => void;
}) {
    const reduced = usePrefersReducedMotion();

    if (reduced) {
        if (!open) return null;
        return (
            <div className="fixed inset-0 z-[80] flex items-end bg-black/55" role="presentation" onClick={onNotNow}>
                <div
                    className="w-full rounded-t-[1.75rem] border border-border bg-background shadow-2xl"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="exam-reminder-title"
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-muted" />
                    <div id="exam-reminder-title">
                        <SheetBody busy={busy} onNotNow={onNotNow} onTurnOn={onTurnOn} />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <Drawer open={open} onOpenChange={(next) => { if (!next) onNotNow(); }} shouldScaleBackground={false}>
            <DrawerContent className="mx-auto max-w-xl border-border bg-background">
                <DrawerTitle className="sr-only">Never miss your exam</DrawerTitle>
                <DrawerDescription className="sr-only">Only exam reminders and study nudges. Nothing else.</DrawerDescription>
                <SheetBody busy={busy} onNotNow={onNotNow} onTurnOn={onTurnOn} />
            </DrawerContent>
        </Drawer>
    );
}
