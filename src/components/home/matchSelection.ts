import { MatchData, NewsArticle } from '../../types';
import { isGenuinelyCompletedMatch } from './matchFormatters';

function parseTimestamp(raw?: string | null): number | null {
  if (!raw) return null;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? null : t;
}

export function getMatchTierPriority(match: MatchData): number {
  const mt = (match.matchType || '').toUpperCase();
  const tourney = (match.tournament || '').toLowerCase();

  if (match.category === 'International') return 3;
  if (
    mt === 'TEST' ||
    mt === 'ODI' ||
    mt === 'T20I' ||
    tourney.includes('icc') ||
    tourney.includes('world cup') ||
    tourney.includes('champions trophy') ||
    tourney.includes('ashes') ||
    tourney.includes('world test') ||
    tourney.includes('international')
  ) {
    return 3;
  }

  if (
    match.category === 'Franchise' ||
    tourney.includes('ipl') ||
    tourney.includes('premier league') ||
    tourney.includes('bbl') ||
    tourney.includes('big bash') ||
    tourney.includes('psl') ||
    tourney.includes('sa20') ||
    tourney.includes('cpl') ||
    tourney.includes('ilt20') ||
    tourney.includes('mlc') ||
    tourney.includes('hundred') ||
    tourney.includes('wpl') ||
    tourney.includes('bpl') ||
    tourney.includes('blast')
  ) {
    return 2;
  }

  return 1;
}

function getFormatWeight(match: MatchData): number {
  const mt = (match.matchType || '').toUpperCase();
  const tourney = (match.tournament || '').toLowerCase();
  let weight = 0;

  if (
    tourney.includes('world cup') ||
    tourney.includes('champions trophy') ||
    tourney.includes('wtc') ||
    tourney.includes('ashes') ||
    tourney.includes('icc')
  ) {
    weight += 4;
  }

  if (mt.includes('TEST')) weight += 3;
  else if (mt.includes('ODI')) weight += 2;
  else if (mt.includes('T20I')) weight += 2;
  else if (mt.includes('T20')) weight += 1;

  return weight;
}

export function selectFeaturedLiveMatch(matches: MatchData[]): MatchData | null {
  const liveCandidates = matches.filter(
    (m) => m.status === 'LIVE' || m.status === 'INTERRUPTED'
  );
  if (liveCandidates.length === 0) return null;

  return [...liveCandidates].sort((a, b) => {
    const tierDiff = getMatchTierPriority(b) - getMatchTierPriority(a);
    if (tierDiff !== 0) return tierDiff;

    // Prefer actively in-play LIVE matches over INTERRUPTED
    const activeA = a.status === 'LIVE' ? 1 : 0;
    const activeB = b.status === 'LIVE' ? 1 : 0;
    if (activeB !== activeA) return activeB - activeA;

    const formatDiff = getFormatWeight(b) - getFormatWeight(a);
    if (formatDiff !== 0) return formatDiff;

    const timeA = parseTimestamp(a.startTime || a.date) ?? 0;
    const timeB = parseTimestamp(b.startTime || b.date) ?? 0;
    return timeB - timeA;
  })[0];
}

export function selectRecentMatch(
  matches: MatchData[],
  excludedIds: Set<string>
): MatchData | null {
  const candidates = matches.filter(
    (m) => !excludedIds.has(m.id) && isGenuinelyCompletedMatch(m)
  );
  if (candidates.length === 0) return null;

  return [...candidates].sort((a, b) => {
    const tierDiff = getMatchTierPriority(b) - getMatchTierPriority(a);
    if (tierDiff !== 0) return tierDiff;

    const timeA = parseTimestamp(a.startTime || a.date) ?? 0;
    const timeB = parseTimestamp(b.startTime || b.date) ?? 0;
    if (timeB !== timeA) return timeB - timeA;

    return getFormatWeight(b) - getFormatWeight(a);
  })[0];
}

export function selectUpcomingMatch(
  matches: MatchData[],
  excludedIds: Set<string>
): MatchData | null {
  const candidates = matches.filter(
    (m) => m.status === 'UPCOMING' && !excludedIds.has(m.id)
  );
  if (candidates.length === 0) return null;

  const now = Date.now();

  return [...candidates].sort((a, b) => {
    const tierDiff = getMatchTierPriority(b) - getMatchTierPriority(a);
    if (tierDiff !== 0) return tierDiff;

    const timeA = parseTimestamp(a.startTime || a.date);
    const timeB = parseTimestamp(b.startTime || b.date);

    // Prefer genuine future fixtures if one is slightly past-due
    const isFutureA = timeA !== null ? timeA >= now - 15 * 60 * 1000 : true;
    const isFutureB = timeB !== null ? timeB >= now - 15 * 60 * 1000 : true;
    if (isFutureA !== isFutureB) return isFutureB ? 1 : -1;

    if (timeA !== null && timeB !== null && timeA !== timeB) {
      return timeA - timeB;
    }

    return getFormatWeight(b) - getFormatWeight(a);
  })[0];
}

export function selectMajorNewsHighlight(news: NewsArticle[]): NewsArticle | null {
  if (!news || news.length === 0) return null;

  const now = Date.now();
  const internationalKeywords = [
    'icc',
    'world cup',
    'champions trophy',
    'ashes',
    'wtc',
    'world test',
    'test',
    'odi',
    't20i',
    'india',
    'australia',
    'england',
    'south africa',
    'new zealand',
    'pakistan',
    'sri lanka',
    'west indies',
    'bangladesh',
    'afghanistan',
    'bcci',
    'ecb',
    'cricket australia',
  ];

  const scored = news.map((article, index) => {
    const text = `${article.title} ${article.summary} ${(article.tags || []).join(' ')}`.toLowerCase();
    let score = 0;

    if (article.category === 'Breaking News') score += 5;
    else if (article.category === 'Tournaments') score += 4;
    else if (article.category === 'Matches' || article.category === 'Teams') score += 3;

    let intlHits = 0;
    for (const kw of internationalKeywords) {
      if (text.includes(kw)) intlHits += 1;
    }
    score += Math.min(6, intlHits * 2);

    if (article.imageUrl && article.imageUrl.trim() !== '') {
      score += 2;
    }

    // Recency boost
    const pubTime = parseTimestamp(article.publishedTime);
    if (pubTime !== null) {
      const ageHours = Math.max(0, (now - pubTime) / (1000 * 60 * 60));
      if (ageHours <= 12) score += 5;
      else if (ageHours <= 24) score += 3;
      else if (ageHours <= 48) score += 1;
      else if (ageHours > 96) score -= 3;
    }

    return { article, score, pubTime: pubTime ?? 0, index };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.pubTime !== a.pubTime) return b.pubTime - a.pubTime;
    return a.index - b.index;
  });

  return scored[0]?.article || news[0];
}
