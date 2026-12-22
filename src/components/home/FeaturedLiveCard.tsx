import React from 'react';
import {
  ArrowRight,
  ChevronRight,
  FileText,
  MapPin,
  Radio,
} from 'lucide-react';
import { MatchData } from '../../types';
import { TeamLogo } from '../TeamLogo';
import {
  formatMatchMetaLine,
  formatVenueLabel,
  hasScoreValue,
} from './matchFormatters';
import stadiumSpotlightImg from '../../assets/images/cricket_stadium_spotlight_1797225723089.jpg';
import {
  MatchEventCelebration,
  useCricketEventTrigger,
  CRICKET_TAP_CLASS,
} from '../animations';

interface FeaturedLiveCardProps {
  match: MatchData | null;
  isDark: boolean;
  apiError?: string | null;
  onSelectMatch: (match: MatchData) => void;
  onOpenCatchUp: (match: MatchData) => void;
  onBrowseMatches: () => void;
}

export const FeaturedLiveCard: React.FC<FeaturedLiveCardProps> = ({
  match,
  isDark,
  apiError,
  onSelectMatch,
  onOpenCatchUp,
  onBrowseMatches,
}) => {
  const { activeEvent: cricketEvent, clearEvent: clearCricketEvent } =
    useCricketEventTrigger(match);

  if (!match) {
    return (
      <section aria-label="Featured Live Match">
        <div
          className={`rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-white'
              : 'bg-white border-slate-200 text-slate-900 shadow-xs'
          }`}
        >
          <div className="lg:col-span-5 relative min-h-[160px] sm:min-h-[190px]">
            <img
              src={stadiumSpotlightImg}
              alt="Cricket stadium floodlights"
              className="absolute inset-0 w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#051424]/85 via-[#051424]/45 to-transparent"
            />
          </div>

          <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Live Coverage Standby</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                No Live Match Currently in Play
              </h2>
              <p
                className={`text-xs sm:text-sm leading-relaxed max-w-xl ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {apiError
                  ? `Live feed status: ${apiError}. Existing schedule and recent results remain available.`
                  : 'International, franchise league, and domestic live coverage will appear here automatically as soon as play begins.'}
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={onBrowseMatches}
                className={`${CRICKET_TAP_CLASS} min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
              >
                <span>Browse Fixtures</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const metaLine = formatMatchMetaLine(match);
  const venueLabel = formatVenueLabel(match);
  const isInterrupted = match.status === 'INTERRUPTED';

  return (
    <section aria-label="Featured Live Match">
      <div
        className={`relative rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch ${
          isDark
            ? 'bg-[#091b2e] border-slate-800 text-white'
            : 'bg-white border-slate-200 text-slate-900 shadow-xs'
        }`}
      >
        <MatchEventCelebration
          event={cricketEvent}
          isDark={isDark}
          placement="card"
          onComplete={clearCricketEvent}
        />
        {/* MAIN LIVE BROADCAST SCOREBOARD (8 COLS ON DESKTOP) */}
        <div className="lg:col-span-8 flex flex-col justify-between">
          {/* Header Metadata Bar */}
          <div
            className={`px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
              isDark
                ? 'border-slate-800/90 bg-slate-950/35'
                : 'border-slate-200/80 bg-slate-50/90'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isInterrupted ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 shrink-0">
                  <span
                    className="w-2 h-2 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                  Interrupted
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 shrink-0">
                  <span
                    className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"
                    aria-hidden="true"
                  />
                  Live
                </span>
              )}

              {metaLine && (
                <>
                  <span
                    aria-hidden="true"
                    className={isDark ? 'text-slate-600' : 'text-slate-400'}
                  >
                    ·
                  </span>
                  <span
                    className={`text-xs font-medium truncate ${
                      isDark ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {metaLine}
                  </span>
                </>
              )}
            </div>

            {venueLabel && (
              <div
                className={`flex items-center gap-1 text-xs truncate max-w-full sm:max-w-[260px] ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span className="truncate">{venueLabel}</span>
              </div>
            )}
          </div>

          {/* Live Scoreboard Body */}
          <div
            onClick={() => onSelectMatch(match)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectMatch(match);
              }
            }}
            className="p-4 sm:p-6 cursor-pointer space-y-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <div className="space-y-4">
              {/* Team A */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamLogo
                    logo={match.teamA.logo}
                    name={match.teamA.name}
                    shortName={match.teamA.shortName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-base sm:text-xl font-bold tracking-tight truncate">
                        {match.teamA.name}
                      </span>
                      <span
                        className={`text-xs font-mono ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {match.teamA.shortName}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {hasScoreValue(match.teamA.score) ? (
                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-end sm:gap-2">
                      <span className="text-xl sm:text-3xl font-mono font-bold tabular-nums tracking-tight leading-tight">
                        {match.teamA.score}
                      </span>
                      {match.teamA.overs && (
                        <span
                          className={`text-[11px] sm:text-sm font-mono tabular-nums ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          ({match.teamA.overs} ov)
                        </span>
                      )}
                    </div>
                  ) : (
                    <span
                      className={`text-xs font-mono ${
                        isDark ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Yet to bat
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`h-px w-full ${
                  isDark ? 'bg-slate-800/80' : 'bg-slate-100'
                }`}
              />

              {/* Team B */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamLogo
                    logo={match.teamB.logo}
                    name={match.teamB.name}
                    shortName={match.teamB.shortName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-base sm:text-xl font-bold tracking-tight truncate">
                        {match.teamB.name}
                      </span>
                      <span
                        className={`text-xs font-mono ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {match.teamB.shortName}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {hasScoreValue(match.teamB.score) ? (
                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-end sm:gap-2">
                      <span className="text-xl sm:text-3xl font-mono font-bold tabular-nums tracking-tight leading-tight">
                        {match.teamB.score}
                      </span>
                      {match.teamB.overs && (
                        <span
                          className={`text-[11px] sm:text-sm font-mono tabular-nums ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          ({match.teamB.overs} ov)
                        </span>
                      )}
                    </div>
                  ) : (
                    <span
                      className={`text-xs font-mono ${
                        isDark ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Yet to bat
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Situation & Real Telemetry Strip */}
            {(match.statusText ||
              typeof match.crr === 'number' ||
              typeof match.rrr === 'number' ||
              typeof match.target === 'number' ||
              (match.recentBalls && match.recentBalls.length > 0)) && (
              <div
                className={`rounded-xl px-4 py-3 border space-y-2.5 ${
                  isDark
                    ? 'bg-slate-950/50 border-slate-800/90'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {match.statusText && (
                    <p
                      className={`text-xs sm:text-sm font-semibold ${
                        isInterrupted
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-800'
                          : isDark
                          ? 'text-cyan-300'
                          : 'text-cyan-800'
                      }`}
                    >
                      {match.statusText}
                    </p>
                  )}

                  <div
                    className={`flex items-center gap-3.5 text-xs font-mono tabular-nums shrink-0 ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    {typeof match.crr === 'number' && (
                      <span>
                        <span className="opacity-65 mr-1">CRR</span>
                        <strong>{match.crr}</strong>
                      </span>
                    )}
                    {typeof match.rrr === 'number' && (
                      <span>
                        <span className="opacity-65 mr-1">RRR</span>
                        <strong>{match.rrr}</strong>
                      </span>
                    )}
                    {typeof match.target === 'number' && (
                      <span>
                        <span className="opacity-65 mr-1">Target</span>
                        <strong>{match.target}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {match.recentBalls && match.recentBalls.length > 0 && (
                  <div
                    className={`flex items-center gap-1.5 flex-wrap pt-2 border-t ${
                      isDark ? 'border-slate-800' : 'border-slate-200/80'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-mono mr-1 ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Recent balls
                    </span>
                    {match.recentBalls.slice(-8).map((ball, i) => {
                      const normalized = ball.trim().toUpperCase();
                      const isWicket = normalized === 'W';
                      const isFour = normalized === '4';
                      const isSix = normalized === '6';
                      return (
                        <span
                          key={`${ball}-${i}`}
                          className={`w-6 h-6 rounded-md text-[11px] font-mono font-bold tabular-nums inline-flex items-center justify-center ${
                            isWicket
                              ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/40'
                              : isSix
                              ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border border-cyan-500/40'
                              : isFour
                              ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40'
                              : isDark
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-white text-slate-700 border border-slate-200'
                          }`}
                        >
                          {ball}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div
            className={`px-4 sm:px-6 py-3.5 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 ${
              isDark
                ? 'bg-slate-950/45 border-slate-800/80'
                : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenCatchUp(match)}
              className={`${CRICKET_TAP_CLASS} min-h-[44px] sm:flex-1 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-slate-700'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              <FileText className="w-4 h-4 text-cyan-500 shrink-0" />
              <span>Match Brief</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMatch(match)}
              className={`${CRICKET_TAP_CLASS} min-h-[44px] sm:flex-[1.3] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
            >
              <span>Open Match Center</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>

        {/* RIGHT: LIVE STADIUM BROADCAST CONTEXT PANEL (4 COLS ON DESKTOP) */}
        <div
          className={`lg:col-span-4 relative min-h-[160px] lg:min-h-full border-t lg:border-t-0 lg:border-l flex flex-col justify-end ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <img
            src={stadiumSpotlightImg}
            alt="Live international cricket stadium"
            className="absolute inset-0 w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#040f1c] via-[#051424]/75 to-[#051424]/35"
          />

          <div className="relative z-10 p-5 sm:p-6 space-y-2.5 text-white">
            <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              {match.category || 'Featured'} Broadcast
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
              {match.teamA.shortName} vs {match.teamB.shortName}
            </h2>
            {(match.toss || match.currentInnings?.teamName) && (
              <p className="text-xs text-slate-200/90 leading-relaxed">
                {match.toss || `Active innings: ${match.currentInnings.teamName}`}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
