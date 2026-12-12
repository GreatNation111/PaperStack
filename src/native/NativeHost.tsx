import { useEffect, useState, type ComponentType } from 'react';
import { isNativeApp } from './platform';

/** Loads the native shell only inside Capacitor, so the web bundle does not start the plugins. */
export function NativeHost() {
    const native = isNativeApp();
    const [Shell, setShell] = useState<ComponentType | null>(null);

    useEffect(() => {
        if (!native) return;
        let cancelled = false;
        void import('./NativeShell').then((mod) => {
            if (!cancelled) setShell(() => mod.NativeShell);
        });
        return () => {
            cancelled = true;
        };
    }, [native]);

    if (!Shell) return null;
    return <Shell />;
}
