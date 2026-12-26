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
    return (
      <header className="ps-titlebar text-foreground" data-android="true">
        <h1>{title}</h1>
        {children}
      </header>
    );
  }
  return <CollapsingHeader title={title} compactTitle={compactTitle}>{children}</CollapsingHeader>;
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
