import { useEffect, useState } from 'react';
import { sileo, Toaster, type SileoOptions } from 'sileo';
import 'sileo/styles.css';
import './toast.css';

/** Top-center stays clear of the bottom tab bar on phones. */
export const TOAST_POSITION = 'top-center' as const;

type ToastPayload = {
  title: string;
  description?: SileoOptions["description"];
  button?: { title: string; onClick: () => void };
  /** Milliseconds, or `null` to leave the toast up until it is dismissed. */
  duration?: number | null;
  autopilot?: { expand?: number; collapse?: number } | boolean;
  /** Distinct ids stack. Omit to replace the previous default toast. */
  id?: string;
};

type ToastContent = string | ToastPayload;

function toOptions(content: ToastContent): SileoOptions {
  if (typeof content === 'string') return { title: content };
  const { title, description, button, duration, autopilot, id } = content;
  return { title, description, button, duration, autopilot, id } as SileoOptions;
}

/** Keeps an action toast expanded so its button stays visible. */
export function stickyToastOptions(durationMs = 60 * 60 * 1000) {
  return {
    duration: durationMs,
    autopilot: { expand: 200, collapse: durationMs },
  };
}

function readTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Mount once. The rest of the app should call `toast`, not Sileo. */
export function ToastHost() {
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    const sync = () => setTheme(readTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return (
    <Toaster
      position={TOAST_POSITION}
      theme={theme}
      offset={{ top: 'max(12px, var(--ps-content-top))' }}
      options={{ roundness: 18 }}
    />
  );
}

export const toast = {
  success(content: ToastContent) {
    return sileo.success({ ...toOptions(content), position: TOAST_POSITION });
  },
  error(content: ToastContent) {
    return sileo.error({ ...toOptions(content), position: TOAST_POSITION });
  },
  info(content: ToastContent) {
    return sileo.info({ ...toOptions(content), position: TOAST_POSITION });
  },
  warning(content: ToastContent) {
    return sileo.warning({ ...toOptions(content), position: TOAST_POSITION });
  },
  action(content: ToastContent) {
    return sileo.action({ ...toOptions(content), position: TOAST_POSITION });
  },
  dismiss(id: string) {
    sileo.dismiss(id);
  },
  promise<T>(
    work: Promise<T> | (() => Promise<T>),
    messages: {
      loading: ToastContent;
      success: ToastContent | ((value: T) => ToastContent);
      error: ToastContent | ((error: unknown) => ToastContent);
    },
  ) {
    const success = messages.success;
    const failure = messages.error;
    return sileo.promise(work, {
      position: TOAST_POSITION,
      loading: toOptions(messages.loading),
      success: typeof success === 'function' ? (value) => toOptions(success(value)) : toOptions(success),
      error: typeof failure === 'function' ? (error) => toOptions(failure(error)) : toOptions(failure),
    });
  },
};
