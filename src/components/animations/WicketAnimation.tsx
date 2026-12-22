import React from 'react';

interface WicketAnimationProps {
  /** Whether the surrounding surface is dark theme. */
  isDark?: boolean;
  /** Optional subtitle (e.g., player/over details from real match data). */
  subtitle?: string;
  /** Compact mode for inline card celebrations. */
  compact?: boolean;
  /** Optional className override. */
  className?: string;
}

/**
 * Animated three-stump SVG wicket with flying bails triggered exclusively by
 * real wicket events received from live match data.
 */
export const WicketAnimation: React.FC<WicketAnimationProps> = ({
  isDark = true,
  subtitle,
  compact = false,
  className = '',
}) => {
  const stumpColor = isDark ? '#f8fafc' : '#334155';
  const stumpHighlight = isDark ? '#fda4af' : '#e11d48';
  const bailColor = '#f43f5e';
  const svgSize = compact ? 52 : 68;

  return (
    <div
      className={`pointer-events-none flex items-center gap-3 sm:gap-4 rounded-2xl border shadow-xl ${
        compact ? 'px-3.5 py-2.5' : 'px-5 py-3.5'
      } ${
        isDark
          ? 'bg-[#0b1829]/95 border-rose-500/45 text-white shadow-black/50'
          : 'bg-white/95 border-rose-300 text-slate-900 shadow-rose-900/15'
      } ${className}`}
    >
      <svg
        aria-hidden="true"
        width={svgSize}
        height={svgSize}
        viewBox="0 0 72 68"
        fill="none"
        className="shrink-0 overflow-visible"
      >
        {/* Crease line */}
        <line
          x1="10"
          y1="62"
          x2="62"
          y2="62"
          stroke={isDark ? '#475569' : '#cbd5e1'}
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Three stumps */}
        <rect
          x="21.5"
          y="20"
          width="5"
          height="42"
          rx="2"
          fill={stumpColor}
          className="cricket-stump-left"
        />
        <rect
          x="33.5"
          y="20"
          width="5"
          height="42"
          rx="2"
          fill={stumpHighlight}
          className="cricket-stump-mid"
        />
        <rect
          x="45.5"
          y="20"
          width="5"
          height="42"
          rx="2"
          fill={stumpColor}
          className="cricket-stump-right"
        />

        {/* Two flying bails */}
        <rect
          x="23"
          y="16.2"
          width="11"
          height="3.6"
          rx="1.8"
          fill={bailColor}
          className="cricket-bail-left"
        />
        <rect
          x="38"
          y="16.2"
          width="11"
          height="3.6"
          rx="1.8"
          fill={bailColor}
          className="cricket-bail-right"
        />
      </svg>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`font-display font-extrabold tracking-wider uppercase leading-none ${
              compact ? 'text-xl' : 'text-2xl sm:text-3xl'
            } ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
          >
            WICKET
          </span>
        </div>
        <p
          className={`text-xs font-medium truncate mt-0.5 ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          {subtitle || 'Bails dislodged'}
        </p>
      </div>
    </div>
  );
};
