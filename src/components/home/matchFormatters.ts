import { MatchData } from '../../types';

const PLACEHOLDER_SCORES = new Set([
  '',
  '-',
  '—',
  'TBA',
  'N/A',
  'NA',
  'YET TO BAT',
  'DID NOT BAT',
  'DNB',
]);

const NON_COMPLETED_PATTERN =
  /\b(no\s*result|abandon(?:ed)?|aban\.?|cancel(?:led|ed)?|cancl\.?|postponed|postp\.?|void|washed\s*out|called\s*off)\b/i;

const REAL_RESULT_PATTERN =
  /\b(won|beat|defeated|tie|tied|drawn|draw|super\s*over|dls|d\/l|duckworth)\b/i;

export function hasScoreValue(score?: string | null): boolean {
  if (!score) return false;
  const trimmed = score.trim();
  return !PLACEHOLDER_SCORES.has(trimmed.toUpperCase());
}

/**
 * Formats a team's score honestly for the match state.
 * Never shows "Yet to bat" on a completed or no-result match.
 */
export function formatScoreDisplay(
  score: string | null | undefined,
  status: MatchData['status'],
  otherTeamHasScore: boolean = false
): string {
  if (hasScoreValue(score)) {
    return score!.trim();
  }
  if (status === 'RECENT') {
    return otherTeamHasScore ? 'Did not bat' : '—';
  }
  if (status === 'UPCOMING') {
    return 'TBA';
  }
  return 'Yet to bat';
}

export function isNonCompletedResult(match: MatchData): boolean {
  const combined = [match.result, match.statusText]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' ');
  return NON_COMPLETED_PATTERN.test(combined);
}

/**
 * True only when a match has finished AND carries a genuine completed result
 * (winner, win margin, tie, or draw) rather than No Result / Abandoned / Cancelled.
 */
export function isGenuinelyCompletedMatch(match: MatchData): boolean {
  if (match.status !== 'RECENT') return false;
  if (isNonCompletedResult(match)) return false;

  const hasWinner = Boolean(match.winner && match.winner.trim());
  if (hasWinner) return true;

  const outcomeText = [match.result, match.statusText]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' ');
  return REAL_RESULT_PATTERN.test(outcomeText);
}

export function getGreetingByLocalTime(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 21) return 'Good Evening';
  return 'Good Night';
}

export function formatMatchDateTime(rawDate?: string | null): string | null {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate;
  }

  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

export function formatMatchCountdown(rawDate?: string | null): string | null {
  if (!rawDate) return null;
  const target = new Date(rawDate).getTime();
  if (Number.isNaN(target)) return null;

  const diffMs = target - Date.now();
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 60) {
    return `Starts in ${Math.max(1, totalMinutes)}m`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 48) {
    return remMinutes > 0
      ? `Starts in ${totalHours}h ${remMinutes}m`
      : `Starts in ${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (days <= 14) {
    return remHours > 0 ? `Starts in ${days}d ${remHours}h` : `Starts in ${days}d`;
  }

  return null;
}

export function formatMatchMetaLine(match: MatchData): string {
  const parts = [match.tournament, match.matchType, match.category].filter(
    (part): part is string => Boolean(part && part.trim())
  );
  return Array.from(new Set(parts)).join(' · ');
}

export function formatVenueLabel(match: MatchData): string | null {
  if (match.venue && match.venue.trim() && match.venue !== 'TBA') {
    return match.venue;
  }
  const cityCountry = [match.city, match.country].filter(Boolean).join(', ');
  return cityCountry || null;
}

export function formatRecentOutcome(match: MatchData): string {
  const result = match.result?.trim();
  const statusText = match.statusText?.trim();

  if (result && !isNonCompletedResult(match)) {
    return result;
  }
  if (match.winner?.trim() && match.margin?.trim()) {
    return `${match.winner.trim()} won by ${match.margin.trim()}`;
  }
  if (match.winner?.trim()) {
    return `${match.winner.trim()} won`;
  }
  if (statusText && REAL_RESULT_PATTERN.test(statusText) && !NON_COMPLETED_PATTERN.test(statusText)) {
    return statusText;
  }
  if (result && NON_COMPLETED_PATTERN.test(result)) {
    return 'Result unavailable (match did not complete)';
  }
  if (statusText && NON_COMPLETED_PATTERN.test(statusText)) {
    return 'Result unavailable (match did not complete)';
  }
  return 'Result unavailable';
}

