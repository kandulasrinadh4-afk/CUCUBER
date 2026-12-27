import { MatchAlertPreference, MatchData } from '../types';
import { isGenuinelyCompletedMatch, isNonCompletedResult } from '../components/home/matchFormatters';

export type MatchAlertLifecycle = 'UPCOMING' | 'LIVE' | 'COMPLETED';

export type MatchAlertEventKey =
  | 'matchStart'
  | 'wicket'
  | 'fours'
  | 'sixes'
  | 'milestones'
  | 'rainDelay'
  | 'playResumed'
  | 'matchResult';

const ABANDONED_PATTERN = /\b(abandon(?:ed)?|aban\.?|washed\s*out)\b/i;
const CANCELLED_PATTERN = /\b(cancel(?:led|ed)?|cancl\.?|called\s*off|void)\b/i;
const POSTPONED_PATTERN = /\b(postponed|postp\.?)\b/i;
const NO_RESULT_PATTERN = /\bno\s*result\b/i;

/**
 * Returns the canonical stable identifier for a match across API refreshes and navigation.
 */
export function getStableMatchId(match: Pick<MatchData, 'id' | 'matchId'>): string {
  return String(match.id || match.matchId || '').trim();
}

/**
 * Classifies a match into the three alert lifecycle phases:
 * - UPCOMING: scheduled fixture not yet started (only match-start reminder available)
 * - LIVE: in progress or rain-interrupted (live-event alerts available)
 * - COMPLETED: genuinely finished or terminal state (no result / abandoned / cancelled / postponed)
 */
export function getMatchAlertLifecycle(match: MatchData): MatchAlertLifecycle {
  if (!match) return 'COMPLETED';

  const statusText = `${match.result || ''} ${match.statusText || ''}`.trim();

  // Explicit terminal/non-completed provider outcomes always stop active alerts,
  // even if a provider still sends RECENT or leaves an old status flag.
  if (match.status === 'RECENT') {
    return 'COMPLETED';
  }
  if (isNonCompletedResult(match) || ABANDONED_PATTERN.test(statusText) || CANCELLED_PATTERN.test(statusText)) {
    return 'COMPLETED';
  }
  if (match.status === 'UPCOMING') {
    if (POSTPONED_PATTERN.test(statusText)) {
      return 'COMPLETED';
    }
    return 'UPCOMING';
  }
  if (match.status === 'LIVE' || match.status === 'INTERRUPTED') {
    return 'LIVE';
  }

  return 'COMPLETED';
}

/**
 * Honest human-readable label for a terminal/completed match alert state.
 */
export function getTerminalLifecycleLabel(match: MatchData): string {
  const combined = `${match.result || ''} ${match.statusText || ''}`;
  if (ABANDONED_PATTERN.test(combined)) return 'Match Abandoned';
  if (CANCELLED_PATTERN.test(combined)) return 'Match Cancelled';
  if (POSTPONED_PATTERN.test(combined)) return 'Match Postponed';
  if (NO_RESULT_PATTERN.test(combined)) return 'No Result';
  if (isGenuinelyCompletedMatch(match)) return 'Match Completed';
  return 'Match Ended';
}

/**
 * Default per-match preference template. Applied ONLY when a match has no saved preference yet.
 * Existing saved preferences (including explicit `false` values) are always preserved verbatim.
 */
export function createDefaultMatchAlertPreference(
  matchId: string,
  meta?: { matchLabel?: string; tournament?: string }
): MatchAlertPreference {
  return {
    matchId,
    matchLabel: meta?.matchLabel,
    tournament: meta?.tournament,
    matchStart: false,
    wicket: false,
    fours: false,
    sixes: false,
    milestones: false,
    rainDelay: false,
    playResumed: false,
    matchResult: false,
  };
}

/**
 * Returns the saved match alert preference merged only for missing keys,
 * never overriding explicit user choices (`true` or `false`).
 */
