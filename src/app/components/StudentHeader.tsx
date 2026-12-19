import { useEffect, useRef, useState, type ReactNode } from 'react';
import './student-navigation.css';

export function StudentHeader({ title, compactTitle = title, children }: {
  title: string;
  compactTitle?: string;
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
      <header className="ps-titlebar text-foreground" data-compact={compact}>
        <h1 aria-label={title}>
          <span aria-hidden>{title}</span>
          <span aria-hidden>{compactTitle}</span>
        </h1>
        {children}
      </header>
    </>
  );
}
