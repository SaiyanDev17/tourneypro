import React, { useMemo, useState } from 'react';
import { Award, Medal, Search, Shield, Star, Zap } from 'lucide-react';
import type { Tournament } from '../types/tournament';
import {
  computeCricketPlayerRankings,
  computeFootballPlayerRankings,
} from '../utils/calculations';

interface Props {
  tournament: Tournament;
}

export const PlayerRankingsView: React.FC<Props> = ({ tournament }) => {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [cricketTab, setCricketTab] = useState<'mvp' | 'batting' | 'bowling'>('mvp');
  const [footballTab, setFootballTab] = useState<'mvp' | 'scorers' | 'assists' | 'keepers'>('mvp');

  const cricketPlayers = useMemo(
    () => (tournament.sport === 'cricket' ? computeCricketPlayerRankings(tournament) : []),
    [tournament]
  );

  const footballPlayers = useMemo(
    () => (tournament.sport === 'football' ? computeFootballPlayerRankings(tournament) : []),
    [tournament]
  );

  if (tournament.sport === 'cricket') {
    const filtered = cricketPlayers
      .filter((p) => (teamFilter === 'all' ? true : p.teamId === teamFilter))
      .filter((p) => p.playerName.toLowerCase().includes(search.toLowerCase()));

    const sorted = [...filtered].sort((a, b) => {
      if (cricketTab === 'batting') return b.runs - a.runs || (b.battingAvg || 0) - (a.battingAvg || 0);
      if (cricketTab === 'bowling') return b.wickets - a.wickets || a.economy - b.economy;
      return b.mvpScore - a.mvpScore;
    });

    const displayList =
      cricketTab === 'batting'
        ? sorted.filter((p) => p.innings > 0)
        : cricketTab === 'bowling'
          ? sorted.filter((p) => p.bowlingInnings > 0)
          : sorted;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'mvp', label: 'Overall MVP Rankings', icon: Star },
              { id: 'batting', label: 'Batting (Runs & Avg)', icon: Zap },
              { id: 'bowling', label: 'Bowling (Wkts & Eco)', icon: Award },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setCricketTab(t.id as typeof cricketTab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    cricketTab === t.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="rounded-xl border border-slate-800 bg-slate-900 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-emerald-500"
              />
            </div>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none"
            >
              <option value="all">All Teams</option>
              {tournament.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {displayList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center text-sm text-slate-400">
            No player performances recorded yet. Open any match and scan a Cricket 07 scorecard
            photo or enter player stats!
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-3 py-3">Player</th>
                    <th className="px-2.5 py-3 text-center">M</th>
                    <th className="px-2.5 py-3 text-right">Runs</th>
                    <th className="px-2.5 py-3 text-right">HS</th>
                    <th className="px-2.5 py-3 text-right">Bat Avg</th>
                    <th className="px-2.5 py-3 text-right">SR</th>
                    <th className="px-2.5 py-3 text-right">Wkts</th>
                    <th className="px-2.5 py-3 text-right">Ov</th>
                    <th className="px-2.5 py-3 text-right">Eco</th>
                    <th className="px-2.5 py-3 text-right">Bowl Avg</th>
                    <th className="px-4 py-3 text-right text-amber-400">MVP Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {displayList.map((p, idx) => (
                    <tr key={p.key} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-400">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-white">{p.playerName}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: p.teamColor }}
                          />
                          {p.teamShort}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-center text-slate-300">{p.matches}</td>
                      <td className="px-2.5 py-3 text-right font-bold text-white">{p.runs}</td>
                      <td className="px-2.5 py-3 text-right font-mono text-slate-300">
                        {p.innings > 0 ? `${p.highScore}${p.highScoreNotOut ? '*' : ''}` : '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-emerald-400">
                        {p.battingAvg !== null ? p.battingAvg.toFixed(2) : '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-slate-300">
                        {p.balls > 0 ? p.strikeRate.toFixed(1) : '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right font-bold text-sky-400">
                        {p.wickets}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-slate-400">
                        {p.ballsBowled > 0 ? p.oversDisplay : '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-amber-300">
                        {p.ballsBowled > 0 ? p.economy.toFixed(2) : '-'}
                      </td>
                      <td className="px-2.5 py-3 text-right font-mono text-slate-300">
                        {p.bowlingAvg !== null ? p.bowlingAvg.toFixed(2) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-amber-400">
                        {p.mvpScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Football Rankings
  const filtered = footballPlayers
    .filter((p) => (teamFilter === 'all' ? true : p.teamId === teamFilter))
    .filter((p) => p.playerName.toLowerCase().includes(search.toLowerCase()));

  const sorted = [...filtered].sort((a, b) => {
    if (footballTab === 'scorers') return b.goals - a.goals || b.goalContributions - a.goalContributions;
    if (footballTab === 'assists') return b.assists - a.assists || b.goalContributions - a.goalContributions;
    if (footballTab === 'keepers') return b.cleanSheets - a.cleanSheets || b.saves - a.saves;
    return b.mvpScore - a.mvpScore;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'mvp', label: 'Overall Player Rankings', icon: Star },
            { id: 'scorers', label: 'Golden Boot (Goals)', icon: Medal },
            { id: 'assists', label: 'Playmakers (Assists)', icon: Zap },
            { id: 'keepers', label: 'Goalkeepers & Saves', icon: Shield },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setFootballTab(t.id as typeof footballTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  footballTab === t.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player..."
              className="rounded-xl border border-slate-800 bg-slate-900 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-sky-500"
            />
          </div>
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none"
          >
            <option value="all">All Teams</option>
            {tournament.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center text-sm text-slate-400">
          No player stats recorded yet. Open any match and scan a FIFA 14 match summary photo or
          enter goal scorers!
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-3 py-3">Player</th>
                  <th className="px-2.5 py-3 text-center">M</th>
                  <th className="px-2.5 py-3 text-right">Goals</th>
                  <th className="px-2.5 py-3 text-right">Assists</th>
                  <th className="px-2.5 py-3 text-right">G+A</th>
                  <th className="px-2.5 py-3 text-right">Saves</th>
                  <th className="px-2.5 py-3 text-right">CS</th>
                  <th className="px-2.5 py-3 text-right">MOTM</th>
                  <th className="px-2.5 py-3 text-right">Avg Rating</th>
                  <th className="px-4 py-3 text-right text-amber-400">MVP Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sorted.map((p, idx) => (
                  <tr key={p.key} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-bold text-slate-400">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">{p.playerName}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: p.teamColor }}
                        />
                        {p.teamShort}
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-center text-slate-300">{p.matches}</td>
                    <td className="px-2.5 py-3 text-right font-bold text-emerald-400">{p.goals}</td>
                    <td className="px-2.5 py-3 text-right font-semibold text-sky-400">{p.assists}</td>
                    <td className="px-2.5 py-3 text-right font-mono text-white">
                      {p.goalContributions}
                    </td>
                    <td className="px-2.5 py-3 text-right text-slate-300">{p.saves}</td>
                    <td className="px-2.5 py-3 text-right text-slate-300">{p.cleanSheets}</td>
                    <td className="px-2.5 py-3 text-right text-amber-300">{p.motmCount}</td>
                    <td className="px-2.5 py-3 text-right font-mono text-slate-200">
                      {p.avgRating.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-amber-400">
                      {p.mvpScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