export function resolveMatchAlertPreference(
  match: MatchData,
  savedPref?: Partial<MatchAlertPreference> | null
): MatchAlertPreference {
  const matchId = getStableMatchId(match);
  const matchLabel = `${match.teamA.shortName} vs ${match.teamB.shortName}`;
  const defaults = createDefaultMatchAlertPreference(matchId, {
    matchLabel,
    tournament: match.tournament,
  });

  if (!savedPref) {
    return defaults;
  }

  return {
    matchId,
    matchLabel: savedPref.matchLabel || matchLabel,
    tournament: savedPref.tournament || match.tournament,
    matchStart: typeof savedPref.matchStart === 'boolean' ? savedPref.matchStart : defaults.matchStart,
    wicket: typeof savedPref.wicket === 'boolean' ? savedPref.wicket : defaults.wicket,
    fours: typeof savedPref.fours === 'boolean' ? savedPref.fours : defaults.fours,
    sixes: typeof savedPref.sixes === 'boolean' ? savedPref.sixes : defaults.sixes,
    milestones: typeof savedPref.milestones === 'boolean' ? savedPref.milestones : defaults.milestones,
    rainDelay: typeof savedPref.rainDelay === 'boolean' ? savedPref.rainDelay : defaults.rainDelay,
    playResumed: typeof savedPref.playResumed === 'boolean' ? savedPref.playResumed : defaults.playResumed,
    matchResult: typeof savedPref.matchResult === 'boolean' ? savedPref.matchResult : defaults.matchResult,
    updatedAt: savedPref.updatedAt,
    archivedAsCompleted: savedPref.archivedAsCompleted,
  };
}

/**
 * Checks whether a match currently has any active alert subscription allowed for its lifecycle.
 * - UPCOMING: only `matchStart` counts as active.
 * - LIVE: any enabled live-event alert counts as active.
 * - COMPLETED: always false.
 */
export function hasActiveAlertsForMatch(
  match: MatchData,
  savedPref?: Partial<MatchAlertPreference> | null
): boolean {
  if (!savedPref) return false;
  if (savedPref.archivedAsCompleted) return false;

  const lifecycle = getMatchAlertLifecycle(match);
  if (lifecycle === 'COMPLETED') {
    return false;
  }
  if (lifecycle === 'UPCOMING') {
    return Boolean(savedPref.matchStart);
  }
  return Boolean(
    savedPref.wicket ||
      savedPref.fours ||
      savedPref.sixes ||
      savedPref.milestones ||
      savedPref.rainDelay ||
      savedPref.playResumed ||
      savedPref.matchResult
  );
}

/**
 * Checks whether a specific live event key is allowed to notify for this match right now.
 */
export function canTriggerMatchAlertEvent(
  match: MatchData,
  eventKey: MatchAlertEventKey,
  savedPref?: Partial<MatchAlertPreference> | null
): boolean {
  if (!savedPref || savedPref.archivedAsCompleted) return false;
  const lifecycle = getMatchAlertLifecycle(match);

  if (lifecycle === 'COMPLETED') return false;
  if (lifecycle === 'UPCOMING') {
    return eventKey === 'matchStart' && Boolean(savedPref.matchStart);
  }
  // LIVE / INTERRUPTED
  return Boolean(savedPref[eventKey]);
}

/**
 * Returns only active, non-completed match alert subscriptions split by lifecycle.
 */
export function getActiveMatchAlertSubscriptions(
  matches: MatchData[],
  matchAlerts?: Record<string, MatchAlertPreference>
): { live: MatchData[]; upcoming: MatchData[] } {
  if (!matchAlerts) return { live: [], upcoming: [] };
  const live: MatchData[] = [];
  const upcoming: MatchData[] = [];

  for (const match of matches) {
    const id = getStableMatchId(match);
    const pref = matchAlerts[id];
    if (!hasActiveAlertsForMatch(match, pref)) continue;

    const lifecycle = getMatchAlertLifecycle(match);
    if (lifecycle === 'LIVE') {
      live.push(match);
    } else if (lifecycle === 'UPCOMING') {
      upcoming.push(match);
    }
  }

  return { live, upcoming };
}

/**
 * Guest-only localStorage persistence for unauthenticated browsing sessions.
 * Never shared with signed-in Firebase accounts (which persist exclusively to users/{uid} in Firestore).
 */
const GUEST_MATCH_ALERTS_KEY = 'cucuber_guest_match_alerts_v1';

export function loadGuestMatchAlerts(): Record<string, MatchAlertPreference> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GUEST_MATCH_ALERTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveGuestMatchAlerts(alerts: Record<string, MatchAlertPreference>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_MATCH_ALERTS_KEY, JSON.stringify(alerts));
  } catch {
    // Ignore storage quota errors
  }
}
