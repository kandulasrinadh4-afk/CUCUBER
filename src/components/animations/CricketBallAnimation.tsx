import React, { useEffect } from 'react';

export type CricketBallVariant = 'favorite' | 'six' | 'boundary' | 'inline';
export type CricketBallTone = 'crimson' | 'cyan' | 'emerald';

interface CricketBallAnimationProps {
  /** Flight trajectory variant. Defaults to 'inline'. */
  variant?: CricketBallVariant;
  /** Visual seam/leather palette aligned with broadcast events. */
  tone?: CricketBallTone;
  /** Ball diameter in pixels. */
  size?: number;
  /** Optional className for positioning. */
  className?: string;
  /** Optional callback fired after flight animation completes. */
  onComplete?: () => void;
}

const TONE_COLORS: Record<
  CricketBallTone,
  { fill: string; shade: string; seam: string; stroke: string }
> = {
  crimson: {
    fill: '#dc2626',
    shade: '#991b1b',
    seam: '#fef2f2',
    stroke: '#7f1d1d',
  },
  cyan: {
    fill: '#0891b2',
    shade: '#155e75',
    seam: '#ecfeff',
    stroke: '#164e63',
  },
  emerald: {
    fill: '#059669',
    shade: '#065f46',
    seam: '#ecfdf5',
    stroke: '#064e3b',
  },
};

const VARIANT_DURATION: Record<CricketBallVariant, number> = {
  favorite: 700,
  boundary: 1000,
  six: 1250,
  inline: 720,
};

const VARIANT_CLASS: Record<CricketBallVariant, string> = {
  favorite: 'cricket-ball-fly-fav',
  boundary: 'cricket-boundary-ball',
  six: 'cricket-six-arc',
  inline: 'cricket-ball-spin',
};

/**
 * Reusable lightweight SVG cricket ball with stitched seam and compositor-only
 * spin/trajectory animations. Non-blocking and safe for dark & light themes.
 */
export const CricketBallAnimation: React.FC<CricketBallAnimationProps> = ({
  variant = 'inline',
  tone = 'crimson',
  size = 24,
  className = '',
  onComplete,
}) => {
  useEffect(() => {
    if (!onComplete) return;
    const timer = window.setTimeout(onComplete, VARIANT_DURATION[variant]);
    return () => window.clearTimeout(timer);
  }, [onComplete, variant]);

  const colors = TONE_COLORS[tone];
  const outerClass = VARIANT_CLASS[variant];

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none inline-flex items-center justify-center shrink-0 will-change-transform ${outerClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={variant !== 'inline' ? 'cricket-ball-spin' : undefined}
      >
        <circle cx="16" cy="16" r="14" fill={colors.fill} stroke={colors.stroke} strokeWidth="1.5" />
        {/* Subtle depth crescent */}
        <path
          d="M23.5 6.8A14 14 0 0 1 8.5 27.6 13.5 13.5 0 0 0 23.5 6.8Z"
          fill={colors.shade}
          opacity="0.45"
        />
        {/* Stitched cricket seam */}
        <path
          d="M7.8 9.2C13.2 13.4 18.8 18.6 24.2 22.8"
          stroke={colors.seam}
          strokeWidth="1.5"
          strokeDasharray="2.2 1.8"
          strokeLinecap="round"
        />
        <path
          d="M10.2 6.8C15.6 11 21.2 16.2 26.2 20.4"
          stroke={colors.seam}
          strokeWidth="1.2"
          strokeDasharray="2 2"
          strokeLinecap="round"
          opacity="0.85"
        />
        {/* Crisp highlight dot */}
        <circle cx="11" cy="10.5" r="2.2" fill="#ffffff" opacity="0.28" />
      </svg>
    </span>
  );
};
