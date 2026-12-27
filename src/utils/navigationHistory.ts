import { AuthScreenType } from '../types';
import { MatchCenterTab } from '../components/MatchCenterView';
import { MasterclassViewState } from '../components/masterclass/MasterclassView';

export type AppTab = 'home' | 'matches' | 'alerts' | 'news' | 'masterclass' | 'profile';
export type AppOverlay = 'none' | 'catchup' | 'search' | 'notifications' | 'auth';

export const APP_TAB_LABELS: Record<AppTab, string> = {
  home: 'Home',
  matches: 'Matches',
  alerts: 'Alerts',
  news: 'News',
  masterclass: 'Masterclass',
  profile: 'Profile',
};

export interface AppHistoryState {
  __cucuber: true;
  depth: number;
  tab: AppTab;
  previousTab: AppTab;
  matchId: string | null;
  matchTab: MatchCenterTab;
  masterclassView: MasterclassViewState;
  overlay: AppOverlay;
  authScreen: AuthScreenType;
  catchUpMatchId: string | null;
  selectedNewsId: string | null;
}

export type AppHistoryInput = Omit<AppHistoryState, '__cucuber'>;

/**
 * Normalizes a navigation state snapshot so dependent fields remain consistent
 * (e.g., matchTab resets when no match is open, overlay sub-fields clear when closed).
 */
export function createHistorySnapshot(input: AppHistoryInput): AppHistoryState {
  const matchId = input.matchId ? String(input.matchId) : null;
  const overlay: AppOverlay = input.overlay || 'none';
  const masterclassView: MasterclassViewState =
    input.tab === 'masterclass' && !matchId
      ? input.masterclassView || { mode: 'home' }
      : { mode: 'home' };

  return {
    __cucuber: true,
    depth: Math.max(0, Math.trunc(input.depth || 0)),
    tab: input.tab,
    previousTab: input.previousTab || input.tab,
    matchId,
    matchTab: matchId ? input.matchTab || 'overview' : 'overview',
    masterclassView,
    overlay,
    authScreen: overlay === 'auth' ? input.authScreen : 'none',
    catchUpMatchId: overlay === 'catchup' && input.catchUpMatchId ? String(input.catchUpMatchId) : null,
    selectedNewsId: input.tab === 'news' && !matchId && input.selectedNewsId ? String(input.selectedNewsId) : null,
  };
}

/**
 * Produces a deterministic comparison key ignoring history depth so identical
 * destinations are never pushed twice in a row.
 */
export function serializeHistorySnapshot(state: AppHistoryState): string {
  const mcKey =
    state.masterclassView.mode === 'home'
      ? 'home'
      : state.masterclassView.mode === 'discipline'
      ? `discipline:${state.masterclassView.discipline}`
      : `lesson:${state.masterclassView.lessonId}`;

  return JSON.stringify({
    tab: state.tab,
    matchId: state.matchId,
    matchTab: state.matchTab,
    mcKey,
    overlay: state.overlay,
    authScreen: state.authScreen,
    catchUpMatchId: state.catchUpMatchId,
    selectedNewsId: state.selectedNewsId,
  });
}

export function isCucuberHistoryState(value: unknown): value is AppHistoryState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<AppHistoryState>;
  return v.__cucuber === true && typeof v.tab === 'string' && typeof v.depth === 'number';
}

export type CloseableLayer = 'overlay' | 'news' | 'matchTab' | 'match' | 'masterclass' | null;

/**
 * Returns the topmost dismissible layer so Escape / in-app Back always closes
 * modals, drawers, and sub-views before leaving the parent screen.
 */
export function getTopmostCloseableLayer(state: AppHistoryState): CloseableLayer {
  if (state.overlay !== 'none') return 'overlay';
  if (state.matchId) {
    return state.matchTab !== 'overview' ? 'matchTab' : 'match';
  }
  if (state.tab === 'news' && state.selectedNewsId) return 'news';
  if (state.tab === 'masterclass' && state.masterclassView.mode !== 'home') return 'masterclass';
  return null;
}
