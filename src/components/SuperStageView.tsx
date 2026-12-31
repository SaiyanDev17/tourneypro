import React, { useState } from 'react';
import { Award, Camera, Crown, GitBranch, RefreshCw, Sparkles } from 'lucide-react';
import type {
  Match,
  SuperStageConfig,
  SuperStageEndMode,
  Tournament,
} from '../types/tournament';
import {
  ballsToOversDisplay,
  computeCricketSuperStandings,
  computeFootballSuperStandings,
  formatMatchResult,
} from '../utils/calculations';

interface Props {
  tournament: Tournament;
  onGenerateSuperStage: (config: Partial<SuperStageConfig>) => void;
  onGenerateKnockoutsFromSuper: () => void;
  onOpenMatch: (match: Match) => void;
}

export const SuperStageView: React.FC<Props> = ({
  tournament,
  onGenerateSuperStage,
  onGenerateKnockoutsFromSuper,
  onOpenMatch,
}) => {
  const defaultTeamCount = Math.min(
    tournament.teams.length,
    tournament.superStageConfig?.teamCount ??
      Math.max(4, Math.min(8, tournament.groupCount * tournament.qualifiersPerGroup))
  );

  const [teamCount, setTeamCount] = useState<number>(defaultTeamCount);
  const [legs, setLegs] = useState<1 | 2>(tournament.superStageConfig?.legs ?? 1);
  const [carryForward, setCarryForward] = useState<boolean>(
    tournament.superStageConfig?.carryForwardPoints ?? false
  );
  const [endMode, setEndMode] = useState<SuperStageEndMode>(
    tournament.superStageConfig?.endMode ?? (defaultTeamCount >= 6 ? 'sf-final' : 'final')
  );

  const superMatches = tournament.matches.filter((m) => m.stage === 'super');
  const completedSuperCount = superMatches.filter((m) => m.status === 'completed').length;
  const groupMatches = tournament.matches.filter((m) => m.stage === 'group');
  const completedGroupCount = groupMatches.filter((m) => m.status === 'completed').length;

  const activeConfig = tournament.superStageConfig;
  const stageLabel = activeConfig?.label || `Super ${teamCount}`;
  const qualifiersCount =
    (activeConfig?.endMode ?? endMode) === 'sf-final'
      ? 4
      : (activeConfig?.endMode ?? endMode) === 'final'
        ? 2
        : 1;

  const champion = tournament.championTeamId
    ? tournament.teams.find((t) => t.id === tournament.championTeamId)
    : undefined;

  const handleGenerate = () => {
    onGenerateSuperStage({
      label: `Super ${teamCount}`,
      teamCount,
      legs,
      carryForwardPoints: carryForward,
      endMode,
    });
  };

  return (
    <div className="space-y-6">
      {champion && activeConfig?.endMode === 'none' && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 p-6 text-center shadow-xl">
          <Crown className="mb-2 h-10 w-10 text-amber-400" />
          <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
            Tournament Champion ({stageLabel})
          </div>
          <div className="mt-1 text-2xl font-extrabold text-white">{champion.name}</div>
        </div>
      )}

      {/* Super Stage Setup / Regenerate Controls */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <h3 className="font-bold text-white">
                {superMatches.length > 0 ? `${stageLabel} Stage` : 'Super Stage Setup (Super 4 / 6 / 8)'}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Group progress: {completedGroupCount}/{groupMatches.length} played
              {superMatches.length > 0 && ` • ${stageLabel}: ${completedSuperCount}/${superMatches.length} played`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
            >
              {superMatches.length > 0 ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Regenerate {`Super ${teamCount}`}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate {`Super ${teamCount}`} from Groups
                </>
              )}
            </button>
            {superMatches.length > 0 && (activeConfig?.endMode ?? endMode) !== 'none' && (
              <button
                onClick={onGenerateKnockoutsFromSuper}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                <GitBranch className="h-4 w-4" />
                {(activeConfig?.endMode ?? endMode) === 'sf-final'
                  ? 'Generate SF + Final'
                  : 'Generate Grand Final'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Super Size
            </label>
            <div className="flex gap-1.5">
              {[4, 6, 8].map((sz) => {
                const disabled = sz > tournament.teams.length;
                return (
                  <button
                    key={sz}
                    type="button"
                    disabled={disabled}
                    onClick={() => setTeamCount(sz)}
                    className={`flex-1 rounded-xl border py-1.5 text-xs font-bold transition ${
                      disabled
                        ? 'cursor-not-allowed border-slate-800/60 bg-slate-950/30 text-slate-600'
                        : teamCount === sz
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    Super {sz}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Round-Robin
            </label>
            <div className="flex gap-1.5">
              {([1, 2] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLegs(l)}
                  className={`flex-1 rounded-xl border py-1.5 text-xs font-bold transition ${
                    legs === l
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {l === 1 ? 'Single' : 'Double'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              After Super Stage
            </label>
            <select
              value={endMode}
              onChange={(e) => setEndMode(e.target.value as SuperStageEndMode)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white outline-none focus:border-amber-500"
            >
              <option value="final">Top 2 → Final</option>
              <option value="sf-final">Top 4 → SF + Final</option>
              <option value="none">Table Winner</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={carryForward}
                onChange={(e) => setCarryForward(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-amber-500"
              />
              Carry forward group H2H points
            </label>
          </div>
        </div>
      </div>

      {/* Super Stage Standings Table */}
      {superMatches.length > 0 && (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-xs font-bold text-amber-400">
                  S
                </span>
                <h3 className="font-bold text-white">{stageLabel} Points Table</h3>
                {activeConfig?.carryForwardPoints && (
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    Group H2H Carried Forward
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-400">
                {(activeConfig?.endMode ?? endMode) === 'sf-final'
                  ? 'Top 4 → Semifinals'
                  : (activeConfig?.endMode ?? endMode) === 'final'
                    ? 'Top 2 → Grand Final'
                    : '#1 Wins Tournament'}
              </span>
            </div>

            {tournament.sport === 'cricket' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-3 py-2.5">Team</th>
                      <th className="px-2.5 py-2.5 text-center">P</th>
                      <th className="px-2.5 py-2.5 text-center">W</th>
                      <th className="px-2.5 py-2.5 text-center">L</th>
                      <th className="px-2.5 py-2.5 text-center">T/D</th>
                      <th className="px-2.5 py-2.5 text-right">For</th>
                      <th className="px-2.5 py-2.5 text-right">Against</th>
                      <th className="px-3 py-2.5 text-right">NRR</th>
                      <th className="px-4 py-2.5 text-right font-bold text-white">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {computeCricketSuperStandings(tournament).map((r, idx) => {
                      const qualifies = idx < qualifiersCount;
                      return (
                        <tr
                          key={r.team.id}
                          className={`transition hover:bg-slate-800/40 ${
                            qualifies ? 'bg-amber-500/[0.05]' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                                qualifies
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'text-slate-500'
                              }`}
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2 font-semibold text-white">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: r.team.color }}
                              />
                              <span>{r.team.name}</span>
                              {qualifies && <Award className="h-3.5 w-3.5 text-amber-400/80" />}
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-center text-slate-300">{r.played}</td>
                          <td className="px-2.5 py-3 text-center font-medium text-emerald-400">
                            {r.won}
                          </td>
                          <td className="px-2.5 py-3 text-center text-rose-400">{r.lost}</td>
                          <td className="px-2.5 py-3 text-center text-slate-400">{r.tied}</td>
                          <td className="px-2.5 py-3 text-right font-mono text-[11px] text-slate-400">
                            {r.runsFor}/{ballsToOversDisplay(r.ballsFaced)}
                          </td>
                          <td className="px-2.5 py-3 text-right font-mono text-[11px] text-slate-400">
                            {r.runsAgainst}/{ballsToOversDisplay(r.ballsBowled)}
                          </td>
                          <td
                            className={`px-3 py-3 text-right font-mono font-semibold ${
                              r.nrr > 0
                                ? 'text-emerald-400'
                                : r.nrr < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {r.nrr > 0 ? `+${r.nrr.toFixed(3)}` : r.nrr.toFixed(3)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-white">{r.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-3 py-2.5">Team</th>
                      <th className="px-2.5 py-2.5 text-center">P</th>
                      <th className="px-2.5 py-2.5 text-center">W</th>
                      <th className="px-2.5 py-2.5 text-center">D</th>
                      <th className="px-2.5 py-2.5 text-center">L</th>
                      <th className="px-2.5 py-2.5 text-center">GF</th>
                      <th className="px-2.5 py-2.5 text-center">GA</th>
                      <th className="px-3 py-2.5 text-right">GD</th>
                      <th className="px-4 py-2.5 text-right font-bold text-white">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {computeFootballSuperStandings(tournament).map((r, idx) => {
                      const qualifies = idx < qualifiersCount;
                      return (
                        <tr
                          key={r.team.id}
                          className={`transition hover:bg-slate-800/40 ${
                            qualifies ? 'bg-amber-500/[0.05]' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                                qualifies
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'text-slate-500'
                              }`}
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2 font-semibold text-white">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: r.team.color }}
                              />
                              <span>{r.team.name}</span>
                              {qualifies && <Award className="h-3.5 w-3.5 text-amber-400/80" />}
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-center text-slate-300">{r.played}</td>
                          <td className="px-2.5 py-3 text-center font-medium text-emerald-400">
                            {r.won}
                          </td>
                          <td className="px-2.5 py-3 text-center text-slate-400">{r.drawn}</td>
                          <td className="px-2.5 py-3 text-center text-rose-400">{r.lost}</td>
                          <td className="px-2.5 py-3 text-center text-slate-300">{r.gf}</td>
                          <td className="px-2.5 py-3 text-center text-slate-400">{r.ga}</td>
                          <td
                            className={`px-3 py-3 text-right font-mono font-semibold ${
                              r.gd > 0
                                ? 'text-emerald-400'
                                : r.gd < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {r.gd > 0 ? `+${r.gd}` : r.gd}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-white">{r.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Super Stage Fixtures Grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {superMatches.map((m) => {
              const home = tournament.teams.find((t) => t.id === m.homeTeamId);
              const away = tournament.teams.find((t) => t.id === m.awayTeamId);
              if (!home || !away) return null;

              let scoreSummary = 'Not played';
              if (m.status === 'completed') {
                if (tournament.sport === 'cricket' && m.cricket) {
                  scoreSummary = `${home.shortName} ${m.cricket.homeInnings.runs}/${m.cricket.homeInnings.wickets} (${m.cricket.homeInnings.overs}) vs ${away.shortName} ${m.cricket.awayInnings.runs}/${m.cricket.awayInnings.wickets} (${m.cricket.awayInnings.overs})`;
                } else if (tournament.sport === 'football' && m.football) {
                  scoreSummary = `${home.shortName} ${m.football.homeGoals} - ${m.football.awayGoals} ${away.shortName}`;
                }
              }

              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 transition hover:border-slate-700"
                >
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                        {m.roundLabel} • #{m.matchNumber}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          m.status === 'completed' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {m.status === 'completed' ? 'Completed' : 'Scheduled'}
                      </span>
                    </div>

                    <div className="my-2 flex items-center justify-between gap-2 text-sm font-bold text-white">
                      <div className="min-w-0">
                        <span
                          className={`flex items-center gap-1.5 truncate ${
                            m.winnerId === home.id
                              ? 'text-emerald-300'
                              : m.status === 'completed' && m.winnerId && m.winnerId !== 'draw'
                                ? 'text-slate-400'
                                : ''
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: home.color }}
                          />
                          <span className="truncate">{home.name}</span>
                        </span>
                        <span className="pl-4 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                          Home
                        </span>
                      </div>

                      <span className="shrink-0 text-xs text-slate-500">vs</span>

                      <div className="min-w-0 text-right">
                        <span
                          className={`flex items-center justify-end gap-1.5 truncate ${
                            m.winnerId === away.id
                              ? 'text-emerald-300'
                              : m.status === 'completed' && m.winnerId && m.winnerId !== 'draw'
                                ? 'text-slate-400'
                                : ''
                          }`}
                        >
                          <span className="truncate">{away.name}</span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: away.color }}
                          />
                        </span>
                        <span className="pr-4 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                          Away
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-400">{scoreSummary}</div>
                    {m.status === 'completed' && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                          🏆 {formatMatchResult(m, tournament.teams, tournament.sport)}
                        </span>
                        {(m.cricket?.motm || m.football?.motm) && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-300 ring-1 ring-amber-500/30">
                            ⭐ MOTM: {m.cricket?.motm || m.football?.motm}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => onOpenMatch(m)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 py-2 text-xs font-bold text-slate-200 transition hover:bg-emerald-500 hover:text-slate-950"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {m.status === 'completed'
                      ? 'Edit Match / Scan Photo'
                      : 'Enter Score / Scan Photo'}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
