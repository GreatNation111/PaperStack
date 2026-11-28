import './stacky.css';
import { AI_NAME } from './constants';
import type { StackyMood } from './types';

interface StackyBlobProps {
  mood?: StackyMood;
  size?: number;
  label?: string;
  className?: string;
  pro?: boolean;
}

export function StackyBlob({ mood = 'idle', size = 96, label, className = '', pro = false }: StackyBlobProps) {
  const titled = label ?? `${AI_NAME}, ${mood}`;
  return (
    <div
      className={`stacky ${className}`}
      data-mood={mood}
      data-pro={pro ? 'true' : undefined}
      style={{ width: size, height: size }}
      role="img"
      aria-label={titled}
    >
      <span className="stacky-sheet stacky-sheet-back" />
      <span className="stacky-sheet stacky-sheet-mid" />
      <span className="stacky-body" />
      {mood === 'thinking' && (
        <span className="stacky-dots">
          <i />
          <i />
          <i />
        </span>
      )}
      {mood === 'confused' && <span className="stacky-mark" style={{ fontSize: Math.max(11, size * 0.16) }}>?</span>}
      {mood === 'happy' && <span className="stacky-mark" style={{ fontSize: Math.max(10, size * 0.15) }}>✓</span>}
      <svg className="stacky-face" viewBox="0 0 64 64">
        {mood === 'happy' ? (
          <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
            <path d="M18 30c2-4 6-4 8 0" />
            <path d="M38 30c2-4 6-4 8 0" />
          </g>
        ) : (
          <g className="stacky-eyes" fill="#fff">
            <ellipse cx="24" cy="30" rx="4.2" ry={mood === 'confused' ? 4.6 : 5.2} />
            <ellipse cx="42" cy="30" rx="4.2" ry={mood === 'confused' ? 4.6 : 5.2} />
            <circle cx={mood === 'confused' ? 22.4 : 25} cy="31" r="2" fill="#0A2540" />
            <circle cx={mood === 'confused' ? 44 : 43} cy="31" r="2" fill="#0A2540" />
          </g>
        )}
        {mood === 'confused' && (
          <path d="M16 22c3-3 6-1 8 1" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
        )}
        {mood === 'thinking' ? (
          <circle cx="32" cy="44" r="3" fill="#fff" />
        ) : mood === 'confused' ? (
          <path d="M24 46c3 2 6 1 8-1 2 2 5 3 8 1" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        ) : (
          <path d="M24 42c2.6 4 13.4 4 16 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}
