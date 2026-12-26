/** Pure, device-independent decisions; tested with simulated viewport and back states. */
export function visibleViewportHeight({ layoutHeight, visualHeight, visualScale = 1, restingHeight, keyboardHeight }: {
    layoutHeight: number;
    visualHeight?: number;
    visualScale?: number;
    restingHeight: number;
    keyboardHeight: number;
}): number {
    // Pinching the page must not be interpreted as a software keyboard.
    const visual = visualHeight && Math.abs(visualScale - 1) <= 0.02 ? visualHeight : layoutHeight;
    const keyboardLimit = keyboardHeight > 0 ? restingHeight - keyboardHeight : layoutHeight;
    return Math.max(1, Math.round(Math.min(layoutHeight, visual, keyboardLimit > 0 ? keyboardLimit : layoutHeight)));
}

export const clampPaperZoom = (value: number): number => Math.max(0.5, Math.min(2, Math.round(value * 100) / 100));

export const NATIVE_ROOT_ROUTES = new Set(['/home', '/welcome', '/signin', '/signup', '/splash', '/']);
export function nativeBackAction(state: {
    keyboard: boolean;
    overlay: boolean;
    reader: boolean;
    canGoBack: boolean;
    path: string;
    signedIn: boolean;
}): 'keyboard' | 'overlay' | 'reader' | 'history' | 'home' | 'minimize' {
    if (state.keyboard) return 'keyboard';
    if (state.overlay) return 'overlay';
    if (state.reader) return 'reader';
    if (state.canGoBack) return 'history';
    if (state.signedIn && !NATIVE_ROOT_ROUTES.has(state.path)) return 'home';
    return 'minimize';
}

export function visibleNativeOverlay(): HTMLElement | undefined {
    const overlays = [...document.querySelectorAll<HTMLElement>(
        '[role="dialog"][aria-modal="true"], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]',
    )];
    return overlays.reverse().find((node) => node.getClientRects().length > 0 && !node.closest('[aria-hidden="true"]'));
}

/** A custom overlay may consume the event; Radix handles Escape itself. Never
 *  trigger a confirmation/destructive action when the user just presses Back. */
export function dismissNativeOverlay(overlay: HTMLElement): void {
    const cancel = overlay.querySelector<HTMLButtonElement>('[data-ps-back-dismiss]');
    if (cancel) {
        if (!cancel.disabled && cancel.getAttribute('aria-disabled') !== 'true') cancel.click();
        return;
    }
    // Radix/Vaul have their own focused-layer Escape handling. Do not close
    // an unrelated custom sheet underneath one of those layers.
    if (!overlay.hasAttribute('data-state') && !document.dispatchEvent(new Event('paperstack:native-back', { cancelable: true }))) return;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
}


// Rich header colors require light status icons even in the light theme;
// navigation-bar icons follow the actual screen bottom independently.
export function androidSystemBarAppearance(path: string, darkTheme: boolean): { statusDark: boolean; navigationDark: boolean } {
    const auth = ['/signin', '/signup', '/welcome', '/setup'].includes(path);
    const fullDark = auth || path === '/study-card';
    return {
        statusDark: darkTheme || fullDark || path === '/timetable' || path === '/repeated-questions',
        navigationDark: darkTheme || fullDark,
    };
}
