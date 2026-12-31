import React, { useState } from 'react';
import { Lock, Minus, Plus, Shuffle, Swords, Trophy, Users, X } from 'lucide-react';
import type {
  BilateralConfig,
  BilateralFormatLeg,
  GroupCountOption,
  PostGroupMode,
  SportType,
  SuperStageConfig,
  SuperStageEndMode,
  Team,
  TeamCountOption,
  Tournament,
  TournamentFormat,
} from '../types/tournament';
import {
  createId,
  generateBilateralMatches,
  generateDefaultTeams,
  generateGroupMatches,
  getCricketFormatLabel,
  getValidGroupCounts,
  GROUP_LABELS,
} from '../utils/calculations';

interface Props {
  onClose: () => void;
  onCreate: (tournament: Tournament) => void;
}

const TEAM_COUNTS: TeamCountOption[] = [6, 8, 10, 12, 16];
const GROUP_COUNTS: GroupCountOption[] = [2, 4, 6, 8];

const FORMAT_OPTIONS: {
  id: TournamentFormat;
  title: string;
  subtitle: string;
  badge: string;
}[] = [
  { id: 'bilateral', title: 'Bilateral Series', subtitle: 'Multi-format head-to-head', badge: '2 Teams' },
  { id: 'tri-series', title: 'Tri-Series', subtitle: 'Single table + Final', badge: '3 Teams' },
  { id: 'four-team', title: '4-Team Series', subtitle: 'Table + Final or SF', badge: '4 Teams' },
  { id: 'tournament', title: 'Tournament', subtitle: 'Groups + Knockouts', badge: '6–16 Teams' },
];

function getDefaultName(sport: SportType, format: TournamentFormat): string {
  if (sport === 'cricket') {
    if (format === 'bilateral') return 'Bilateral Cricket Series';
    if (format === 'tri-series') return 'Tri-Nation Cricket Series';
    if (format === 'four-team') return '4-Team Quadrangular Series';
    return 'Cricket 07 Champions Cup';
  }
  if (format === 'bilateral') return 'FIFA 14 Head-to-Head Series';
  if (format === 'tri-series') return 'FIFA 14 Tri-Series Cup';
  if (format === 'four-team') return 'FIFA 14 Four-Team Cup';
  return 'FIFA 14 Ultimate League';
}

