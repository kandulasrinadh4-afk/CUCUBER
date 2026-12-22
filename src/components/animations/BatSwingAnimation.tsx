import React from 'react';

interface BatSwingAnimationProps {
  /** Whether the surrounding surface is dark theme. */
  isDark?: boolean;
  /** Size scale in pixels. */
  size?: number;
  /** Optional wrapper classes. */
  className?: string;
}

/**
 * Clean minimal SVG cricket bat swing arc with subtle follow-through trail.
 * Uses transform & opacity only and respects prefers-reduced-motion.
 */
export const BatSwingAnimation: React.FC<BatSwingAnimationProps> = ({
  isDark = true,
  size = 56,
  className = '',
}) => {
  const bladeColor = isDark ? '#e2c290' : '#b88a4a';
  const bladeEdge = isDark ? '#9c733d' : '#785525';
  const gripColor = isDark ? '#22d3ee' : '#0891b2';
  const trailColor = isDark ? '#22d3ee' : '#0284c7';

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {/* Motion follow-through arc */}
        <path
          d="M12 36 A26 26 0 0 0 46 46"
          stroke={trailColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="6 4"
          className="cricket-bat-trail"
        />
        {/* Pivoting cricket bat */}
        <g className="cricket-bat-swing">
          {/* Handle grip */}
          <rect
            x="22"
            y="6"
            width="4"
            height="14"
            rx="1.8"
            fill={gripColor}
          />
          {/* Splice collar */}
          <rect x="21.5" y="18.5" width="5" height="3" rx="1" fill={bladeEdge} />
          {/* Willow blade */}
          <path
            d="M18 22.5 C18 21.5 19 20.8 20.2 20.8 L27.8 20.8 C29 20.8 30 21.5 30 22.5 L29.5 47 C29.4 48.6 28 49.8 26.4 49.8 L21.6 49.8 C20 49.8 18.6 48.6 18.5 47 Z"
            fill={bladeColor}
            stroke={bladeEdge}
            strokeWidth="1.5"
          />
          {/* Subtle spine highlight */}
          <line
            x1="24"
            y1="23"
            x2="24"
            y2="46"
            stroke="#ffffff"
            strokeWidth="1.2"
            opacity="0.35"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </span>
  );
};
