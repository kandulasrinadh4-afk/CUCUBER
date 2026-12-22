import React from 'react';
import { ArrowRight, Calendar, Clock, MapPin } from 'lucide-react';
import { MatchData } from '../../types';
import { TeamLogo } from '../TeamLogo';
import {
  formatMatchCountdown,
  formatMatchDateTime,
  formatMatchMetaLine,
  formatVenueLabel,
} from './matchFormatters';

interface UpcomingMatchCardProps {
  match: MatchData | null;
  isDark: boolean;
  onSelectMatch: (match: MatchData) => void;
  onBrowseMatches: () => void;
}

export const UpcomingMatchCard: React.FC<UpcomingMatchCardProps> = ({
  match,
  isDark,
  onSelectMatch,
  onBrowseMatches,
}) => {
  const dateLabel = match
    ? formatMatchDateTime(match.startTime || match.date)
    : null;
  const countdownLabel = match
    ? formatMatchCountdown(match.startTime || match.date)
    : null;
  const venueLabel = match ? formatVenueLabel(match) : null;

  return (
    <section aria-labelledby="home-upcoming-match-heading" className="flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <Clock
          className={`w-4 h-4 shrink-0 ${
            isDark ? 'text-cyan-400' : 'text-cyan-700'
          }`}
        />
        <h2
          id="home-upcoming-match-heading"
          className="font-display text-xl sm:text-2xl font-bold tracking-tight"
        >
          Upcoming Match
        </h2>
      </div>

      {match ? (
        <div
          className={`flex-1 rounded-2xl border flex flex-col justify-between overflow-hidden transition-colors duration-150 ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-white'
              : 'bg-white border-slate-200 text-slate-900 shadow-xs'
          }`}
        >
          <div>
            {/* Tournament & Format */}
            <div
              className={`px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 text-xs ${
                isDark
                  ? 'border-slate-800/80 bg-slate-950/35 text-slate-300'
                  : 'border-slate-200/80 bg-slate-50/90 text-slate-600'
              }`}
            >
              <span className="font-medium truncate">
                {formatMatchMetaLine(match) || 'Upcoming Fixture'}
              </span>
              {countdownLabel ? (
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                    isDark ? 'text-cyan-400' : 'text-cyan-700'
                  }`}
                >
                  {countdownLabel}
                </span>
              ) : (
                <span
                  className={`font-mono text-[11px] uppercase tracking-wider shrink-0 ${
                    isDark ? 'text-cyan-400' : 'text-cyan-700'
                  }`}
                >
                  Upcoming
                </span>
              )}
            </div>

            {/* Teams & Schedule Details */}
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
              className="p-4 sm:p-5 space-y-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            >
              <div className="space-y-3">
                {/* Team A */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamLogo
                      logo={match.teamA.logo}
                      name={match.teamA.name}
                      shortName={match.teamA.shortName}
                      size="sm"
                    />
                    <span className="text-sm sm:text-base font-bold truncate">
                      {match.teamA.name}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-mono shrink-0 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {match.teamA.shortName}
                  </span>
                </div>

                {/* Team B */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamLogo
                      logo={match.teamB.logo}
                      name={match.teamB.name}
                      shortName={match.teamB.shortName}
                      size="sm"
                    />
                    <span className="text-sm sm:text-base font-bold truncate">
                      {match.teamB.name}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-mono shrink-0 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {match.teamB.shortName}
                  </span>
                </div>
              </div>

              {/* Date, Local Start Time & Venue */}
              <div
                className={`pt-3 border-t flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${
                  isDark
                    ? 'border-slate-800/80 text-slate-300'
                    : 'border-slate-100 text-slate-600'
                }`}
              >
                {dateLabel && (
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <span>{dateLabel}</span>
                  </span>
                )}
                {venueLabel && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 opacity-75 shrink-0" />
                    <span className="truncate">{venueLabel}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Browse Fixtures Action */}
          <div
            className={`px-4 sm:px-5 py-3 border-t ${
              isDark
                ? 'bg-slate-950/45 border-slate-800/80'
                : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={onBrowseMatches}
              className={`w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-slate-700'
                  : 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300'
              }`}
            >
              <span>Browse Fixtures</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`flex-1 p-6 rounded-2xl border flex flex-col items-center justify-center gap-3 text-center text-xs sm:text-sm ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500 shadow-xs'
          }`}
        >
          <span>No upcoming fixture scheduled in the current feed window.</span>
          <button
            type="button"
            onClick={onBrowseMatches}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold"
          >
            Browse Fixtures
          </button>
        </div>
      )}
    </section>
  );
};
