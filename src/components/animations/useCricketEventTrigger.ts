import { useCallback, useEffect, useRef, useState } from 'react';
import { BallCommentary, MatchData } from '../../types';
import {
  CricketCelebrationEvent,
  CricketCelebrationEventType,
} from './MatchEventCelebration';

interface MatchSnapshot {
  matchId: string;
  seenCommentaryIds: Set<string>;
  lastRecentBalls: string[];
  hasSeededCommentary: boolean;
  hasSeededRecentBalls: boolean;
}

function classifyBallToken(raw: string): CricketCelebrationEventType | null {
  const token = raw.trim().toUpperCase();
  if (!token) return null;
  if (token === 'W' || /^W(\+|\d)/.test(token)) return 'wicket';
  if (token === '6' || /^6(NB|WD)?$/.test(token)) return 'six';
  if (token === '4' || /^4(NB|WD)?$/.test(token)) return 'four';
  return null;
}

function classifyCommentary(ball: BallCommentary): CricketCelebrationEventType | null {
  if (ball.isWicket || ball.tag === 'Wicket') return 'wicket';
  if (ball.isSix || ball.tag === 'Six') return 'six';
  if (ball.isBoundary || ball.tag === 'Four' || ball.runs === 4) return 'four';
  return null;
}

function detectNewRecentBalls(prev: string[], curr: string[]): string[] {
  if (curr.length === 0) return [];
  if (prev.length === 0) return [];

  // Identical snapshot -> nothing new
  if (
    prev.length === curr.length &&
    prev.every((val, idx) => val === curr[idx])
  ) {
    return [];
  }

  // Case 1: Balls appended cleanly to the end
  if (curr.length > prev.length) {
    const prefixMatches = prev.every((val, idx) => curr[idx] === val);
    if (prefixMatches) {
      return curr.slice(prev.length);
    }
  }

  // Case 2: Fixed-length rolling window shifted left by k balls (e.g. last 6 or 12 balls)
  const maxShift = Math.min(prev.length, curr.length);
  for (let k = 1; k < maxShift; k += 1) {
    const overlapLen = prev.length - k;
    if (overlapLen <= 0 || overlapLen > curr.length) continue;
    let matches = true;
    for (let i = 0; i < overlapLen; i += 1) {
      if (prev[k + i] !== curr[i]) {
        matches = false;
        break;
      }
    }
    if (matches && overlapLen < curr.length) {
      return curr.slice(overlapLen);
    }
  }

  return [];
}

function eventPriority(type: CricketCelebrationEventType): number {
  if (type === 'wicket') return 3;
  if (type === 'six') return 2;
  return 1;
}

/**
 * Pure frontend observer hook that detects genuinely NEW real cricket events
 * (wicket, four, six) arriving on a live MatchData stream.
 *
 * - Seeds a silent baseline on initial mount or match switch so historical balls
 *   NEVER trigger false celebrations.
 * - Does NOT alter, poll, or fabricate any match data.
 */
export function useCricketEventTrigger(match: MatchData | null) {
  const snapshotRef = useRef<MatchSnapshot | null>(null);
  const nextEventIdRef = useRef<number>(1);
  const [activeEvent, setActiveEvent] = useState<CricketCelebrationEvent | null>(null);

  const clearEvent = useCallback(() => {
    setActiveEvent(null);
  }, []);

  useEffect(() => {
    if (!match) {
      snapshotRef.current = null;
      setActiveEvent(null);
      return;
    }

    const commentary = Array.isArray(match.commentary) ? match.commentary : [];
    const recentBalls = Array.isArray(match.recentBalls) ? match.recentBalls : [];
    const isLiveState = match.status === 'LIVE' || match.status === 'INTERRUPTED';

    const prev = snapshotRef.current;

    // Initial mount or switched match -> establish silent baseline only
    if (!prev || prev.matchId !== match.id) {
      snapshotRef.current = {
        matchId: match.id,
        seenCommentaryIds: new Set(commentary.map((c) => c.id)),
        lastRecentBalls: [...recentBalls],
        hasSeededCommentary: commentary.length > 0,
        hasSeededRecentBalls: recentBalls.length > 0,
      };
      setActiveEvent(null);
      return;
    }

    // Never fire celebrations on non-live matches
    if (!isLiveState) {
      prev.lastRecentBalls = [...recentBalls];
      if (recentBalls.length > 0) prev.hasSeededRecentBalls = true;
      commentary.forEach((c) => prev.seenCommentaryIds.add(c.id));
      if (commentary.length > 0) prev.hasSeededCommentary = true;
      return;
    }

    // 1. Inspect genuinely new commentary entries first (highest fidelity)
    const newCommentary = commentary.filter((c) => !prev.seenCommentaryIds.has(c.id));
    if (newCommentary.length > 0) {
      // If commentary was empty on initial mount (fixture summary) and the scorecard
      // endpoint just hydrated historical balls, silently seed instead of celebrating.
      const isInitialHydration =
        !prev.hasSeededCommentary || newCommentary.length > 6;

      newCommentary.forEach((c) => prev.seenCommentaryIds.add(c.id));
      prev.hasSeededCommentary = true;
      prev.lastRecentBalls = [...recentBalls];
      if (recentBalls.length > 0) prev.hasSeededRecentBalls = true;

      if (isInitialHydration) {
        return;
      }

      let bestType: CricketCelebrationEventType | null = null;
      let bestSubtitle: string | undefined;

      for (const ball of newCommentary) {
        const detected = classifyCommentary(ball);
        if (!detected) continue;
        if (!bestType || eventPriority(detected) > eventPriority(bestType)) {
          bestType = detected;
          bestSubtitle = ball.overNumber
            ? `Over ${ball.overNumber}${ball.batter ? ` • ${ball.batter}` : ''}`
            : ball.batter || undefined;
        }
      }

      if (bestType) {
        setActiveEvent({
          id: nextEventIdRef.current++,
          type: bestType,
          subtitle: bestSubtitle,
        });
      }
      return;
    }

    // 2. Fallback: inspect genuinely appended/shifted recentBalls tokens
    if (!prev.hasSeededRecentBalls) {
      if (recentBalls.length > 0) {
        prev.lastRecentBalls = [...recentBalls];
        prev.hasSeededRecentBalls = true;
      }
      return;
    }

    const appendedBalls = detectNewRecentBalls(prev.lastRecentBalls, recentBalls);
    prev.lastRecentBalls = [...recentBalls];

    if (appendedBalls.length > 0 && appendedBalls.length <= 4) {
      let bestType: CricketCelebrationEventType | null = null;
      for (const token of appendedBalls) {
        const detected = classifyBallToken(token);
        if (!detected) continue;
        if (!bestType || eventPriority(detected) > eventPriority(bestType)) {
          bestType = detected;
        }
      }

      if (bestType) {
        setActiveEvent({
          id: nextEventIdRef.current++,
          type: bestType,
          subtitle: `${match.teamA.shortName} vs ${match.teamB.shortName}`,
        });
      }
    }
  }, [match]);

  return { activeEvent, clearEvent };
}
