import { useRef, type ReactNode } from 'react';

interface SkeletonRevealProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  label?: string;
  className?: string;
}

/**
 * Renders a layout-matched shimmer skeleton while loading, then smoothly
 * reveals the real content with a subtle fade-in and no abrupt jump.
 */
export function SkeletonReveal({
  loading,
  skeleton,
  children,
  label = 'Loading content',
  className,
}: SkeletonRevealProps) {
  const wasLoading = useRef(loading);
  if (loading) {
    wasLoading.current = true;
    return (
      <div role="status" aria-busy="true" aria-live="polite" className={className}>
        <span className="sr-only">{label}</span>
        {skeleton}
      </div>
    );
  }

  return <div className={[wasLoading.current ? 'ps-reveal' : '', className].filter(Boolean).join(' ') || undefined}>{children}</div>;
}

export function CourseRowSkeletonList({
  count = 3,
  showAction = false,
  className = '',
}: {
  count?: number;
  showAction?: boolean;
  className?: string;
}) {
  const widths = [
    { code: '34%', pill: '72px', title: '84%', sub: '48%' },
    { code: '28%', pill: '64px', title: '76%', sub: '56%' },
    { code: '38%', pill: '78px', title: '90%', sub: '42%' },
    { code: '31%', pill: '68px', title: '72%', sub: '50%' },
  ];

  return (
    <div className={`ps-skel-row-list ${className}`.trim()} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => {
        const w = widths[idx % widths.length];
        return (
          <div className="ps-skel-row" key={idx}>
            <span className="ps-skel ps-skel-thumb" />
            <div className="ps-skel-row-body">
              <div className="ps-skel-row-top">
                <span className="ps-skel" style={{ width: w.code, height: 15, borderRadius: 6 }} />
                <span className="ps-skel" style={{ width: w.pill, height: 18, borderRadius: 999 }} />
              </div>
              <span className="ps-skel" style={{ width: w.title, height: 13, borderRadius: 6 }} />
              <span className="ps-skel" style={{ width: w.sub, height: 11, borderRadius: 6 }} />
            </div>
            {showAction ? (
              <span className="ps-skel ps-skel-row-action" />
            ) : (
              <span className="ps-skel" style={{ width: 14, height: 14, borderRadius: 4, flexShrink: 0 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ExamPlannerSkeleton() {
  return (
    <div aria-hidden="true" style={{ display: 'grid', gap: 10, marginTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="ps-skel ps-skel-on-brand" style={{ width: '42%', height: 28, borderRadius: 8 }} />
        <span className="ps-skel ps-skel-on-brand" style={{ width: 76, height: 22, borderRadius: 7 }} />
      </div>
      <span className="ps-skel ps-skel-on-brand" style={{ width: '74%', height: 15, borderRadius: 6 }} />
      <span className="ps-skel ps-skel-on-brand" style={{ width: '58%', height: 13, borderRadius: 6, marginTop: 2 }} />
    </div>
  );
}

export function DepartmentRailSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="folio-depts" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="ps-skel"
          style={{
            width: 134,
            height: 126,
            flexShrink: 0,
            borderRadius: 19,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.22)',
              display: 'block',
            }}
          />
          <span
            style={{
              width: idx % 2 === 0 ? '78%' : '62%',
              height: 14,
              borderRadius: 6,
              background: 'rgba(255,255,255,0.22)',
              display: 'block',
            }}
          />
        </div>
      ))}
    </div>
  );
}

export function ExploreCourseSkeletonRail({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="flex-shrink-0 w-72 bg-card border border-border rounded-2xl p-5"
        >
          <span className="ps-skel w-full h-32 rounded-xl mb-4" />
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="ps-skel h-4 w-24 rounded-md" />
              <span className="ps-skel h-4 w-16 rounded-full" />
            </div>
            <span className="ps-skel h-3.5 w-4/5 rounded-md" />
            <span className="ps-skel h-3 w-1/2 rounded-md" />
            <div className="flex items-center justify-between pt-1">
              <span className="ps-skel h-3 w-20 rounded-md" />
              <span className="ps-skel h-4 w-4 rounded" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

export function ContributorSkeletonRail({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="flex-shrink-0 w-64 bg-card border border-border rounded-2xl p-5"
        >
          <div className="flex items-start gap-3 mb-3">
            <span className="ps-skel w-12 h-12 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2 pt-1">
              <span className="ps-skel h-4 w-3/4 rounded-md" />
              <span className="ps-skel h-3 w-1/2 rounded-md" />
            </div>
          </div>
          <span className="ps-skel h-3.5 w-2/3 rounded-md mb-2" />
          <span className="ps-skel h-6 w-28 rounded-lg" />
        </div>
      ))}
    </>
  );
}

export function TimetableAgendaSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex gap-3.5"
        >
          <span className="ps-skel w-1.5 rounded-full flex-shrink-0" style={{ minHeight: 72 }} />
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="ps-skel h-4 w-24 rounded-md" />
              <span className="ps-skel h-5 w-20 rounded-full" />
            </div>
            <span className="ps-skel h-4 w-3/4 rounded-md" />
            <div className="flex items-center gap-3 pt-0.5">
              <span className="ps-skel h-3 w-28 rounded-md" />
              <span className="ps-skel h-3 w-24 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RepeatedCardSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2">
              <span className="ps-skel h-5 w-28 rounded-md" />
              <span className="ps-skel h-3.5 w-3/4 rounded-md" />
            </div>
            <span className="ps-skel h-4 w-4 rounded" />
          </div>
          <div className="flex gap-2">
            <span className="ps-skel h-6 w-20 rounded-full" />
            <span className="ps-skel h-6 w-16 rounded-full" />
            <span className="ps-skel h-6 w-14 rounded-full" />
          </div>
          <span className="ps-skel h-3 w-44 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function RepeatedGroupSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="ps-skel h-5 w-20 rounded-full" />
            <span className="ps-skel h-4 w-24 rounded-md" />
          </div>
          <span className="ps-skel h-4 w-full rounded-md" />
          <span className="ps-skel h-4 w-5/6 rounded-md" />
          <div className="flex gap-2 pt-1">
            <span className="ps-skel h-5 w-16 rounded-full" />
            <span className="ps-skel h-5 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NotificationSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-card border border-border p-4 flex items-start gap-3.5"
        >
          <span className="ps-skel w-10 h-10 rounded-full flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="ps-skel h-4 w-2/5 rounded-md" />
              <span className="ps-skel h-3 w-14 rounded-md" />
            </div>
            <span className="ps-skel h-3.5 w-11/12 rounded-md" />
            <span className="ps-skel h-3.5 w-2/3 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PaywallSkeleton() {
  return (
    <div className="space-y-3.5" aria-hidden="true">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="bg-card border border-border rounded-[1.5rem] p-5 flex items-center justify-between gap-4"
        >
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <span className="ps-skel h-5 w-28 rounded-md" />
              {idx === 0 && <span className="ps-skel h-5 w-24 rounded-full" />}
            </div>
            <span className="ps-skel h-3.5 w-4/5 rounded-md" />
          </div>
          <div className="space-y-1.5 flex flex-col items-end">
            <span className="ps-skel h-6 w-20 rounded-md" />
            <span className="ps-skel h-3 w-16 rounded-md" />
          </div>
        </div>
      ))}
      <span className="ps-skel h-14 w-full rounded-2xl mt-2" />
    </div>
  );
}

