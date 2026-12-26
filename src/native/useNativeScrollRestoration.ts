import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { isNativeApp } from './platform';

const TAB_ROOTS = new Set(['/home', '/explore', '/library', '/profile']);
const MAX_ENTRIES = 80;

/**
 * Keep document scroll per history entry and core tab in the store app. New
 * detail screens start at top; POP restores the prior page. Nested scrollviews
 * (PDF/Stacky) own their own position. Stop restoration if the student touches,
 * scrolls with a wheel, or uses a keyboard; never chase an actively scrolling user.
 */
export function useNativeScrollRestoration() {
    const location = useLocation();
    const navigationType = useNavigationType();
    const historyPositions = useRef(new Map<string, number>());
    const tabPositions = useRef(new Map<string, number>());

    useLayoutEffect(() => {
        if (!isNativeApp()) return;
        const previous = window.history.scrollRestoration;
        window.history.scrollRestoration = 'manual';
        return () => { window.history.scrollRestoration = previous; };
    }, []);

    useLayoutEffect(() => {
        if (!isNativeApp()) return;
        const key = location.key;
        const route = location.pathname;
        const tab = TAB_ROOTS.has(route) && !location.search && !location.state;
        const desired = navigationType === 'POP'
            ? historyPositions.current.get(key) ?? 0
            : tab ? tabPositions.current.get(route) ?? 0 : 0;
        let restoring = true;
        let observer: ResizeObserver | undefined;
        let timeout: number;
        let frame = 0;
        const stop = () => {
            restoring = false;
            window.clearTimeout(timeout);
            window.cancelAnimationFrame(frame);
            observer?.disconnect();
        };
        const record = () => {
            if (restoring) return;
            const y = Math.max(0, window.scrollY);
            historyPositions.current.set(key, y);
            if (historyPositions.current.size > MAX_ENTRIES) {
                const oldest = historyPositions.current.keys().next().value;
                if (oldest !== undefined) historyPositions.current.delete(oldest);
            }
            if (tab) tabPositions.current.set(route, y);
        };
        const restore = () => {
            if (!restoring) return;
            window.scrollTo({ top: desired, behavior: 'instant' });
            if (Math.abs(window.scrollY - desired) < 2) stop();
        };
        window.addEventListener('scroll', record, { passive: true });
        const interrupt = () => { stop(); record(); };
        window.addEventListener('pointerdown', interrupt, { passive: true });
        window.addEventListener('wheel', interrupt, { passive: true });
        window.addEventListener('keydown', interrupt);
        // A returning route may still be growing from a loading skeleton.
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => {
                window.cancelAnimationFrame(frame);
                frame = window.requestAnimationFrame(restore);
            });
            observer.observe(document.getElementById('root') || document.body);
        }
        timeout = window.setTimeout(() => { stop(); record(); }, 800);
        restore();
        return () => {
            stop();
            window.removeEventListener('scroll', record);
            window.removeEventListener('pointerdown', interrupt);
            window.removeEventListener('wheel', interrupt);
            window.removeEventListener('keydown', interrupt);
        };
    }, [location.key, location.pathname, location.search, location.state, navigationType]);
}
