import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, Share2, X } from 'lucide-react';
import { REFERRAL_ONBOARDING_DAILY_CAP, REFERRAL_ONBOARDING_DAYS, REFERRAL_PAID_DAYS } from '@/lib/growth';

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.456 5.711 1.457h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z" />
        </svg>
    );
}

function inviteCopy(pro: boolean) {
    const joinedDays = REFERRAL_ONBOARDING_DAYS;
    const upgradeDays = REFERRAL_PAID_DAYS;
    const reward = `${joinedDays} days when they finish setup, and ${upgradeDays} more when they upgrade. Up to ${REFERRAL_ONBOARDING_DAILY_CAP} setup rewards per day (Lagos time).`;
    return {
        headline: pro ? 'Invite friends, add free days to your Pro' : 'Invite friends, get free Pro',
        detail: pro
            ? `Get ${joinedDays} more days on your Pro when a friend finishes setup, and ${upgradeDays} more when they upgrade.`
            : `Get ${joinedDays} Pro days when a friend finishes setup, and ${upgradeDays} more when they upgrade.`,
        steps: [
            { title: 'Share your link', body: 'Send your invite to a friend.' },
            { title: 'Your friend joins with it', body: 'They use your link or code at signup, verify their email and save their department and level.' },
            pro
                ? { title: 'Days are added to your Pro', body: reward }
                : { title: 'You get Pro days', body: reward },
        ],
        note: pro
            ? 'Days are added to your current plan automatically.'
            : 'Days are added to your account automatically.',
    };
}

function HowItWorks({
    pro,
    onClose,
}: {
    pro: boolean;
    onClose: () => void;
}) {
    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const copy = inviteCopy(pro);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const panel = panelRef.current;
            if (!panel) return;
            const focusable = [...panel.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])')];
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', onKey);
        };
    }, [onClose]);

    return createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center">
            <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close" onClick={onClose} />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="invite-how-sheet"
                className="relative w-full max-w-xl rounded-t-3xl border border-border bg-card px-4 pt-3 text-foreground shadow-2xl"
                style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
                <div className="flex items-center justify-between gap-3">
                    <h2 id={titleId} className="text-base font-semibold">How it works</h2>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="grid h-8 w-8 place-items-center rounded-full text-secondary hover:bg-muted"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <ol className="mt-3 space-y-3">
                    {copy.steps.map((step, index) => (
                        <li key={step.title} className="flex items-start gap-3">
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-foreground">
                                {index + 1}
                            </span>
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold leading-snug">{step.title}</span>
                                <span className="mt-0.5 block text-xs leading-snug text-secondary">{step.body}</span>
                            </span>
                        </li>
                    ))}
                </ol>
                <p className="mt-4 text-xs leading-snug text-secondary">{copy.note}</p>
            </div>
        </div>,
        document.body,
    );
}

export function InviteFriends({
    joined,
    code,
    pro = false,
    busy = false,
    embedded = false,
    onWhatsApp,
    onShare,
}: {
    joined: number;
    code?: string | null;
    pro?: boolean;
    busy?: boolean;
    /** Drop the card frame when the invite already sits in a sheet. */
    embedded?: boolean;
    onWhatsApp: () => void;
    onShare?: (() => void) | null;
}) {
    const [howOpen, setHowOpen] = useState(false);
    const howRef = useRef<HTMLButtonElement>(null);
    const closeHow = useCallback(() => {
        setHowOpen(false);
        howRef.current?.focus();
    }, []);
    const count = Number.isInteger(joined) && joined > 0 ? joined : 0;
    const inviteCode = typeof code === 'string' ? code.trim() : '';
    const copy = inviteCopy(pro);

    return (
        <div className={embedded ? '' : 'rounded-xl border border-border bg-card p-3'} data-testid="invite-friends">
            <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-semibold leading-snug text-foreground">{copy.headline}</p>
                {onShare && (
                    <button
                        type="button"
                        onClick={onShare}
                        aria-label="Share invite"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-secondary hover:bg-muted"
                    >
                        <Share2 className="h-4 w-4" />
                    </button>
                )}
            </div>
            <p className="mt-1 text-xs leading-snug text-secondary">{copy.detail}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 text-[11px] leading-snug text-secondary">
                    <span className="font-medium">{inviteCode ? 'Your invite code' : 'Your invite link'}</span>
                    {inviteCode ? (
                        <span className="ml-1.5 font-mono text-xs font-semibold tracking-wide text-foreground">{inviteCode}</span>
                    ) : null}
                </p>
                <button
                    ref={howRef}
                    type="button"
                    onClick={() => setHowOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={howOpen}
                    data-testid="invite-how-it-works"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-blue-300"
                >
                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    How it works
                </button>
            </div>
            <div className="mt-2.5 flex items-center gap-2">
                <button
                    type="button"
                    onClick={onWhatsApp}
                    disabled={busy}
                    className="flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-500/10 text-sm font-semibold text-emerald-700 hover:bg-emerald-500/15 disabled:opacity-60 dark:text-emerald-400"
                >
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp
                </button>
                {count > 0 && (
                    <span className="shrink-0 text-xs text-secondary">{count} joined</span>
                )}
            </div>
            {howOpen && <HowItWorks pro={pro} onClose={closeHow} />}
        </div>
    );
}
