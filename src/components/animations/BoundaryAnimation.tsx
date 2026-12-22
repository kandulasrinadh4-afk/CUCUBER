import React from 'react';
import { CricketBallAnimation } from './CricketBallAnimation';
import { BatSwingAnimation } from './BatSwingAnimation';

interface BoundaryAnimationProps {
  /** 'four' renders a ground sweep & racing ball; 'six' renders lofted flight & bat swing. */
  type: 'four' | 'six';
  /** Whether the surrounding surface is dark theme. */
  isDark?: boolean;
  /** Optional subtitle from real match telemetry. */
  subtitle?: string;
  /** Compact mode for inline cards. */
  compact?: boolean;
  /** Optional wrapper classes. */
  className?: string;
}

/**
 * Broadcast-grade boundary animation for genuine FOUR and SIX events.
 * Uses compositor-only CSS transforms and SVG elements.
 */
export const BoundaryAnimation: React.FC<BoundaryAnimationProps> = ({
  type,
  isDark = true,
  subtitle,
  compact = false,
  className = '',
}) => {
  const isSix = type === 'six';

  const containerClasses = isSix
    ? isDark
      ? 'bg-[#071f33]/95 border-cyan-400/50 text-white shadow-black/50'
      : 'bg-white/95 border-cyan-300 text-slate-900 shadow-cyan-900/15'
    : isDark
    ? 'bg-[#082221]/95 border-emerald-400/45 text-white shadow-black/50'
    : 'bg-white/95 border-emerald-300 text-slate-900 shadow-emerald-900/15';

  const headingColor = isSix
    ? isDark
      ? 'text-cyan-300'
      : 'text-cyan-700'
    : isDark
    ? 'text-emerald-300'
    : 'text-emerald-700';

  const sweepColor = isSix
    ? isDark
      ? 'bg-cyan-400'
      : 'bg-cyan-600'
    : isDark
    ? 'bg-emerald-400'
    : 'bg-emerald-600';

  return (
    <div
      className={`pointer-events-none relative rounded-2xl border shadow-xl ${
        compact ? 'px-3.5 py-2.5' : 'px-5 py-3.5'
      } ${containerClasses} ${className}`}
    >
      <div className="flex items-center gap-3 sm:gap-4 relative z-10">
        {isSix ? (
          <div className="relative flex items-center justify-center w-14 h-12 shrink-0 overflow-visible">
            <BatSwingAnimation isDark={isDark} size={compact ? 44 : 52} />
            <div className="absolute inset-0 flex items-center justify-center overflow-visible">
              <CricketBallAnimation
                variant="six"
                tone="cyan"
                size={compact ? 16 : 20}
              />
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-center w-16 h-10 shrink-0 overflow-hidden">
            <CricketBallAnimation
              variant="boundary"
              tone="emerald"
              size={compact ? 16 : 19}
            />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span
              className={`font-display font-extrabold tracking-wider uppercase leading-none ${
                compact ? 'text-xl' : 'text-2xl sm:text-3xl'
              } ${headingColor}`}
            >
              {isSix ? 'SIX!' : 'FOUR!'}
            </span>
            <span
              className={`font-mono text-xs font-bold tabular-nums ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {isSix ? '+6' : '+4'}
            </span>
          </div>
          <p
            className={`text-xs font-medium truncate mt-0.5 ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {subtitle || (isSix ? 'Cleared the boundary rope' : 'Raced to the boundary')}
          </p>
        </div>
      </div>

      {/* Crisp horizontal boundary sweep line clipped cleanly to rounded bottom edge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
      >
        <span
          className={`absolute bottom-0 inset-x-0 h-1 ${sweepColor} cricket-boundary-sweep`}
        />
      </span>
    </div>
  );
};
