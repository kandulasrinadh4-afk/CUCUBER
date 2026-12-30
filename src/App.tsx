import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch } from './lib/firebase';
import {
  ensureUserProfileExists,
  subscribeToUserProfile,
  updateMatchAlertPreference,
  deactivateCompletedMatchAlerts,
} from './services/userService';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { MatchesView, MatchesViewFilterState } from './components/MatchesView';
import { MatchCenterView, MatchCenterTab } from './components/MatchCenterView';
import { AICatchUpModal } from './components/AICatchUpModal';
import { AlertsView } from './components/AlertsView';
import { NewsFeedView } from './components/NewsFeedView';
import { ProfileView } from './components/ProfileView';
import { MasterclassView, MasterclassViewState } from './components/masterclass/MasterclassView';
import { AuthModal } from './components/AuthModal';
import { OnboardingModal } from './components/OnboardingModal';
import { SearchModal } from './components/SearchModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';

import { DEFAULT_USER } from './data/mockData';
import { MatchAlertPreference, MatchData, NewsArticle, UserProfile, AuthScreenType } from './types';
import {
  subscribeToCricketTelemetry,
  fetchCricketMatches,
  subscribeToCricketNews,
  mergeMatchSafely,
} from './services/cricketDataService';
import {
  getMatchAlertLifecycle,
  getStableMatchId,
  loadGuestMatchAlerts,
  saveGuestMatchAlerts,
} from './utils/matchAlertLifecycle';
import { loadGuestGlobalAlerts } from './utils/guestGlobalAlerts';
import { applyThemeToDocument, loadSavedTheme, saveThemePreference } from './utils/theme';
import {
  ForegroundPushMessage,
  subscribeToForegroundPushMessages,
  syncDeviceTokenIfPermitted,
} from './services/pushNotificationService';
import {
  APP_TAB_LABELS,
  AppHistoryState,
  AppOverlay,
  AppTab,
  createHistorySnapshot,
  getTopmostCloseableLayer,
  isCucuberHistoryState,
  serializeHistorySnapshot,
} from './utils/navigationHistory';

const INITIAL_MATCHES_FILTER: MatchesViewFilterState = {
  filter: 'ALL',
  searchQuery: '',
  selectedTournament: 'ALL',
};

const INITIAL_MASTERCLASS_VIEW: MasterclassViewState = { mode: 'home' };

const INITIAL_HISTORY_STATE: AppHistoryState = createHistorySnapshot({
  depth: 0,
  tab: 'home',
  previousTab: 'home',
  matchId: null,
  matchTab: 'overview',
  masterclassView: INITIAL_MASTERCLASS_VIEW,
  overlay: 'none',
  authScreen: 'none',
  catchUpMatchId: null,
  selectedNewsId: null,
});