export function FormFieldsSkeleton() {
  return (
    <div className="space-y-4 py-2" aria-hidden="true">
      {[0, 1].map((idx) => (
        <div key={idx} className="space-y-2">
          <span className="ps-skel h-3.5 w-28 rounded-md" />
          <span className="ps-skel h-12 w-full rounded-xl" />
        </div>
      ))}
      <span className="ps-skel h-12 w-full rounded-2xl mt-2" />
    </div>
  );
}

export function PdfDocumentSkeleton() {
  return (
    <div className="w-full max-w-2xl mx-auto px-4 py-6 space-y-5" aria-hidden="true">
      <div className="rounded-2xl bg-card border border-border p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col items-center gap-2.5 pb-4 border-b border-border">
          <span className="ps-skel h-4 w-48 rounded-md" />
          <span className="ps-skel h-5 w-64 rounded-md" />
          <span className="ps-skel h-3.5 w-36 rounded-md" />
        </div>
        {[0, 1, 2, 3].map((block) => (
          <div key={block} className="space-y-2.5">
            <span className="ps-skel h-4 w-1/3 rounded-md" />
            <span className="ps-skel h-3.5 w-full rounded-md" />
            <span className="ps-skel h-3.5 w-11/12 rounded-md" />
            <span className="ps-skel h-3.5 w-3/4 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CoursePapersPageSkeleton() {
  return (
    <div className="min-h-screen bg-background pb-24" aria-hidden="true">
      <div className="px-6 pt-6 pb-4 border-b border-border space-y-3">
        <div className="flex items-center gap-3">
          <span className="ps-skel w-10 h-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <span className="ps-skel h-5 w-32 rounded-md" />
            <span className="ps-skel h-3.5 w-56 rounded-md" />
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <span className="ps-skel h-8 w-16 rounded-full" />
          <span className="ps-skel h-8 w-20 rounded-full" />
          <span className="ps-skel h-8 w-24 rounded-full" />
        </div>
      </div>
      <div className="px-6 py-6 max-w-2xl mx-auto">
        <CourseRowSkeletonList count={4} />
      </div>
    </div>
  );
}
