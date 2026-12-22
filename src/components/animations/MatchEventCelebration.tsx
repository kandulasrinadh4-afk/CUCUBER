import React, { useEffect } from 'react';
import { WicketAnimation } from './WicketAnimation';
import { BoundaryAnimation } from './BoundaryAnimation';

export type CricketCelebrationEventType = 'wicket' | 'four' | 'six';

export interface CricketCelebrationEvent {
  id: number;
  type: CricketCelebrationEventType;
  subtitle?: string;
}

interface MatchEventCelebrationProps {
  /** Active real match event to celebrate, or null when idle. */
  event: CricketCelebrationEvent | null;
  /** Whether the surrounding UI is dark mode. */
  isDark: boolean;
  /** Fixed viewport overlay vs. scoped card overlay. */
  placement?: 'viewport' | 'card';
  /** Auto-dismiss callback fired when animation completes. */
  onComplete?: () => void;
}

const CELEBRATION_DURATION_MS: Record<CricketCelebrationEventType, number> = {
  wicket: 1900,
  four: 1900,
  six: 2250,
};

/**
 * Non-blocking celebration overlay triggered solely by genuinely new live
 * wicket, four, or six events. Never plays audio, blocks clicks, or shifts layout.
 */
export const MatchEventCelebration: React.FC<MatchEventCelebrationProps> = ({
  event,
  isDark,
  placement = 'viewport',
  onComplete,
}) => {
  useEffect(() => {
    if (!event || !onComplete) return;
    const duration = CELEBRATION_DURATION_MS[event.type];
    const timer = window.setTimeout(onComplete, duration);
    return () => window.clearTimeout(timer);
  }, [event, onComplete]);

  if (!event) return null;

  const isSix = event.type === 'six';
  const isCompact = placement === 'card';
  const popClass = isSix ? 'cricket-celebration-pop-six' : 'cricket-celebration-pop';

  const wrapperClass =
    placement === 'viewport'
      ? 'fixed top-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none'
      : 'absolute top-3 right-3 left-3 sm:left-auto z-30 flex justify-center sm:justify-end pointer-events-none';

  return (
    <div
      className={wrapperClass}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div key={event.id} className={`pointer-events-none max-w-sm w-full sm:w-auto ${popClass}`}>
        {event.type === 'wicket' ? (
          <WicketAnimation
            isDark={isDark}
            subtitle={event.subtitle}
            compact={isCompact}
          />
        ) : (
          <BoundaryAnimation
            type={event.type}
            isDark={isDark}
            subtitle={event.subtitle}
            compact={isCompact}
          />
        )}
      </div>
    </div>
  );
};
