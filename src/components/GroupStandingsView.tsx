import React from 'react';
import { Award, Crown, Swords } from 'lucide-react';
import type { Tournament } from '../types/tournament';
import {
  ballsToOversDisplay,
  computeBilateralSummary,
  computeCricketGroupStandings,
  computeFootballGroupStandings,
  GROUP_LABELS,
} from '../utils/calculations';

interface Props {
  tournament: Tournament;
}

export const GroupStandingsView: React.FC<Props> = ({ tournament }) => {
  const isBilateral = tournament.format === 'bilateral';
  const isSingleTable = tournament.groupCount === 1;
  const groups = Array.from({ length: tournament.groupCount }, (_, i) => i);
  const bilateralSummary = isBilateral ? computeBilateralSummary(tournament) : null;

  const qualificationBadge = isBilateral
    ? null
    : isSingleTable
      ? tournament.qualifiersPerGroup === 4
        ? 'Top 4 → Semifinals'
        : 'Top 2 → Final'
      : `Top ${tournament.qualifiersPerGroup} qualify`;

  return (
    <div className="space-y-6">
      {bilateralSummary && (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 p-5 shadow-xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <Swords className="h-4 w-4" />
              Bilateral Series Scoreboard
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                bilateralSummary.isDecided && bilateralSummary.leaderTeamId
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {bilateralSummary.isDecided && bilateralSummary.leaderTeamId && (
                <Crown className="h-3.5 w-3.5" />
              )}
              {bilateralSummary.statusText}
            </span>
          </div>

          <div className="grid grid-cols-3 items-center gap-4 rounded-xl border border-slate-800/80 bg-slate-950/70 px-4 py-5 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <span
                className="h-4 w-4 rounded-full ring-2 ring-white/10"
                style={{ backgroundColor: bilateralSummary.teamA.color }}
              />
              <div className="text-base font-extrabold text-white sm:text-lg">
                {bilateralSummary.teamA.name}
              </div>
              <div className="font-mono text-3xl font-black text-emerald-400 sm:text-4xl">
                {bilateralSummary.teamAWins}
              </div>
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                VS
              </span>
              <span className="text-xs font-semibold text-slate-400">
                {bilateralSummary.completedMatches} / {bilateralSummary.totalMatches} played
              </span>
              {bilateralSummary.draws > 0 && (
                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                  {bilateralSummary.draws} {tournament.sport === 'cricket' ? 'Drawn/Tied' : 'Drawn'}
                </span>
              )}
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <span
                className="h-4 w-4 rounded-full ring-2 ring-white/10"
                style={{ backgroundColor: bilateralSummary.teamB.color }}
              />
              <div className="text-base font-extrabold text-white sm:text-lg">
                {bilateralSummary.teamB.name}
              </div>
              <div className="font-mono text-3xl font-black text-sky-400 sm:text-4xl">
                {bilateralSummary.teamBWins}
              </div>
            </div>
          </div>

          {bilateralSummary.formatBreakdown.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {bilateralSummary.formatBreakdown.map((fb) => (
                <div
                  key={fb.label}
                  className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs"
                >
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      fb.label === 'TEST'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {fb.label}
                  </span>
                  <span className="font-mono font-bold text-white">
                    {bilateralSummary.teamA.shortName} {fb.teamAWins}–{fb.teamBWins}{' '}
                    {bilateralSummary.teamB.shortName}
                  </span>
                  {fb.draws > 0 && (
                    <span className="text-[11px] text-slate-400">({fb.draws}D)</span>
                  )}
                  <span className="text-[11px] text-slate-500">
                    {fb.completed}/{fb.total}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={`grid grid-cols-1 gap-6 ${isSingleTable ? '' : 'xl:grid-cols-2'}`}>
      {groups.map((g) => {
        const tableTitle = isBilateral
          ? 'Series Standings'
          : isSingleTable
            ? 'Points Table'
            : `Group ${GROUP_LABELS[g]}`;
        const badgeIconText = isSingleTable ? '★' : GROUP_LABELS[g];

        if (tournament.sport === 'cricket') {
          const rows = computeCricketGroupStandings(tournament, g);
          return (
            <div
              key={g}
              className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-bold text-emerald-400">
                    {badgeIconText}
                  </span>
                  <h3 className="font-bold text-white">{tableTitle}</h3>
                </div>
                {qualificationBadge && (
                  <span className="text-xs text-slate-400">{qualificationBadge}</span>
                )}
              </div>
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
                    {rows.map((r, idx) => {
                      const qualifies = !isBilateral && idx < tournament.qualifiersPerGroup;
                      return (
                        <tr
                          key={r.team.id}
                          className={`transition hover:bg-slate-800/40 ${
                            qualifies ? 'bg-emerald-500/[0.04]' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                                qualifies
                                  ? 'bg-emerald-500/20 text-emerald-400'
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
                              {qualifies && (
                                <Award className="h-3.5 w-3.5 text-emerald-400/80" />
                              )}
                            </div>
                          </td>
                          <td className="px-2.5 py-3 text-center text-slate-300">{r.played}</td>
                          <td className="px-2.5 py-3 text-center text-emerald-400 font-medium">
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
            </div>
          );
        }

        const rows = computeFootballGroupStandings(tournament, g);
        return (
          <div
            key={g}
            className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-400">
                  {badgeIconText}
                </span>
                <h3 className="font-bold text-white">{tableTitle}</h3>
              </div>
              {qualificationBadge && (
                <span className="text-xs text-slate-400">{qualificationBadge}</span>
              )}
            </div>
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
                  {rows.map((r, idx) => {
                    const qualifies = !isBilateral && idx < tournament.qualifiersPerGroup;
                    return (
                      <tr
                        key={r.team.id}
                        className={`transition hover:bg-slate-800/40 ${
                          qualifies ? 'bg-sky-500/[0.04]' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                              qualifies ? 'bg-sky-500/20 text-sky-400' : 'text-slate-500'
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
                            {qualifies && <Award className="h-3.5 w-3.5 text-sky-400/80" />}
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
          </div>
        );
      })}
      </div>
    </div>
  );
};
