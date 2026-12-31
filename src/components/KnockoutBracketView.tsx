import React from 'react';
import { Crown, GitBranch, Play, RefreshCw } from 'lucide-react';
import type { Match, Team, Tournament } from '../types/tournament';
import { formatMatchResult } from '../utils/calculations';

interface Props {
  tournament: Tournament;
  onGenerateKnockouts: () => void;
  onOpenMatch: (match: Match) => void;
}

export const KnockoutBracketView: React.FC<Props> = ({
  tournament,
  onGenerateKnockouts,
  onOpenMatch,
}) => {
  const teamMap = new Map<string, Team>(tournament.teams.map((t) => [t.id, t]));
  const koMatches = tournament.matches.filter((m) => m.stage !== 'group' && m.stage !== 'super');
  const qfs = koMatches.filter((m) => m.stage === 'qf');
  const sfs = koMatches.filter((m) => m.stage === 'sf');
  const finals = koMatches.filter((m) => m.stage === 'final');

  const groupMatches = tournament.matches.filter((m) => m.stage === 'group');
  const completedGroupCount = groupMatches.filter((m) => m.status === 'completed').length;
  const superMatches = tournament.matches.filter((m) => m.stage === 'super');
  const completedSuperCount = superMatches.filter((m) => m.status === 'completed').length;
  const champion = tournament.championTeamId ? teamMap.get(tournament.championTeamId) : undefined;

  const renderMatchCard = (m: Match) => {
    const home = m.homeTeamId ? teamMap.get(m.homeTeamId) : undefined;
    const away = m.awayTeamId ? teamMap.get(m.awayTeamId) : undefined;
    const ready = Boolean(home && away);

    let homeScore = '';
    let awayScore = '';
    if (m.status === 'completed') {
      if (tournament.sport === 'cricket' && m.cricket) {
        if (m.cricket.isTest) {
          const h2 = m.cricket.homeSecondInnings;
          const a2 = m.cricket.awaySecondInnings;
          const h2Text = h2 && (h2.runs > 0 || h2.wickets > 0 || h2.overs > 0) ? ` & ${h2.runs}/${h2.wickets}` : '';
          const a2Text = a2 && (a2.runs > 0 || a2.wickets > 0 || a2.overs > 0) ? ` & ${a2.runs}/${a2.wickets}` : '';
          homeScore = `${m.cricket.homeInnings.runs}/${m.cricket.homeInnings.wickets}${h2Text}`;
          awayScore = `${m.cricket.awayInnings.runs}/${m.cricket.awayInnings.wickets}${a2Text}`;
        } else {
          homeScore = `${m.cricket.homeInnings.runs}/${m.cricket.homeInnings.wickets} (${m.cricket.homeInnings.overs})`;
          awayScore = `${m.cricket.awayInnings.runs}/${m.cricket.awayInnings.wickets} (${m.cricket.awayInnings.overs})`;
        }
      } else if (tournament.sport === 'football' && m.football) {
        homeScore = String(m.football.homeGoals);
        awayScore = String(m.football.awayGoals);
        if (
          m.football.homeGoals === m.football.awayGoals &&
          m.football.penaltiesHome !== undefined &&
          m.football.penaltiesAway !== undefined
        ) {
          homeScore += ` (${m.football.penaltiesHome}p)`;
          awayScore += ` (${m.football.penaltiesAway}p)`;
        }
      }
    }

    return (
      <div
        key={m.id}
        className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-md transition hover:border-slate-700"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              {m.roundLabel}
            </span>
            {m.formatLabel && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                  m.cricket?.isTest
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {m.formatLabel}
              </span>
            )}
          </div>
          {ready && (
            <button
              onClick={() => onOpenMatch(m)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-emerald-500 hover:text-slate-950"
            >
              <Play className="h-3 w-3" />
              {m.status === 'completed' ? 'Edit' : 'Enter Score'}
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <div
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
              m.winnerId && home && m.winnerId === home.id
                ? 'bg-emerald-500/15 font-bold text-white ring-1 ring-emerald-500/40'
                : 'bg-slate-950/70 text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: home?.color || '#475569' }}
              />
              <span>{home ? home.name : 'TBD'}</span>
            </div>
            <span className="font-mono text-xs">{homeScore}</span>
          </div>

          <div
            className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
              m.winnerId && away && m.winnerId === away.id
                ? 'bg-emerald-500/15 font-bold text-white ring-1 ring-emerald-500/40'
                : 'bg-slate-950/70 text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: away?.color || '#475569' }}
              />
              <span>{away ? away.name : 'TBD'}</span>
            </div>
            <span className="font-mono text-xs">{awayScore}</span>
          </div>
        </div>

        {m.status === 'completed' && (
          <div className="mt-2.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-center text-[11px] font-bold text-emerald-300">
            🏆 {formatMatchResult(m, tournament.teams, tournament.sport)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {champion && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 p-6 text-center shadow-xl">
          <Crown className="mb-2 h-10 w-10 text-amber-400" />
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
            Tournament Champion
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{champion.name}</div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 px-5 py-4">
        <div>
          <h3 className="font-bold text-white">Knockout Stage</h3>
          <p className="text-xs text-slate-400">
            {tournament.postGroupMode === 'super' && superMatches.length > 0
              ? `${tournament.superStageConfig?.label || 'Super Stage'} progress: ${completedSuperCount} / ${superMatches.length} matches completed`
              : `Group progress: ${completedGroupCount} / ${groupMatches.length} matches completed`}
          </p>
        </div>
        <button
          onClick={onGenerateKnockouts}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
        >
          {koMatches.length > 0 ? (
            <>
              <RefreshCw className="h-4 w-4" />
              Regenerate Bracket from Standings
            </>
          ) : (
            <>
              <GitBranch className="h-4 w-4" />
              Generate Knockouts from Group Tables
            </>
          )}
        </button>
      </div>

      {koMatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center">
          <GitBranch className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">
            Knockout bracket not generated yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Finish your group stage matches (or click &quot;Generate Knockouts&quot; anytime) to seed
            Quarterfinals, Semifinals, and Final automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {qfs.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Quarterfinals
              </div>
              {qfs.map(renderMatchCard)}
            </div>
          )}

          {sfs.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Semifinals
              </div>
              {sfs.map(renderMatchCard)}
            </div>
          )}

          {finals.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Grand Final
              </div>
              {finals.map(renderMatchCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
