import React, { useMemo } from 'react';
import { MatchData, NewsArticle, UserProfile } from '../types';
import { getCricketDataStatus } from '../services/cricketDataService';
import {
  selectFeaturedLiveMatch,
  selectMajorNewsHighlight,
  selectRecentMatch,
  selectUpcomingMatch,
} from './home/matchSelection';
import { GreetingSection } from './home/GreetingSection';
import { FeaturedLiveCard } from './home/FeaturedLiveCard';
import { RecentMatchCard } from './home/RecentMatchCard';
import { UpcomingMatchCard } from './home/UpcomingMatchCard';
import { NewsHighlightCard } from './home/NewsHighlightCard';
import { HomeSkeletons } from './home/HomeSkeletons';

interface HomeViewProps {
  matches: MatchData[];
  news: NewsArticle[];
  user: UserProfile;
  setUser?: React.Dispatch<React.SetStateAction<UserProfile>>;
  onSelectMatch: (match: MatchData) => void;
  onOpenCatchUp: (match: MatchData) => void;
  onSelectNews: (article: NewsArticle) => void;
  onNavigateTab: (
    tab: 'home' | 'matches' | 'alerts' | 'news' | 'masterclass' | 'profile'
  ) => void;
  isLoading?: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  matches,
  news,
  user,
  onSelectMatch,
  onOpenCatchUp,
  onSelectNews,
  onNavigateTab,
  isLoading = false,
}) => {
  const isDark = user.theme === 'dark';

  const { featuredLiveMatch, recentMatch, upcomingMatch } = useMemo(() => {
    const live = selectFeaturedLiveMatch(matches);
    const excluded = new Set<string>();
    if (live) excluded.add(live.id);

    const recent = selectRecentMatch(matches, excluded);
    if (recent) excluded.add(recent.id);

    const upcoming = selectUpcomingMatch(matches, excluded);

    return {
      featuredLiveMatch: live,
      recentMatch: recent,
      upcomingMatch: upcoming,
    };
  }, [matches]);

  const topNewsHighlight = useMemo(() => selectMajorNewsHighlight(news), [news]);

  const dataStatus = getCricketDataStatus();

  if (isLoading && matches.length === 0) {
    return <HomeSkeletons isDark={isDark} />;
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* SECTION 1 — Personalised Greeting */}
      <GreetingSection userName={user.name} isDark={isDark} />

      {/* SECTION 2 — One Featured Live Match (Highest Priority) */}
      <FeaturedLiveCard
        match={featuredLiveMatch}
        isDark={isDark}
        apiError={dataStatus.lastError}
        onSelectMatch={onSelectMatch}
        onOpenCatchUp={onOpenCatchUp}
        onBrowseMatches={() => onNavigateTab('matches')}
      />

      {/* SECTIONS 3 & 4 — One Recent Match & One Upcoming Match */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-stretch">
        {/* SECTION 3 — One Recent Match */}
        <RecentMatchCard
          match={recentMatch}
          isDark={isDark}
          onSelectMatch={onSelectMatch}
          onOpenCatchUp={onOpenCatchUp}
        />

        {/* SECTION 4 — One Upcoming Match */}
        <UpcomingMatchCard
          match={upcomingMatch}
          isDark={isDark}
          onSelectMatch={onSelectMatch}
          onBrowseMatches={() => onNavigateTab('matches')}
        />
      </div>

      {/* SECTION 5 — One Global Cricket News Highlight */}
      <NewsHighlightCard
        article={topNewsHighlight}
        isDark={isDark}
        newsError={dataStatus.lastNewsError}
        onSelectNews={onSelectNews}
        onOpenNewsFeed={() => onNavigateTab('news')}
      />
    </div>
  );
};
