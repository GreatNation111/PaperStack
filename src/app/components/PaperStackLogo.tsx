import { useId } from 'react';

interface PaperStackLogoProps {
  className?: string;
  title?: string;
}

/**
 * Standalone, background-free vector PaperStack mark.
 * Tuned with layered luminous-indigo to royal-indigo gradients so every sheet edge stays
 * razor-sharp on both crisp white (#FFFFFF) light mode and deep (#0A1628 / #0E1015) dark mode.
 */
export function PaperStackLogo({ className = 'w-8 h-8', title }: PaperStackLogoProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const topId = `ps-top-${rawId}`;
  const mid1Id = `ps-m1-${rawId}`;
  const mid2Id = `ps-m2-${rawId}`;
  const mid3Id = `ps-m3-${rawId}`;
  const curlId = `ps-curl-${rawId}`;

  return (
    <svg
      viewBox="0 0 320 336"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : 'true'}
      className={`select-none ${className}`}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={topId} x1="48" y1="18" x2="274" y2="144" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C84FF" />
          <stop offset="52%" stopColor="#5860EF" />
          <stop offset="100%" stopColor="#4642E0" />
        </linearGradient>
        <linearGradient id={mid1Id} x1="36" y1="94" x2="286" y2="182" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7078FA" />
          <stop offset="100%" stopColor="#4F4AE8" />
        </linearGradient>
        <linearGradient id={mid2Id} x1="36" y1="126" x2="286" y2="214" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#646CF4" />
          <stop offset="100%" stopColor="#4843E2" />
        </linearGradient>
        <linearGradient id={mid3Id} x1="36" y1="158" x2="286" y2="248" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5961EE" />
          <stop offset="100%" stopColor="#413BD8" />
        </linearGradient>
        <linearGradient id={curlId} x1="36" y1="192" x2="148" y2="322" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#747CFF" />
          <stop offset="100%" stopColor="#4C47E6" />
        </linearGradient>
      </defs>

      {/* Top Lifted Exam Sheet */}
      <path
        d="M157 13C198 43 244 77 287 93C246 114 198 135 156 146C149 148 143 145 136 140C100 116 66 90 33 65L157 13Z"
        fill={`url(#${topId})`}
      />
      {/* Stacked Sheet 2 */}
      <path d="M33 99L48 92L155 163L273 111L287 120L155 184L33 99Z" fill={`url(#${mid1Id})`} />
      {/* Stacked Sheet 3 */}
      <path d="M33 131L48 124L155 195L273 142L287 151L155 216L33 131Z" fill={`url(#${mid2Id})`} />
      {/* Stacked Sheet 4 */}
      <path d="M33 163L48 156L155 228L273 174L287 183L155 249L33 163Z" fill={`url(#${mid3Id})`} />
      {/* Draping Bottom Sheet */}
      <path
        d="M48 192L150 263C142 284 138 304 135 324L33 256C35 234 40 212 48 192Z"
        fill={`url(#${curlId})`}
      />
    </svg>
  );
}
