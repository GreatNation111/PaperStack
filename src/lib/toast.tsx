import { useEffect, useState } from 'react';
import { sileo, Toaster, type SileoOptions } from 'sileo';
import 'sileo/styles.css';
import './toast.css';

/** Top-center stays clear of the bottom tab bar on phones. */
export const TOAST_POSITION = 'top-center' as const;

type ToastContent = string | { title: string; description?: string };

function toOptions(content: ToastContent): SileoOptions {
  if (typeof content === 'string') return { title: content };
  return { title: content.title, description: content.description };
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
      offset={{ top: 'max(12px, env(safe-area-inset-top))' }}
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
