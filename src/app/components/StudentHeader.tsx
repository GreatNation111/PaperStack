import { ArrowLeft, ChevronLeft } from 'lucide-react';
import { usesAndroidNavigation } from '@/native/platform';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import './student-navigation.css';

export function StudentHeader({ title, compactTitle = title, children }: {
  title: string;
  compactTitle?: string;
  children?: ReactNode;
}) {
  if (usesAndroidNavigation()) {
    return <AndroidHeader title={title}>{children}</AndroidHeader>;
  }
  return <CollapsingHeader title={title} compactTitle={compactTitle}>{children}</CollapsingHeader>;
}

/** The Material small top app bar stays pinned; only its tonal surface
 * changes when content moves beneath it. No scroll listener or layout resize. */
function AndroidHeader({ title, children }: { title: string; children?: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!anchor.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      setScrolled(entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="ps-title-anchor" ref={anchor} aria-hidden />
      <header className="ps-titlebar text-foreground" data-android="true" data-scrolled={scrolled}>
        <h1 title={title}>{title}</h1>
        {children}
      </header>
    </>
  );
}

/** Android-only detail screen chrome. Callers keep their existing iOS header. */
export function AndroidDetailBar({ title, onBack, children }: {
  title: string;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="ps-android-detail-bar text-foreground" data-android="true">
      <StudentBack onClick={onBack} />
      <h1 title={title}>{title}</h1>
      {children}
    </header>
  );
}

function CollapsingHeader({ title, compactTitle, children }: {
  title: string;
  compactTitle: string;
  children?: ReactNode;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const target = anchor.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setCompact(entry.boundingClientRect.bottom <= 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="ps-title-anchor" ref={anchor} aria-hidden />
      <header data-home={compactTitle === "Home"} data-android="false" className="ps-titlebar text-foreground" data-compact={compact}>
        <h1 aria-label={compact ? compactTitle : title}>
          <span aria-hidden>{title}</span>
          <span aria-hidden>{compactTitle}</span>
        </h1>
        {children}
      </header>
    </>
  );
}

export function StudentBack({ onClick, label = 'Go back' }: { onClick: () => void; label?: string }) {
  const android = usesAndroidNavigation();
  const Icon = android ? ArrowLeft : ChevronLeft;
  return (
    <button type="button" aria-label={label} onClick={onClick}
      className="ps-back grid shrink-0 place-items-center rounded-full active:scale-95 transition-transform"
      data-android={android}>
      <Icon size={android ? 24 : 23} strokeWidth={2.1} />
    </button>
  );
}