export const CreateTournamentModal: React.FC<Props> = ({ onClose, onCreate }) => {
  const [sport, setSport] = useState<SportType>('cricket');
  const [format, setFormat] = useState<TournamentFormat>('tournament');
  const [name, setName] = useState(() => getDefaultName('cricket', 'tournament'));
  const [teamCount, setTeamCount] = useState<TeamCountOption>(8);
  const [groupCount, setGroupCount] = useState<GroupCountOption>(2);
  const [maxOvers, setMaxOvers] = useState<number>(20);
  const [seriesIsTest, setSeriesIsTest] = useState<boolean>(false);
  const [seriesLegs, setSeriesLegs] = useState<1 | 2>(2);
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState<1 | 2 | 3 | 4>(2);
  const [postGroupMode, setPostGroupMode] = useState<PostGroupMode>('knockout');
  const [superTeamCount, setSuperTeamCount] = useState<number>(4);
  const [superLegs, setSuperLegs] = useState<1 | 2>(1);
  const [superCarryForward, setSuperCarryForward] = useState<boolean>(false);
  const [superEndMode, setSuperEndMode] = useState<SuperStageEndMode>('final');
  const [teams, setTeams] = useState<Team[]>(() => generateDefaultTeams(8, 2, 'cricket'));
  const [autoShuffleOnStart, setAutoShuffleOnStart] = useState(true);

  // Bilateral multi-format state (Cricket)
  const [t5Count, setT5Count] = useState<number>(0);
  const [t10Count, setT10Count] = useState<number>(0);
  const [t20Count, setT20Count] = useState<number>(3);
  const [odiCount, setOdiCount] = useState<number>(0);
  const [testCount, setTestCount] = useState<number>(2);
  const [customOvers, setCustomOvers] = useState<number>(15);
  const [customCount, setCustomCount] = useState<number>(0);
  // Bilateral state (Football)
  const [footballSeriesMatches, setFootballSeriesMatches] = useState<number>(3);

  const validGroups = getValidGroupCounts(teamCount);

  const applyFormat = (nextFormat: TournamentFormat, nextSport: SportType = sport) => {
    setFormat(nextFormat);
    setName(getDefaultName(nextSport, nextFormat));
    setSeriesIsTest(false);

    if (nextFormat === 'bilateral') {
      setTeamCount(2);
      setGroupCount(1);
      setQualifiersPerGroup(1);
      setTeams(generateDefaultTeams(2, 1, nextSport));
    } else if (nextFormat === 'tri-series') {
      setTeamCount(3);
      setGroupCount(1);
      setSeriesLegs(2);
      setQualifiersPerGroup(2);
      setTeams(generateDefaultTeams(3, 1, nextSport));
    } else if (nextFormat === 'four-team') {
      setTeamCount(4);
      setGroupCount(1);
      setSeriesLegs(1);
      setQualifiersPerGroup(2);
      setTeams(generateDefaultTeams(4, 1, nextSport));
    } else {
      const nextCount: TeamCountOption = teamCount >= 6 ? teamCount : 8;
      const valid = getValidGroupCounts(nextCount);
      const nextGroups = valid.includes(groupCount) ? groupCount : valid[0];
      setTeamCount(nextCount);
      setGroupCount(nextGroups);
      if (qualifiersPerGroup === 4) setQualifiersPerGroup(2);
      setTeams(generateDefaultTeams(nextCount, nextGroups, nextSport));
    }
  };

  const handleSportChange = (newSport: SportType) => {
    setSport(newSport);
    setName(getDefaultName(newSport, format));
    setTeams(generateDefaultTeams(teamCount, groupCount, newSport));
  };

  const syncSuperDefaults = (nextTeams: number, nextGroups: number, nextQualifiers: number) => {
    const rawQual = Math.min(nextTeams, Math.max(2, nextGroups * nextQualifiers));
    const preferred = [4, 6, 8].includes(rawQual)
      ? rawQual
      : rawQual >= 8
        ? 8
        : rawQual >= 6
          ? 6
          : 4;
    setSuperTeamCount(Math.min(nextTeams, preferred));
  };

  const handleTeamCountChange = (count: TeamCountOption) => {
    setTeamCount(count);
    const valid = getValidGroupCounts(count);
    const nextGroup = valid.includes(groupCount) ? groupCount : valid[0];
    setGroupCount(nextGroup);
    const maxPerGroup = Math.floor(count / nextGroup);
    const nextQual = qualifiersPerGroup > maxPerGroup ? (Math.max(1, Math.min(2, maxPerGroup)) as 1 | 2 | 3) : qualifiersPerGroup;
    setQualifiersPerGroup(nextQual);
    syncSuperDefaults(count, nextGroup, nextQual);
    setTeams(generateDefaultTeams(count, nextGroup, sport));
  };

  const handleGroupCountChange = (g: GroupCountOption) => {
    setGroupCount(g);
    const maxPerGroup = Math.floor(teamCount / g);
    const nextQual = qualifiersPerGroup > maxPerGroup ? (Math.max(1, Math.min(2, maxPerGroup)) as 1 | 2 | 3) : qualifiersPerGroup;
    setQualifiersPerGroup(nextQual);
    syncSuperDefaults(teamCount, g, nextQual);
    setTeams((prev) =>
      prev.map((t, idx) => ({
        ...t,
        groupIndex: idx % g,
      }))
    );
  };

  const shuffleIntoGroups = (list: Team[]): Team[] => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.map((t, idx) => ({
      ...t,
      groupIndex: idx % groupCount,
    }));
  };

  const handleRandomizeGroups = () => {
    setTeams((prev) => shuffleIntoGroups(prev));
  };

  const updateTeam = (id: string, patch: Partial<Team>) => {
    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...patch };
        if (patch.name !== undefined && patch.shortName === undefined) {
          const clean = patch.name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          if (clean.length >= 2) {
            next.shortName = clean.slice(0, 3);
          }
        }
        return next;
      })
    );
  };

  const buildBilateralLegs = (): BilateralFormatLeg[] => {
    const legs: BilateralFormatLeg[] = [
      { format: 'T5', label: '5 Overs (T5)', maxOvers: 5, count: t5Count },
      { format: 'T10', label: '10 Overs (T10)', maxOvers: 10, count: t10Count },
      { format: 'T20', label: '20 Overs (T20)', maxOvers: 20, count: t20Count },
      { format: 'ODI', label: '50 Overs (ODI)', maxOvers: 50, count: odiCount },
      {
        format: 'Custom',
        label: `${customOvers} Overs`,
        maxOvers: Math.max(1, customOvers),
        count: customCount,
      },
      { format: 'Test', label: 'Test Matches', maxOvers: 90, count: testCount, isTest: true },
    ];
    return legs.filter((l) => l.count > 0);
  };

  const bilateralLegs = buildBilateralLegs();
  const totalBilateralMatches =
    sport === 'cricket'
      ? bilateralLegs.reduce((sum, l) => sum + l.count, 0)
      : footballSeriesMatches;

  const isSubmitDisabled = format === 'bilateral' && totalBilateralMatches === 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitDisabled) return;

    const shouldShuffle = format === 'tournament' && autoShuffleOnStart;
    const finalTeams = shouldShuffle ? shuffleIntoGroups(teams) : teams;

    let matches;
    let bilateralConfig: BilateralConfig | undefined;
    let resolvedMaxOvers = maxOvers;

    if (format === 'bilateral') {
      bilateralConfig =
        sport === 'cricket'
          ? { cricketLegs: bilateralLegs }
          : { footballMatches: Math.max(1, footballSeriesMatches) };
      matches = generateBilateralMatches(finalTeams[0], finalTeams[1], sport, bilateralConfig);
      if (sport === 'cricket') {
        const firstLimited = bilateralLegs.find((l) => !l.isTest);
        resolvedMaxOvers = firstLimited ? firstLimited.maxOvers : 90;
      }
    } else if (format === 'tri-series' || format === 'four-team') {
      const fmtBadge = seriesIsTest
        ? 'TEST'
        : getCricketFormatLabel(maxOvers) === 'Custom'
          ? `${maxOvers} OV`
          : getCricketFormatLabel(maxOvers);
      matches = generateGroupMatches(finalTeams, 1, sport, maxOvers, {
        legs: seriesLegs,
        isTest: sport === 'cricket' && seriesIsTest,
        formatLabel: sport === 'cricket' ? fmtBadge : undefined,
      });
    } else {
      matches = generateGroupMatches(finalTeams, groupCount, sport, maxOvers);
    }

    const superStageConfig: SuperStageConfig | undefined =
      format === 'tournament' && postGroupMode === 'super'
        ? {
            label: `Super ${superTeamCount}`,
            teamCount: Math.min(teamCount, superTeamCount),
            legs: superLegs,
            carryForwardPoints: superCarryForward,
            endMode: superEndMode,
          }
        : undefined;

    const tournament: Tournament = {
      id: createId('tour'),
      name: name.trim() || getDefaultName(sport, format),
      sport,
      format,
      createdAt: new Date().toISOString(),
      teamCount,
      groupCount,
      maxOvers: resolvedMaxOvers,
      seriesIsTest: sport === 'cricket' && (format === 'tri-series' || format === 'four-team') ? seriesIsTest : undefined,
      seriesLegs: format === 'tri-series' || format === 'four-team' ? seriesLegs : undefined,
      bilateralConfig,
      qualifiersPerGroup,
      postGroupMode: format === 'tournament' ? postGroupMode : undefined,
      superStageConfig,
      teams: finalTeams,
      matches,
      groupsLocked: true,
      status: 'group',
    };
    onCreate(tournament);
  };

  const renderStepper = (
    label: string,
    hint: string,
    value: number,
    onChange: (v: number) => void,
    accentClass = 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
    extra?: React.ReactNode
  ) => (
    <div
      className={`flex flex-col gap-2 rounded-xl border p-3 transition ${
        value > 0
          ? accentClass
          : 'border-slate-800 bg-slate-950/70'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-white">{label}</div>
          <div className="text-[10px] text-slate-400">{hint}</div>
        </div>
        {extra}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <input
          type="number"
          min={0}
          max={25}
          value={value}
          onChange={(e) => onChange(Math.min(25, Math.max(0, Number(e.target.value) || 0)))}
          className="h-8 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 text-center text-sm font-bold text-white outline-none focus:border-emerald-500"
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(25, value + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  const submitLabel =
    format === 'bilateral'
      ? 'Start Bilateral Series'
      : format === 'tri-series'
        ? 'Start Tri-Series'
        : format === 'four-team'
          ? 'Start 4-Team Series'
          : 'Start & Lock Tournament';

  const leagueMatchCount =
    format === 'tri-series'
      ? 3 * seriesLegs
      : format === 'four-team'
        ? 6 * seriesLegs
        : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              {format === 'bilateral' ? (
                <Swords className="h-5 w-5" />
              ) : (
                <Trophy className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Create New Series / Tournament</h2>
              <p className="text-xs text-slate-400">
                Choose Bilateral, Tri-Series, 4-Team Series, or full Group Tournament
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {/* Sport Selection */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSportChange('cricket')}
              className={`flex items-center gap-4 rounded-xl border p-3.5 text-left transition ${
                sport === 'cricket'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
              }`}
            >
              <span className="text-3xl">🏏</span>
              <div>
                <div className="font-bold text-white">Cricket 07</div>
                <div className="text-xs text-slate-400">
                  T5, T10, T20, ODI, Test • NRR, Avg &amp; MVP
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSportChange('football')}
              className={`flex items-center gap-4 rounded-xl border p-3.5 text-left transition ${
                sport === 'football'
                  ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500'
                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
              }`}
            >
              <span className="text-3xl">⚽</span>
              <div>
                <div className="font-bold text-white">FIFA 14</div>
                <div className="text-xs text-slate-400">
                  Goal Difference, Golden Boot, Assists &amp; Ratings
                </div>
              </div>
            </button>
          </div>

          {/* Series / Tournament Format Picker */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Format
            </label>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {FORMAT_OPTIONS.map((opt) => {
                const active = format === opt.id;
                const activeStyle =
                  sport === 'cricket'
                    ? 'border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500'
                    : 'border-sky-500 bg-sky-500/15 ring-1 ring-sky-500';
                const badgeStyle =
                  sport === 'cricket'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-sky-500/20 text-sky-300';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyFormat(opt.id)}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                      active
                        ? activeStyle
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        active ? badgeStyle : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {opt.badge}
                    </span>
                    <div className="text-sm font-bold text-white">{opt.title}</div>
                    <div className="text-[11px] text-slate-400">{opt.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Series / Tournament Name */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className={format === 'bilateral' ? 'md:col-span-2' : ''}>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {format === 'tournament' ? 'Tournament Name' : 'Series Name'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            {/* Match Format / Overs for non-bilateral Cricket */}
            {format !== 'bilateral' && sport === 'cricket' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Match Format / Overs
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 20, 50].map((ov) => (
                    <button
                      key={ov}
                      type="button"
                      onClick={() => {
                        setSeriesIsTest(false);
                        setMaxOvers(ov);
                      }}
                      className={`flex-1 rounded-xl border px-2 py-2 text-xs font-bold transition ${
                        !seriesIsTest && maxOvers === ov
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {ov} Ov
                    </button>
                  ))}
                  {(format === 'tri-series' || format === 'four-team') && (
                    <button
                      type="button"
                      onClick={() => setSeriesIsTest(true)}
                      className={`flex-1 rounded-xl border px-2 py-2 text-xs font-bold transition ${
                        seriesIsTest
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      Test
                    </button>
                  )}
                  {!seriesIsTest && (
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={maxOvers}
                      onChange={(e) => setMaxOvers(Math.max(1, Number(e.target.value) || 20))}
                      title="Custom overs"
                      className="w-16 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-center text-xs font-bold text-white outline-none focus:border-emerald-500"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Football qualifiers removed here — unified below for Tournament mode */}
          </div>

          {/* BILATERAL SERIES BUILDER */}
          {format === 'bilateral' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              {sport === 'cricket' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Mix Match Formats in This Bilateral Series
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Set how many 5-over, 10-over, 20-over, ODI, Custom, or Test matches to play
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        totalBilateralMatches > 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {totalBilateralMatches} {totalBilateralMatches === 1 ? 'Match' : 'Matches'} Total
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {renderStepper('5 Overs (T5)', 'Fast-paced shootout', t5Count, setT5Count)}
                    {renderStepper('10 Overs (T10)', 'High-scoring sprint', t10Count, setT10Count)}
                    {renderStepper('20 Overs (T20)', 'Standard T20 leg', t20Count, setT20Count)}
                    {renderStepper('50 Overs (ODI)', 'One-Day leg', odiCount, setOdiCount)}
                    {renderStepper(
                      'Test Matches',
                      '2 innings each • Draws allowed',
                      testCount,
                      setTestCount,
                      'text-amber-300 border-amber-500/40 bg-amber-500/10'
                    )}
                    {renderStepper(
                      'Custom Overs',
                      'Any over limit',
                      customCount,
                      setCustomCount,
                      'text-sky-300 border-sky-500/40 bg-sky-500/10',
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={customOvers}
                        onChange={(e) =>
                          setCustomOvers(Math.min(90, Math.max(1, Number(e.target.value) || 15)))
                        }
                        className="w-14 rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center text-[11px] font-bold text-white outline-none focus:border-sky-500"
                        title="Overs per innings"
                      />
                    )}
                  </div>

                  {totalBilateralMatches > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-300">
                      <span className="font-semibold text-slate-400">Series schedule:</span>
                      {bilateralLegs.map((leg) => (
                        <span
                          key={leg.format}
                          className={`rounded-md px-2 py-0.5 font-bold ${
                            leg.isTest
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {leg.count} × {leg.isTest ? 'Test' : leg.format === 'Custom' ? `${leg.maxOvers} Ov` : leg.format}
                        </span>
                      ))}
                      <span className="text-slate-500">• Alternating Home &amp; Away</span>
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-rose-400">
                      Add at least 1 match to start the bilateral series.
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                      Number of Matches in Series
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Alternates Home &amp; Away fixtures between both teams
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {[2, 3, 5, 7].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setFootballSeriesMatches(cnt)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          footballSeriesMatches === cnt
                            ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={footballSeriesMatches}
                      onChange={(e) =>
                        setFootballSeriesMatches(Math.min(20, Math.max(1, Number(e.target.value) || 3)))
                      }
                      className="w-16 rounded-xl border border-slate-700 bg-slate-900 px-2 py-2 text-center text-xs font-bold text-white outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TRI-SERIES & 4-TEAM SERIES SETTINGS */}
          {(format === 'tri-series' || format === 'four-team') && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Round-Robin Format
                </label>
                <div className="flex gap-2">
                  {([1, 2] as const).map((legs) => (
                    <button
                      key={legs}
                      type="button"
                      onClick={() => setSeriesLegs(legs)}
                      className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                        seriesLegs === legs
                          ? sport === 'cricket'
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {legs === 1 ? 'Single' : 'Double'} ({(format === 'tri-series' ? 3 : 6) * legs} matches)
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Knockout Stage
                </label>
                {format === 'tri-series' ? (
                  <div className="flex h-[42px] items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold text-emerald-300">
                    Top 2 Teams → Grand Final ({leagueMatchCount + 1} total matches)
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setQualifiersPerGroup(2)}
                      className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                        qualifiersPerGroup === 2
                          ? sport === 'cricket'
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      Top 2 → Final
                    </button>
                    <button
                      type="button"
                      onClick={() => setQualifiersPerGroup(4)}
                      className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                        qualifiersPerGroup === 4
                          ? sport === 'cricket'
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      Top 4 → SF + Final
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Teams, Groups & Post-Group Stage (only for full Tournament mode) */}
          {format === 'tournament' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Total Teams
                  </label>
                  <div className="flex gap-1.5">
                    {TEAM_COUNTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleTeamCountChange(c)}
                        className={`flex-1 rounded-xl border py-2 text-sm font-bold transition ${
                          teamCount === c
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Number of Groups
                  </label>
                  <div className="flex gap-1.5">
                    {GROUP_COUNTS.map((g) => {
                      const disabled = !validGroups.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleGroupCountChange(g)}
                          className={`flex-1 rounded-xl border py-2 text-sm font-bold transition ${
                            disabled
                              ? 'cursor-not-allowed border-slate-800/60 bg-slate-950/30 text-slate-600'
                              : groupCount === g
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Advancing Per Group
                  </label>
                  <div className="flex gap-1.5">
                    {([1, 2, 3] as const).map((q) => {
                      const maxPerGroup = Math.floor(teamCount / groupCount);
                      const disabled = q > maxPerGroup;
                      return (
                        <button
                          key={q}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setQualifiersPerGroup(q);
                            syncSuperDefaults(teamCount, groupCount, q);
                          }}
                          className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                            disabled
                              ? 'cursor-not-allowed border-slate-800/60 bg-slate-950/30 text-slate-600'
                              : qualifiersPerGroup === q
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                          }`}
                        >
                          Top {q}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* After Group Stage: Direct Knockouts vs Customizable Super Stage */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      After Group Stage
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Go straight to knockouts or play a customizable Super 4 / Super 6 / Super 8 round-robin
                    </p>
                  </div>
                  <div className="flex gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1">
                    <button
                      type="button"
                      onClick={() => setPostGroupMode('knockout')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        postGroupMode === 'knockout'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Direct Knockouts
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPostGroupMode('super');
                        syncSuperDefaults(teamCount, groupCount, qualifiersPerGroup);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        postGroupMode === 'super'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Super Stage (4 / 6 / 8)
                    </button>
                  </div>
                </div>

                {postGroupMode === 'super' && (
                  <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Super Stage Size
                      </label>
                      <div className="flex gap-1.5">
                        {[4, 6, 8].map((sz) => {
                          const disabled = sz > teamCount;
                          return (
                            <button
                              key={sz}
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                setSuperTeamCount(sz);
                                if (sz >= 6 && superEndMode === 'final') setSuperEndMode('sf-final');
                              }}
                              className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                                disabled
                                  ? 'cursor-not-allowed border-slate-800/60 bg-slate-950/30 text-slate-600'
                                  : superTeamCount === sz
                                    ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              Super {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Super Stage Rounds
                      </label>
                      <div className="flex gap-1.5">
                        {([1, 2] as const).map((legs) => (
                          <button
                            key={legs}
                            type="button"
                            onClick={() => setSuperLegs(legs)}
                            className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                              superLegs === legs
                                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {legs === 1 ? 'Single' : 'Double'} RR
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        After Super Stage
                      </label>
                      <select
                        value={superEndMode}
                        onChange={(e) => setSuperEndMode(e.target.value as SuperStageEndMode)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-amber-500"
                      >
                        <option value="final">Top 2 → Grand Final</option>
                        <option value="sf-final">Top 4 → Semifinals + Final</option>
                        <option value="none">Table Winner (No Knockout)</option>
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={superCarryForward}
                          onChange={(e) => setSuperCarryForward(e.target.checked)}
                          className="rounded border-slate-700 bg-slate-900 text-amber-500"
                        />
                        Carry forward group-stage results between qualified teams (skip replaying same-group rivals)
                      </label>
                    </div>
                  </div>
                )}

                {/* Live Format Flow Preview */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] font-semibold text-slate-300">
                  <span className="text-slate-400">Flow:</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-white">
                    {teamCount} Teams
                  </span>
                  <span className="text-slate-500">→</span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                    {groupCount} Groups (~{Math.ceil(teamCount / groupCount)}/grp)
                  </span>
                  <span className="text-slate-500">→</span>
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                    Top {qualifiersPerGroup}/grp ({Math.min(teamCount, groupCount * qualifiersPerGroup)} qual)
                  </span>
                  <span className="text-slate-500">→</span>
                  {postGroupMode === 'super' ? (
                    <>
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300">
                        Super {Math.min(teamCount, superTeamCount)}
                        {superCarryForward ? ' (Carry Fwd)' : ''}
                      </span>
                      <span className="text-slate-500">→</span>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                        {superEndMode === 'sf-final'
                          ? 'SF + Final'
                          : superEndMode === 'final'
                            ? 'Grand Final'
                            : 'Champion'}
                      </span>
                    </>
                  ) : (
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300">
                      {Math.min(teamCount, groupCount * qualifiersPerGroup) <= 2
                        ? 'Grand Final'
                        : Math.min(teamCount, groupCount * qualifiersPerGroup) <= 4
                          ? 'Semifinals + Final'
                          : 'QF + SF + Final'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Team Editor */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="h-4 w-4 text-emerald-400" />
                {format === 'tournament'
                  ? `Enter Team Names (${teams.length} teams → ${groupCount} groups)`
                  : `Enter Team Names (${teams.length} teams)`}
              </div>
              {format === 'tournament' && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={autoShuffleOnStart}
                      onChange={(e) => setAutoShuffleOnStart(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                    />
                    Randomly assign &amp; lock on start
                  </label>
                  <button
                    type="button"
                    onClick={handleRandomizeGroups}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    Shuffle Groups Now
                  </button>
                </div>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-2.5 ${
                teams.length === 2
                  ? 'sm:grid-cols-2'
                  : teams.length === 3
                    ? 'sm:grid-cols-3'
                    : teams.length === 4
                      ? 'sm:grid-cols-2 lg:grid-cols-4'
                      : 'sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {teams.map((team) => (
                <div
                  key={team.id}
                  className="flex flex-col gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: team.color }}
                    />
                    <input
                      type="text"
                      value={team.name}
                      onChange={(e) => updateTeam(team.id, { name: e.target.value })}
                      className="w-full bg-transparent text-xs font-semibold text-white outline-none"
                      placeholder="Team name"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={team.shortName}
                      onChange={(e) =>
                        updateTeam(team.id, { shortName: e.target.value.toUpperCase() })
                      }
                      className="w-14 rounded bg-slate-950 px-1.5 py-0.5 text-center font-mono text-[11px] font-bold text-slate-300 outline-none"
                      placeholder="TAG"
                    />
                    {groupCount > 1 && (
                      <select
                        value={team.groupIndex}
                        onChange={(e) =>
                          updateTeam(team.id, { groupIndex: Number(e.target.value) })
                        }
                        className="rounded bg-slate-950 px-2 py-0.5 text-[11px] font-medium text-emerald-400 outline-none"
                      >
                        {Array.from({ length: groupCount }, (_, idx) => (
                          <option key={idx} value={idx}>
                            Group {GROUP_LABELS[idx]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