export function App() {
  const [user, setUser] = useState<UserProfile>(() => ({
    ...DEFAULT_USER,
    theme: loadSavedTheme(),
    matchAlerts: {},
  }));
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [authInitializing, setAuthInitializing] = useState(true);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matches, setMatches] = useState<MatchData[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [previousTab, setPreviousTab] = useState<AppTab>('home');
  const [selectedMatch, setSelectedMatch] = useState<MatchData | null>(null);
  const [matchCenterTab, setMatchCenterTab] = useState<MatchCenterTab>('overview');
  const [matchesFilterState, setMatchesFilterState] = useState<MatchesViewFilterState>(INITIAL_MATCHES_FILTER);
  const [masterclassViewState, setMasterclassViewState] = useState<MasterclassViewState>(INITIAL_MASTERCLASS_VIEW);

  const [catchUpMatch, setCatchUpMatch] = useState<MatchData | null>(null);
  const [selectedNews, setSelectedNews] = useState<NewsArticle | null>(null);

  const [authScreen, setAuthScreen] = useState<AuthScreenType>('none');
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Refs for stable history/popstate and alert archival access without stale closures
  const matchesRef = useRef<MatchData[]>(matches);
  const newsRef = useRef<NewsArticle[]>(news);
  const selectedMatchRef = useRef<MatchData | null>(selectedMatch);
  const catchUpMatchRef = useRef<MatchData | null>(catchUpMatch);
  const matchAlertsRef = useRef<Record<string, MatchAlertPreference>>(user.matchAlerts || {});
  const archivedAttemptedRef = useRef<Record<string, Set<string>>>({});

  const currentHistoryRef = useRef<AppHistoryState>(INITIAL_HISTORY_STATE);
  const lastSerializedRef = useRef<string>(serializeHistorySnapshot(INITIAL_HISTORY_STATE));
  const isApplyingPopstateRef = useRef(false);

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    newsRef.current = news;
  }, [news]);

  useEffect(() => {
    selectedMatchRef.current = selectedMatch;
  }, [selectedMatch]);

  useEffect(() => {
    catchUpMatchRef.current = catchUpMatch;
  }, [catchUpMatch]);

  useEffect(() => {
    matchAlertsRef.current = user.matchAlerts || {};
  }, [user.matchAlerts]);

  // Apply a navigation history snapshot into React state
  const applySnapshot = useCallback((snapshot: AppHistoryState) => {
    currentHistoryRef.current = snapshot;
    lastSerializedRef.current = serializeHistorySnapshot(snapshot);

    setActiveTab(snapshot.tab);
    setPreviousTab(snapshot.previousTab);
    setMatchCenterTab(snapshot.matchTab);
    setMasterclassViewState(snapshot.masterclassView);

    if (snapshot.matchId) {
      const currentSelected = selectedMatchRef.current;
      if (currentSelected && getStableMatchId(currentSelected) === snapshot.matchId) {
        // Keep the richer MatchCenter object already in memory
      } else {
        const matched = matchesRef.current.find((m) => getStableMatchId(m) === snapshot.matchId) || null;
        setSelectedMatch(matched);
      }
    } else {
      setSelectedMatch(null);
    }

    if (snapshot.tab === 'news' && snapshot.selectedNewsId) {
      const foundArticle = newsRef.current.find((n) => n.id === snapshot.selectedNewsId) || null;
      setSelectedNews(foundArticle);
    } else {
      setSelectedNews(null);
    }

    // Overlays
    setIsSearchOpen(snapshot.overlay === 'search');
    setIsNotificationsOpen(snapshot.overlay === 'notifications');
    setAuthScreen(snapshot.overlay === 'auth' ? snapshot.authScreen : 'none');

    if (snapshot.overlay === 'catchup' && snapshot.catchUpMatchId) {
      const currentCatchUp = catchUpMatchRef.current;
      if (currentCatchUp && getStableMatchId(currentCatchUp) === snapshot.catchUpMatchId) {
        setCatchUpMatch(currentCatchUp);
      } else {
        const found = matchesRef.current.find((m) => getStableMatchId(m) === snapshot.catchUpMatchId) || null;
        setCatchUpMatch(found);
      }
    } else {
      setCatchUpMatch(null);
    }
  }, []);

  const commitHistoryState = useCallback(
    (partial: Partial<Omit<AppHistoryState, '__cucuber' | 'depth'>>, mode: 'push' | 'replace' = 'push') => {
      const current = currentHistoryRef.current;
      const nextDepth = mode === 'replace' ? current.depth : current.depth + 1;
      const nextSnapshot = createHistorySnapshot({
        depth: nextDepth,
        tab: partial.tab ?? current.tab,
        previousTab: partial.previousTab ?? current.previousTab,
        matchId: partial.matchId !== undefined ? partial.matchId : current.matchId,
        matchTab: partial.matchTab ?? current.matchTab,
        masterclassView: partial.masterclassView ?? current.masterclassView,
        overlay: partial.overlay ?? current.overlay,
        authScreen: partial.authScreen ?? current.authScreen,
        catchUpMatchId: partial.catchUpMatchId !== undefined ? partial.catchUpMatchId : current.catchUpMatchId,
        selectedNewsId: partial.selectedNewsId !== undefined ? partial.selectedNewsId : current.selectedNewsId,
      });

      const nextSerialized = serializeHistorySnapshot(nextSnapshot);
      const isDuplicate = nextSerialized === lastSerializedRef.current;

      applySnapshot(nextSnapshot);

      if (typeof window === 'undefined' || isApplyingPopstateRef.current || isDuplicate) {
        return;
      }

      if (mode === 'replace') {
        window.history.replaceState(nextSnapshot, '');
      } else {
        window.history.pushState(nextSnapshot, '');
      }
    },
    [applySnapshot]
  );

  // Unified Back action: steps back through native browser/system history when depth > 0,
  // otherwise falls back cleanly to closing the current layer without trapping the user at root.
  const handleInAppBack = useCallback(() => {
    const current = currentHistoryRef.current;
    if (typeof window !== 'undefined' && current.depth > 0) {
      window.history.back();
      return;
    }

    const layer = getTopmostCloseableLayer(current);
    if (layer === 'overlay') {
      commitHistoryState({ overlay: 'none', authScreen: 'none', catchUpMatchId: null }, 'replace');
    } else if (layer === 'news') {
      commitHistoryState({ selectedNewsId: null }, 'replace');
    } else if (layer === 'matchTab') {
      commitHistoryState({ matchTab: 'overview' }, 'replace');
    } else if (layer === 'match') {
      commitHistoryState({ matchId: null, matchTab: 'overview', tab: current.previousTab || 'matches' }, 'replace');
    } else if (layer === 'masterclass') {
      commitHistoryState({ masterclassView: INITIAL_MASTERCLASS_VIEW }, 'replace');
    }
  }, [commitHistoryState]);

  const closeOverlay = useCallback(
    (overlayType: AppOverlay) => {
      if (currentHistoryRef.current.overlay !== overlayType) return;
      handleInAppBack();
    },
    [handleInAppBack]
  );

  // Initialize native history entry (depth 0 — never traps at root) and listen to popstate
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const existingState = window.history.state;
    if (isCucuberHistoryState(existingState)) {
      const normalized = createHistorySnapshot(existingState);
      applySnapshot(normalized);
      window.history.replaceState(normalized, '');
    } else {
      window.history.replaceState(INITIAL_HISTORY_STATE, '');
    }

    const onPopState = (event: PopStateEvent) => {
      isApplyingPopstateRef.current = true;
      try {
        if (isCucuberHistoryState(event.state)) {
          applySnapshot(createHistorySnapshot(event.state));
        } else {
          applySnapshot(INITIAL_HISTORY_STATE);
        }
      } finally {
        isApplyingPopstateRef.current = false;
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [applySnapshot]);

  // Desktop Escape key closes topmost active modal/drawer before leaving parent screen
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const current = currentHistoryRef.current;
      if (current.overlay !== 'none') {
        event.preventDefault();
        handleInAppBack();
        return;
      }
      if (current.tab === 'news' && !current.matchId && current.selectedNewsId) {
        event.preventDefault();
        handleInAppBack();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleInAppBack]);

  // If browser restored a match/catchUp/news snapshot before async feeds finished loading, hydrate it
  useEffect(() => {
    const current = currentHistoryRef.current;
    if (current.matchId && !selectedMatch && matches.length > 0) {
      const matched = matches.find((m) => getStableMatchId(m) === current.matchId) || null;
      if (matched) setSelectedMatch(matched);
    }
    if (current.overlay === 'catchup' && current.catchUpMatchId && !catchUpMatch && matches.length > 0) {
      const matched = matches.find((m) => getStableMatchId(m) === current.catchUpMatchId) || null;
      if (matched) setCatchUpMatch(matched);
    }
  }, [matches, selectedMatch, catchUpMatch]);

  useEffect(() => {
    const current = currentHistoryRef.current;
    if (current.tab === 'news' && current.selectedNewsId && !selectedNews && news.length > 0) {
      const found = news.find((n) => n.id === current.selectedNewsId) || null;
      if (found) setSelectedNews(found);
    }
  }, [news, selectedNews]);

  // Navigation action helpers
  const navigateToTab = useCallback(
    (tab: AppTab) => {
      commitHistoryState(
        {
          tab,
          previousTab: tab,
          matchId: null,
          matchTab: 'overview',
          masterclassView: tab === 'masterclass' ? INITIAL_MASTERCLASS_VIEW : currentHistoryRef.current.masterclassView,
          selectedNewsId: null,
          overlay: 'none',
          authScreen: 'none',
          catchUpMatchId: null,
        },
        'push'
      );
    },
    [commitHistoryState]
  );

  const navigateToMatch = useCallback(
    (match: MatchData, initialMatchTab: MatchCenterTab = 'overview', replaceOverlay = false) => {
      const matchId = getStableMatchId(match);
      if (!matchId) return;
      selectedMatchRef.current = match;
      setSelectedMatch(match);
      const current = currentHistoryRef.current;
      const originTab = current.matchId ? current.previousTab : current.tab;
      commitHistoryState(
        {
          tab: current.tab,
          previousTab: originTab,
          matchId,
          matchTab: initialMatchTab,
          overlay: 'none',
          authScreen: 'none',
          catchUpMatchId: null,
        },
        replaceOverlay ? 'replace' : 'push'
      );
    },
    [commitHistoryState]
  );

  const handleMatchCenterTabChange = useCallback(
    (nextTab: MatchCenterTab) => {
      if (!currentHistoryRef.current.matchId) return;
      if (currentHistoryRef.current.matchTab === nextTab) return;
      commitHistoryState({ matchTab: nextTab }, 'push');
    },
    [commitHistoryState]
  );

  const handleOpenCatchUp = useCallback(
    (match: MatchData) => {
      const id = getStableMatchId(match);
      if (!id) return;
      catchUpMatchRef.current = match;
      setCatchUpMatch(match);
      commitHistoryState(
        {
          overlay: 'catchup',
          catchUpMatchId: id,
          authScreen: 'none',
        },
        'push'
      );
    },
    [commitHistoryState]
  );

  const handleOpenSearch = useCallback(() => {
    commitHistoryState({ overlay: 'search', authScreen: 'none', catchUpMatchId: null }, 'push');
  }, [commitHistoryState]);

  const handleOpenNotifications = useCallback(() => {
    commitHistoryState({ overlay: 'notifications', authScreen: 'none', catchUpMatchId: null }, 'push');
  }, [commitHistoryState]);

  const handleOpenAuthModal = useCallback(
    (screen: AuthScreenType) => {
      if (screen === 'none') {
        closeOverlay('auth');
        return;
      }
      const mode = currentHistoryRef.current.overlay === 'auth' ? 'replace' : 'push';
      commitHistoryState({ overlay: 'auth', authScreen: screen, catchUpMatchId: null }, mode);
    },
    [closeOverlay, commitHistoryState]
  );

  const handleSelectNewsArticle = useCallback(
    (article: NewsArticle | null, switchToNewsTab = false) => {
      const current = currentHistoryRef.current;
      if (article) {
        setSelectedNews(article);
        commitHistoryState(
          {
            tab: 'news',
            previousTab: switchToNewsTab ? current.tab : current.previousTab,
            matchId: null,
            matchTab: 'overview',
            selectedNewsId: article.id,
            overlay: 'none',
          },
          'push'
        );
      } else if (current.selectedNewsId) {
        handleInAppBack();
      } else {
        setSelectedNews(null);
      }
    },
    [commitHistoryState, handleInAppBack]
  );

  const handleMasterclassViewChange = useCallback(
    (next: MasterclassViewState) => {
      commitHistoryState({ tab: 'masterclass', masterclassView: next }, 'push');
    },
    [commitHistoryState]
  );

  // Real-time Cricket Match Data & News Subscription
  useEffect(() => {
    fetchCricketMatches()
      .then((initialMatches) => {
        if (initialMatches && initialMatches.length > 0) {
          setMatches(initialMatches);
        }
      })
      .catch((err) => {
        console.warn('Initial matches fetch warning:', err);
      })
      .finally(() => {
        setMatchesLoading(false);
      });

    const unsubscribe = subscribeToCricketTelemetry((liveMatches) => {
      if (liveMatches && liveMatches.length > 0) {
        setMatches(liveMatches);
        setMatchesLoading(false);

        setSelectedMatch((prevSelected) => {
          if (!prevSelected) return null;
          const fresh = liveMatches.find((m) => m.id === prevSelected.id);
          if (!fresh) return prevSelected;
          return mergeMatchSafely(prevSelected, fresh);
        });
      }
    }, 180000);

    const unsubscribeNews = subscribeToCricketNews((freshNews) => {
      if (freshNews && freshNews.length > 0) {
        setNews(freshNews);
      }
    }, 300000);

    return () => {
      unsubscribe();
      unsubscribeNews();
    };
  }, []);

  // Firebase Auth State & Real-Time Profile Listener
  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (firebaseUser) {
        setAuthUid(firebaseUser.uid);
        setAlertsLoading(true);
        // Immediately clear any prior user's or guest's matchAlerts so accounts never leak preferences
        setUser((prev) => ({
          ...prev,
          matchAlerts: {},
        }));
        matchAlertsRef.current = {};

        try {
          const isGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');

          await ensureUserProfileExists({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
            providerId: isGoogle ? 'google' : 'password',
          });

          authFetch('/api/user/sync', {
            method: 'POST',
            body: JSON.stringify({ displayName: firebaseUser.displayName }),
          }).catch((syncErr) => {
            console.warn('Cloud SQL user sync notice:', syncErr);
          });

          unsubscribeProfile = subscribeToUserProfile(
            firebaseUser.uid,
            (profile) => {
              if (!profile) {
                setAlertsLoading(false);
                return;
              }

              const persistedMatchAlerts = profile.preferences?.matchAlerts || {};
              matchAlertsRef.current = persistedMatchAlerts;
              const notifPrefs = profile.preferences?.notificationPreferences;
              const rawPreset = profile.preferences?.defaultAlertPreset;
              const mappedPreset: UserProfile['preferences']['preset'] =
                rawPreset === 'essential' ||
                rawPreset === 'balanced' ||
                rawPreset === 'everything' ||
                rawPreset === 'custom'
                  ? rawPreset
                  : rawPreset === 'all'
                  ? 'everything'
                  : rawPreset === 'key' || rawPreset === 'wickets'
                  ? 'essential'
                  : 'balanced';

              const resolvedTheme = profile.preferences?.theme === 'dark' ? 'dark' : 'light';
              saveThemePreference(resolvedTheme);

              setUser({
                name: profile.displayName || firebaseUser.displayName || 'Cricket Fan',
                email: profile.email || firebaseUser.email || '',
                avatar: profile.photoURL || firebaseUser.photoURL || DEFAULT_USER.avatar,
                favoriteTeams: profile.preferences?.followedTeams || [],
                favoritePlayers: profile.preferences?.followedPlayers || [],
                theme: resolvedTheme,
                onboardingCompleted: profile.onboardingCompleted,
                masterclassProgress: profile.masterclassProgress || DEFAULT_USER.masterclassProgress,
                matchAlerts: persistedMatchAlerts,
                preferences: {
                  preset: mappedPreset,
                  busyMode: Boolean(profile.preferences?.busyModeEnabled),
                  pushEnabled: notifPrefs?.push ?? true,
                  soundEnabled: notifPrefs?.sound ?? true,
                  vibrationEnabled: notifPrefs?.haptics ?? true,
                  quietHours: { enabled: false, start: '23:00', end: '07:00' },
                  events: {
                    matchStart: true,
                    toss: true,
                    matchResult: notifPrefs?.matchResult ?? true,
                    wicket: notifPrefs?.wickets ?? true,
                    halfCentury: notifPrefs?.halfCentury ?? notifPrefs?.milestones ?? true,
                    century: notifPrefs?.milestones ?? true,
                    boundaries: notifPrefs?.boundaries ?? false,
                    rainDelay: notifPrefs?.rainDelays ?? true,
                    playResumed: notifPrefs?.playResumed ?? true,
                    criticalOvers: notifPrefs?.criticalOvers ?? true,
                  },
                },
              });
              setAlertsLoading(false);

              if (profile.onboardingCompleted === false) {
                setIsOnboardingOpen(true);
              } else {
                setIsOnboardingOpen(false);
              }
            },
            (profileErr) => {
              console.warn('Firestore profile snapshot error:', profileErr.code, profileErr.message);
              setAlertsLoading(false);
            }
          );
        } catch (err) {
          console.error('Error synchronizing user profile:', err);
          setUser((prev) => ({
            ...prev,
            name: firebaseUser.displayName || prev.name || 'Cricket Fan',
            email: firebaseUser.email || prev.email || '',
            avatar: firebaseUser.photoURL || prev.avatar || DEFAULT_USER.avatar,
            matchAlerts: {},
          }));
          setAlertsLoading(false);
        }
      } else {
        // Signed out: isolate guest match alerts and guest global alert preferences in localStorage
        const guestAlerts = loadGuestMatchAlerts();
        const guestGlobalPrefs = loadGuestGlobalAlerts(DEFAULT_USER.preferences);
        matchAlertsRef.current = guestAlerts;
        setAuthUid(null);
        setUser({
          ...DEFAULT_USER,
          theme: loadSavedTheme(),
          preferences: guestGlobalPrefs,
          matchAlerts: guestAlerts,
        });
        setAlertsLoading(false);
        setIsOnboardingOpen(false);
      }
      setAuthInitializing(false);
    });

    return () => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
      unsubscribeAuth();
    };
  }, []);

  // Automatically archive alerts for matches that have reached COMPLETED / terminal states
  // without deleting history or touching active UPCOMING/LIVE matches.
  useEffect(() => {
    if (alertsLoading || matches.length === 0) return;

    const currentAlerts = user.matchAlerts || {};
    const scopeKey = authUid || '__guest__';
    if (!archivedAttemptedRef.current[scopeKey]) {
      archivedAttemptedRef.current[scopeKey] = new Set<string>();
    }
    const attemptedSet = archivedAttemptedRef.current[scopeKey];

    const completedIdsToArchive: string[] = [];
    for (const match of matches) {
      const id = getStableMatchId(match);
      const entry = currentAlerts[id];
      if (!entry || entry.archivedAsCompleted || attemptedSet.has(id)) continue;
      if (getMatchAlertLifecycle(match) === 'COMPLETED') {
        completedIdsToArchive.push(id);
      }
    }

    if (completedIdsToArchive.length === 0) return;

    completedIdsToArchive.forEach((id) => attemptedSet.add(id));

    if (authUid) {
      deactivateCompletedMatchAlerts(authUid, completedIdsToArchive).catch((err) => {
        console.warn('Completed match alert archival warning:', err);
        completedIdsToArchive.forEach((id) => attemptedSet.delete(id));
      });
    } else {
      const nowIso = new Date().toISOString();
      const nextMap: Record<string, MatchAlertPreference> = { ...currentAlerts };
      for (const id of completedIdsToArchive) {
        if (nextMap[id]) {
          nextMap[id] = { ...nextMap[id], archivedAsCompleted: true, updatedAt: nowIso };
        }
      }
      matchAlertsRef.current = nextMap;
      saveGuestMatchAlerts(nextMap);
      setUser((prev) => ({ ...prev, matchAlerts: nextMap }));
    }
  }, [matches, authUid, alertsLoading, user.matchAlerts]);

  // Independent, lifecycle-enforced per-match alert updater
  const handleUpdateMatchAlert = useCallback(
    async (targetMatch: MatchData, patch: Partial<MatchAlertPreference>) => {
      const matchId = getStableMatchId(targetMatch);
      if (!matchId) return;

      const lifecycle = getMatchAlertLifecycle(targetMatch);
      if (lifecycle === 'COMPLETED') {
        return;
      }

      const matchLabel = `${targetMatch.teamA.shortName} vs ${targetMatch.teamB.shortName}`;
      const safePatch: Partial<MatchAlertPreference> = {
        matchLabel,
        tournament: targetMatch.tournament,
      };

      if (lifecycle === 'UPCOMING') {
        // Upcoming matches ONLY permit matchStart reminder
        if (typeof patch.matchStart === 'boolean') {
          safePatch.matchStart = patch.matchStart;
        } else {
          return;
        }
      } else {
        // LIVE / INTERRUPTED: copy only explicitly provided boolean keys
        const keys: (keyof Pick<
          MatchAlertPreference,
          'matchStart' | 'wicket' | 'fours' | 'sixes' | 'milestones' | 'rainDelay' | 'playResumed' | 'matchResult'
        >)[] = ['matchStart', 'wicket', 'fours', 'sixes', 'milestones', 'rainDelay', 'playResumed', 'matchResult'];
        for (const key of keys) {
          if (typeof patch[key] === 'boolean') {
            safePatch[key] = patch[key];
          }
        }
      }

      const prevEntry = matchAlertsRef.current[matchId];
      const optimisticEntry: MatchAlertPreference = {
        matchId,
        matchLabel: safePatch.matchLabel ?? prevEntry?.matchLabel,
        tournament: safePatch.tournament ?? prevEntry?.tournament,
        matchStart: typeof safePatch.matchStart === 'boolean' ? safePatch.matchStart : Boolean(prevEntry?.matchStart),
        wicket: typeof safePatch.wicket === 'boolean' ? safePatch.wicket : Boolean(prevEntry?.wicket),
        fours: typeof safePatch.fours === 'boolean' ? safePatch.fours : Boolean(prevEntry?.fours),
        sixes: typeof safePatch.sixes === 'boolean' ? safePatch.sixes : Boolean(prevEntry?.sixes),
        milestones: typeof safePatch.milestones === 'boolean' ? safePatch.milestones : Boolean(prevEntry?.milestones),
        rainDelay: typeof safePatch.rainDelay === 'boolean' ? safePatch.rainDelay : Boolean(prevEntry?.rainDelay),
        playResumed: typeof safePatch.playResumed === 'boolean' ? safePatch.playResumed : Boolean(prevEntry?.playResumed),
        matchResult: typeof safePatch.matchResult === 'boolean' ? safePatch.matchResult : Boolean(prevEntry?.matchResult),
        archivedAsCompleted: false,
        updatedAt: new Date().toISOString(),
      };

      const nextMap: Record<string, MatchAlertPreference> = {
        ...matchAlertsRef.current,
        [matchId]: optimisticEntry,
      };
      matchAlertsRef.current = nextMap;
      setUser((prev) => ({
        ...prev,
        matchAlerts: {
          ...(prev.matchAlerts || {}),
          [matchId]: optimisticEntry,
        },
      }));

      const activeUid = auth.currentUser?.uid;
      if (activeUid) {
        try {
          const savedEntry = await updateMatchAlertPreference(activeUid, matchId, safePatch);
          matchAlertsRef.current = {
            ...matchAlertsRef.current,
            [matchId]: savedEntry,
          };
          setUser((prev) => ({
            ...prev,
            matchAlerts: {
              ...(prev.matchAlerts || {}),
              [matchId]: savedEntry,
            },
          }));
        } catch (err) {
          // Revert only this match's entry on failure so other matches remain untouched
          setUser((prev) => {
            const reverted = { ...(prev.matchAlerts || {}) };
            if (prevEntry) {
              reverted[matchId] = prevEntry;
            } else {
              delete reverted[matchId];
            }
            matchAlertsRef.current = reverted;
            return { ...prev, matchAlerts: reverted };
          });
          throw err;
        }
      } else {
        saveGuestMatchAlerts(nextMap);
      }
    },
    []
  );

  const [notifications, setNotifications] = useState<
    {
      id: string;
      title: string;
      body: string;
      time: string;
      type: 'wicket' | 'raindelay' | 'resume' | 'digest' | 'dev-test' | 'system';
      matchId?: string;
      read: boolean;
    }[]
  >([]);
  const [foregroundToast, setForegroundToast] = useState<ForegroundPushMessage | null>(null);

  const pushEnabledPref = user.preferences?.pushEnabled ?? true;

  useEffect(() => {
    if (!authUid || alertsLoading || !pushEnabledPref) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    syncDeviceTokenIfPermitted(pushEnabledPref).catch(() => {});

    subscribeToForegroundPushMessages((message) => {
      if (!active) return;
      setNotifications((prev) => [
        {
          id: message.id,
          title: message.title,
          body: message.body,
          time: message.receivedAt,
          type: message.type,
          matchId: message.matchId,
          read: false,
        },
        ...prev.slice(0, 49),
      ]);
      setForegroundToast(message);
    }).then((unsub) => {
      if (active) {
        unsubscribe = unsub;
      } else {
        unsub();
      }
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [authUid, alertsLoading, pushEnabledPref]);

  useEffect(() => {
    if (!foregroundToast) return;
    const timer = window.setTimeout(() => setForegroundToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [foregroundToast]);

  const isDark = user.theme === 'dark';

  useEffect(() => {
    applyThemeToDocument(user.theme);
  }, [user.theme]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleSelectNotification = (notif: (typeof notifications)[0]) => {
    const matched = matches.find((m) => m.id === notif.matchId);
    if (matched) {
      navigateToMatch(matched, 'overview', true);
    }
  };

  const handleClearNotifications = () => {
    setNotifications([]);
  };

  const handleRefreshMatches = async () => {
    setMatchesLoading(true);
    try {
      const fresh = await fetchCricketMatches(true);
      if (fresh && fresh.length > 0) {
        setMatches(fresh);
      }
    } catch (err) {
      console.warn('Manual matches refresh error:', err);
    } finally {
      setMatchesLoading(false);
    }
  };

  const selectedMatchId = selectedMatch ? getStableMatchId(selectedMatch) : '';
  const selectedMatchAlertPref = selectedMatchId ? user.matchAlerts?.[selectedMatchId] ?? null : null;
  const matchCenterBackLabel = `Back to ${APP_TAB_LABELS[previousTab] || 'Matches'}`;

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark ? 'bg-[#051424] text-slate-100' : 'bg-[#f8fafc] text-slate-900'
      }`}
    >
      {/* Top Utility Header & Floating Bottom Primary Nav */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={navigateToTab}
        user={user}
        setUser={setUser}
        onOpenSearch={handleOpenSearch}
        onOpenNotifications={handleOpenNotifications}
        unreadCount={unreadNotifCount}
      />

      {/* Main View Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-28">
        <div
          key={selectedMatch ? `match-${selectedMatch.id}` : activeTab}
          className="cricket-view-enter"
        >
        {selectedMatch ? (
          <MatchCenterView
            match={selectedMatch}
            onBack={handleInAppBack}
            backLabel={matchCenterBackLabel}
            onOpenCatchUp={handleOpenCatchUp}
            onMatchUpdate={(updated) => setSelectedMatch(updated)}
            user={user}
            activeTab={matchCenterTab}
            onTabChange={handleMatchCenterTabChange}
            matchAlertPref={selectedMatchAlertPref}
            onUpdateMatchAlert={handleUpdateMatchAlert}
            alertsLoading={alertsLoading}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                matches={matches}
                news={news}
                user={user}
                setUser={setUser}
                isLoading={matchesLoading && matches.length === 0}
                onSelectMatch={(m) => navigateToMatch(m, 'overview')}
                onOpenCatchUp={handleOpenCatchUp}
                onSelectNews={(n) => handleSelectNewsArticle(n, true)}
                onNavigateTab={navigateToTab}
              />
            )}

            {activeTab === 'matches' && (
              <MatchesView
                matches={matches}
                user={user}
                onSelectMatch={(m) => navigateToMatch(m, 'overview')}
                onOpenCatchUp={handleOpenCatchUp}
                onRefresh={handleRefreshMatches}
                isLoading={matchesLoading}
                filterState={matchesFilterState}
                onFilterStateChange={setMatchesFilterState}
              />
            )}

            {activeTab === 'alerts' && (
              <AlertsView
                user={user}
                setUser={setUser}
                matches={matches}
                onOpenMatchAlerts={(m) => navigateToMatch(m, 'alerts')}
                onUpdateMatchAlert={handleUpdateMatchAlert}
                alertsLoading={alertsLoading}
              />
            )}

            {activeTab === 'news' && (
              <NewsFeedView
                news={news}
                user={user}
                setUser={setUser}
                selectedArticle={selectedNews}
                setSelectedArticle={(article) => handleSelectNewsArticle(article, false)}
              />
            )}

            {activeTab === 'masterclass' && (
              <MasterclassView
                user={user}
                setUser={setUser}
                viewState={masterclassViewState}
                onViewStateChange={handleMasterclassViewChange}
                onBack={handleInAppBack}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                user={user}
                setUser={setUser}
                onOpenAuthModal={handleOpenAuthModal}
                onNavigateTab={navigateToTab}
              />
            )}
          </>
        )}
        </div>
      </main>

      {/* AI Catch-Up Summary Modal */}
      {catchUpMatch && (
        <AICatchUpModal
          isOpen={!!catchUpMatch}
          onClose={() => closeOverlay('catchup')}
          match={catchUpMatch}
          isDark={isDark}
        />
      )}

      {/* Global Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => closeOverlay('search')}
        matches={matches}
        onSelectMatch={(m) => navigateToMatch(m, 'overview', true)}
        isDark={isDark}
      />

      {/* Slide-over Notifications Drawer */}
      <NotificationsDrawer
        isOpen={isNotificationsOpen}
        onClose={() => closeOverlay('notifications')}
        notifications={notifications}
        onClearAll={handleClearNotifications}
        onSelectNotification={handleSelectNotification}
        isDark={isDark}
      />

      {/* Auth & Security Modal */}
      <AuthModal
        screen={authScreen}
        onClose={() => closeOverlay('auth')}
        onNavigate={handleOpenAuthModal}
        isDark={isDark}
      />

      {/* First-Time Onboarding Modal */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        user={user}
        isDark={isDark}
        onComplete={(teams, players) => {
          setUser((prev) => ({
            ...prev,
            favoriteTeams: teams,
            favoritePlayers: players,
            onboardingCompleted: true,
          }));
          setIsOnboardingOpen(false);
          navigateToTab('home');
        }}
      />
      {/* Foreground FCM Message Toast (real incoming messages only) */}
      {foregroundToast && (
        <div
          role="status"
          className={`fixed top-20 right-4 z-50 max-w-sm p-4 rounded-2xl border shadow-2xl space-y-1 cursor-pointer ${
            isDark
              ? 'bg-[#091b2e] border-cyan-500/40 text-white'
              : 'bg-white border-cyan-300 text-slate-900'
          }`}
          onClick={() => {
            setForegroundToast(null);
            handleOpenNotifications();
          }}
        >
          <p className={`text-xs font-extrabold ${isDark ? 'text-cyan-300' : 'text-cyan-800'}`}>
            {foregroundToast.title}
          </p>
          {foregroundToast.body && (
            <p className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {foregroundToast.body}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
