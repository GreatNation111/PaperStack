import { Loader2 } from 'lucide-react';

// Enable only after Apple Developer and Firebase are configured for this build.
const appleEnabled = import.meta.env?.VITE_APPLE_SIGN_IN_ENABLED === 'true';

function GoogleMark() {
    return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}

function AppleMark() {
    return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path d="M16.37 12.72c.03 3.18 2.79 4.24 2.82 4.25-.02.08-.44 1.51-1.45 2.99-.87 1.27-1.77 2.53-3.2 2.56-1.4.03-1.85-.83-3.45-.83s-2.11.8-3.44.86c-1.37.05-2.42-1.37-3.3-2.64-1.8-2.6-3.17-7.34-1.33-10.54.92-1.59 2.55-2.59 4.33-2.62 1.35-.02 2.63.91 3.45.91.82 0 2.35-1.12 3.96-.96.67.03 2.57.27 3.79 2.05-.1.06-2.26 1.32-2.18 3.97zM14.3 5.3c.72-.87 1.2-2.08 1.07-3.3-1.03.04-2.28.69-3.02 1.56-.66.77-1.24 2-1.09 3.18 1.15.09 2.33-.58 3.04-1.44z" />
        </svg>
    );
}

export function AuthProviderButtons({
    disabled,
    busy,
    onGoogle,
    onApple,
}: {
    disabled: boolean;
    busy: boolean;
    onGoogle: () => void;
    onApple: () => void;
}) {
    return (
        <div className="space-y-3">
            <button
                type="button"
                onClick={onGoogle}
                disabled={disabled}
                className="w-full h-14 bg-card border border-border text-foreground rounded-xl font-bold hover:bg-accent/5 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
                {busy ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <><GoogleMark /> Google</>}
            </button>
            <button
                type="button"
                onClick={appleEnabled ? onApple : undefined}
                disabled={disabled || !appleEnabled}
                data-unavailable={!appleEnabled}
                className="w-full h-14 bg-card border border-border text-foreground rounded-xl font-bold hover:bg-accent/5 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
                {!appleEnabled ? <><AppleMark /><span>Apple<small>Coming soon</small></span></>
                    : busy ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <><AppleMark /> Apple</>}
            </button>
        </div>
    );
}
