import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { CricketBallAnimation } from './CricketBallAnimation';

export const CRICKET_TAP_CLASS = 'cricket-tap';

interface CricketInteractionFeedbackProps {
  /** Incrementing counter triggered when a user completes a favourite/bookmark/follow action. */
  triggerKey: number;
  /** Short optional confirmation label (e.g., "Saved" or "Followed"). */
  label?: string;
  /** Ball color tone. */
  tone?: 'crimson' | 'cyan' | 'emerald';
  /** Ball size in pixels. */
  ballSize?: number;
  /** Positioning classes applied to the non-blocking anchor wrapper. */
  className?: string;
  /** Vertical placement of the optional confirmation badge. */
  labelPlacement?: 'above' | 'below';
}

/**
 * Non-blocking cricket ball flying + confirmation burst displayed immediately
 * after a user favourites/bookmarks an article or follows a team/player.
 */
export const CricketInteractionFeedback: React.FC<CricketInteractionFeedbackProps> = ({
  triggerKey,
  label,
  tone = 'cyan',
  ballSize = 18,
  className = '',
  labelPlacement = 'above',
}) => {
  const [activeKey, setActiveKey] = useState<number>(0);

  useEffect(() => {
    if (triggerKey <= 0) return;
    setActiveKey(triggerKey);
    const timer = window.setTimeout(() => {
      setActiveKey((prev) => (prev === triggerKey ? 0 : prev));
    }, 820);
    return () => window.clearTimeout(timer);
  }, [triggerKey]);

  if (activeKey === 0) return null;

  const badgePosition = labelPlacement === 'below' ? '-bottom-7' : '-top-7';

  return (
    <span
      key={activeKey}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex items-center justify-center z-30 overflow-visible ${className}`}
    >
      {/* Expanding confirmation ring */}
      <span className="absolute w-7 h-7 rounded-full border-2 border-cyan-400 cricket-confirm-ring" />

      {/* Flying stitched cricket ball */}
      <CricketBallAnimation
        variant="favorite"
        tone={tone}
        size={ballSize}
        className="absolute"
      />

      {/* Brief confirmation chip */}
      {label && (
        <span
          className={`cricket-confirm-badge absolute ${badgePosition} px-2 py-0.5 rounded-md bg-cyan-500 text-slate-950 font-mono font-bold text-[10px] tracking-wide whitespace-nowrap inline-flex items-center gap-1 shadow-md`}
        >
          <Check className="w-2.5 h-2.5 stroke-[3]" />
          <span>{label}</span>
        </span>
      )}
    </span>
  );
};
