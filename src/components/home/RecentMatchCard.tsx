import React from 'react';
import { CheckCircle2, ChevronRight, FileText } from 'lucide-react';
import { MatchData } from '../../types';
import { TeamLogo } from '../TeamLogo';
import { CRICKET_TAP_CLASS } from '../animations';
import {
  formatMatchMetaLine,
  formatRecentOutcome,
  formatScoreDisplay,
  hasScoreValue,
  isGenuinelyCompletedMatch,
} from './matchFormatters';

interface RecentMatchCardProps {
  match: MatchData | null;
  isDark: boolean;
  onSelectMatch: (match: MatchData) => void;
  onOpenCatchUp: (match: MatchData) => void;
}

export const RecentMatchCard: React.FC<RecentMatchCardProps> = ({
  match,
  isDark,
  onSelectMatch,
  onOpenCatchUp,
}) => {
  const teamAHasScore = match ? hasScoreValue(match.teamA.score) : false;
  const teamBHasScore = match ? hasScoreValue(match.teamB.score) : false;
  const teamAScoreLabel = match
    ? formatScoreDisplay(match.teamA.score, match.status, teamBHasScore)
    : '—';
  const teamBScoreLabel = match
    ? formatScoreDisplay(match.teamB.score, match.status, teamAHasScore)
    : '—';

  const normalizedWinner = match?.winner?.trim().toLowerCase() || '';
  const isTeamAWinner = Boolean(
    normalizedWinner &&
      (match?.teamA.name.trim().toLowerCase() === normalizedWinner ||
        match?.teamA.shortName.trim().toLowerCase() === normalizedWinner)
  );
  const isTeamBWinner = Boolean(
    normalizedWinner &&
      (match?.teamB.name.trim().toLowerCase() === normalizedWinner ||
        match?.teamB.shortName.trim().toLowerCase() === normalizedWinner)
  );

  const hasValidResult = match ? isGenuinelyCompletedMatch(match) : false;

  return (
    <section aria-labelledby="home-recent-match-heading" className="flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <CheckCircle2
          className={`w-4 h-4 shrink-0 ${
            isDark ? 'text-emerald-400' : 'text-emerald-600'
          }`}
        />
        <h2
          id="home-recent-match-heading"
          className="font-display text-xl sm:text-2xl font-bold tracking-tight"
        >
          Recent Result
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
              <span className="font-medium truncate min-w-0">
                {formatMatchMetaLine(match) || 'Completed Match'}
              </span>
              <span
                className={`font-mono text-[11px] uppercase tracking-wider shrink-0 ${
                  hasValidResult
                    ? isDark
                      ? 'text-emerald-400'
                      : 'text-emerald-700'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-600'
                }`}
              >
                {hasValidResult ? 'Result' : 'Unavailable'}
              </span>
            </div>

            {/* Teams, Logos, Scores & Overs */}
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
                    <span
                      className={`text-sm sm:text-base truncate ${
                        isTeamAWinner
                          ? 'font-extrabold'
                          : isTeamBWinner
                          ? isDark
                            ? 'font-semibold text-slate-300'
                            : 'font-semibold text-slate-600'
                          : 'font-bold'
                      }`}
                    >
                      {match.teamA.name}
                    </span>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums flex flex-col sm:flex-row sm:items-baseline sm:justify-end sm:gap-1.5">
                    <span
                      className={
                        teamAHasScore
                          ? 'text-base sm:text-lg font-bold leading-tight'
                          : `text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`
                      }
                    >
                      {teamAScoreLabel}
                    </span>
                    {teamAHasScore && match.teamA.overs && (
                      <span
                        className={`text-[11px] sm:text-xs leading-tight ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        ({match.teamA.overs} ov)
                      </span>
                    )}
                  </div>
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
                    <span
                      className={`text-sm sm:text-base truncate ${
                        isTeamBWinner
                          ? 'font-extrabold'
                          : isTeamAWinner
                          ? isDark
                            ? 'font-semibold text-slate-300'
                            : 'font-semibold text-slate-600'
                          : 'font-bold'
                      }`}
                    >
                      {match.teamB.name}
                    </span>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums flex flex-col sm:flex-row sm:items-baseline sm:justify-end sm:gap-1.5">
                    <span
                      className={
                        teamBHasScore
                          ? 'text-base sm:text-lg font-bold leading-tight'
                          : `text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`
                      }
                    >
                      {teamBScoreLabel}
                    </span>
                    {teamBHasScore && match.teamB.overs && (
                      <span
                        className={`text-[11px] sm:text-xs leading-tight ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        ({match.teamB.overs} ov)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Winning Team & Margin */}
              <div
                className={`pt-3 border-t text-xs sm:text-sm font-semibold leading-snug ${
                  hasValidResult
                    ? isDark
                      ? 'border-slate-800/80 text-emerald-300'
                      : 'border-slate-100 text-emerald-800'
                    : isDark
                    ? 'border-slate-800/80 text-slate-400'
                    : 'border-slate-100 text-slate-600'
                }`}
              >
                {formatRecentOutcome(match)}
              </div>
            </div>
          </div>

          {/* Match Brief + Match Center Actions */}
          <div
            className={`px-4 sm:px-5 py-3 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
              isDark
                ? 'bg-slate-950/45 border-slate-800/80'
                : 'bg-slate-50/90 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenCatchUp(match)}
              className={`${CRICKET_TAP_CLASS} min-h-[42px] sm:flex-1 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                isDark
                  ? 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-slate-700'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span>Match Brief</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMatch(match)}
              className={`${CRICKET_TAP_CLASS} min-h-[42px] sm:flex-1 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`}
            >
              <span>Match Center</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`flex-1 p-6 rounded-2xl border flex items-center justify-center text-center text-xs sm:text-sm ${
            isDark
              ? 'bg-[#091b2e] border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500 shadow-xs'
          }`}
        >
          No recent completed match result is currently available.
        </div>
      )}
    </section>
  );
};

