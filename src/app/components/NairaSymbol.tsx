import { Fragment } from 'react';
import { formatNaira } from '@/lib/pricingPlans';

/**
 * Vector Nigerian Naira sign (₦) drawn in currentColor.
 * Older Android system fonts (Droid Sans / early Roboto / OEM fonts) often lack U+20A6
 * and render a broken tofu box when webfonts are still loading or subsetted.
 * Using inline SVG geometry guarantees a crisp Naira sign on every device offline or online,
 * while keeping a screen-reader/SEO text node for copy-paste and search indexing.
 */
export function NairaSymbol({ className = '' }: { className?: string }) {
  return (
    <span className="inline-flex items-baseline">
      <span className="sr-only">{'\u20A6'}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 18 16"
        fill="currentColor"
        className={`inline-block shrink-0 align-[-0.03em] mr-[0.04em] ${className}`}
        style={{ width: '0.84em', height: '0.75em' }}
      >
        {/* Left vertical stem */}
        <rect x="2.8" y="0.8" width="2.35" height="14.4" rx="0.4" />
        {/* Right vertical stem */}
        <rect x="12.85" y="0.8" width="2.35" height="14.4" rx="0.4" />
        {/* Diagonal stroke */}
        <polygon points="3.05,0.8 5.55,0.8 14.95,15.2 12.45,15.2" />
        {/* Upper horizontal crossbar */}
        <rect x="0.6" y="5.05" width="16.8" height="1.85" rx="0.5" />
        {/* Lower horizontal crossbar */}
        <rect x="0.6" y="9.1" width="16.8" height="1.85" rx="0.5" />
      </svg>
    </span>
  );
}

/** Replaces every U+20A6 (₦) in any string with the universal vector <NairaSymbol />. */
export function NairaText({
  text,
  symbolClassName,
}: {
  text: string;
  symbolClassName?: string;
}) {
  if (!text.includes('\u20A6')) {
    return <>{text}</>;
  }
  const parts = text.split('\u20A6');
  return (
    <>
      {parts.map((part, idx) => (
        <Fragment key={idx}>
          {idx > 0 && <NairaSymbol className={symbolClassName} />}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/** Formats an integer NGN amount (e.g. 2400 -> ₦2,400) with universal vector Naira rendering. */
export function NairaAmount({
  amount,
  symbolClassName,
}: {
  amount: number;
  symbolClassName?: string;
}) {
  return <NairaText text={formatNaira(amount)} symbolClassName={symbolClassName} />;
}
