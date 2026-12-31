import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Cloud,
  Columns2,
  GitBranch,
  HardDrive,
  Layers,
  Lock,
  Pencil,
  Plus,
  Rows2,
  Settings,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { CreateTournamentModal } from './components/CreateTournamentModal';
import { EditTeamsModal } from './components/EditTeamsModal';
import { GroupStandingsView } from './components/GroupStandingsView';
import { KnockoutBracketView } from './components/KnockoutBracketView';
import { MatchCenterModal } from './components/MatchCenterModal';
import { PlayerRankingsView } from './components/PlayerRankingsView';
import { SettingsModal } from './components/SettingsModal';
import { SuperStageView } from './components/SuperStageView';
import type { Match, SuperStageConfig, Tournament } from './types/tournament';
import {
  formatMatchResult,
  generateKnockoutMatches,
  generateKnockoutsFromSuperStage,
  generateSuperStageMatches,
  getMatchFormatBadge,
  GROUP_LABELS,
  propagateKnockoutWinners,
  rebalanceGroupFixtures,
} from './utils/calculations';

import {
  type CloudSyncConfig,
  pullFromCloudGist,
  pushToCloudGist,
} from './utils/cloudSync';

const STORAGE_KEY = 'game_tours_data_v1';
const API_KEY_STORAGE = 'game_tours_gemini_key';
const CLOUD_CONFIG_STORAGE = 'game_tours_cloud_sync_v1';

export function App() {
  const [tournaments, setTournaments] = useState<Tournament[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [activeId, setActiveId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list: Tournament[] = raw ? JSON.parse(raw) : [];
      return list[0]?.id || '';
    } catch {
      return '';
    }
  });

  const [geminiApiKey, setGeminiApiKey] = useState<string>(
    () => localStorage.getItem(API_KEY_STORAGE) || ''
  );
  const [cloudConfig, setCloudConfig] = useState<CloudSyncConfig>(() => {
    try {
      const raw = localStorage.getItem(CLOUD_CONFIG_STORAGE);
      return raw ? JSON.parse(raw) : { token: '', gistId: '' };
    } catch {
      return { token: '', gistId: '' };
    }
  });
  const [cloudSynced, setCloudSynced] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'tables' | 'matches' | 'super' | 'knockouts' | 'players'
  >('tables');
  const [matchFilter, setMatchFilter] = useState<'all' | 'scheduled' | 'completed'>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | number>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [fixturesLayout, setFixturesLayout] = useState<'side-by-side' | 'stacked'>('side-by-side');
  const [showCreate, setShowCreate] = useState(false);
  const [showEditTeams, setShowEditTeams] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [diskSynced, setDiskSynced] = useState(false);
  const hasLoadedFromDisk = useRef(false);

  // Load saved tournament history from disk (data/tournaments.json) or cloud Gist on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loadedAny = false;
      try {
        const res = await fetch('/api/tournaments');
        if (!res.ok) throw new Error('No disk API');
        const data = await res.json();
        if (cancelled) return;
        const diskList: Tournament[] = Array.isArray(data.tournaments) ? data.tournaments : [];

        if (diskList.length > 0) {
          setTournaments(diskList);
          setActiveId((prev) => prev || diskList[0].id);
          loadedAny = true;
        } else {
          const localRaw = localStorage.getItem(STORAGE_KEY);
          const localList: Tournament[] = localRaw ? JSON.parse(localRaw) : [];
          if (localList.length > 0) {
            loadedAny = true;
            await fetch('/api/tournaments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tournaments: localList }),
            });
          }
        }
        hasLoadedFromDisk.current = true;
        setDiskSynced(true);
      } catch {
        hasLoadedFromDisk.current = true;
      }

      // If running online (or empty locally) and Cloud Sync is configured, pull from Gist
      if (!cancelled && !loadedAny && cloudConfig.token && cloudConfig.gistId) {
        try {
          const cloudList = await pullFromCloudGist(cloudConfig.token, cloudConfig.gistId);
          if (!cancelled && cloudList.length > 0) {
            setTournaments(cloudList);
            setActiveId((prev) => prev || cloudList[0].id);
            setCloudSynced(true);
          }
        } catch {
          setCloudSynced(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist tournament history to localStorage, disk file (if local dev), and Cloud Gist (if connected)
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tournaments));
    if (!hasLoadedFromDisk.current) return;

    fetch('/api/tournaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournaments }),
    })
      .then((res) => {
        if (res.ok) setDiskSynced(true);
      })
      .catch(() => setDiskSynced(false));

    if (!cloudConfig.token || !cloudConfig.gistId) return;
    const timer = window.setTimeout(() => {
      pushToCloudGist(cloudConfig.token, cloudConfig.gistId, tournaments)
        .then(() => setCloudSynced(true))
        .catch(() => setCloudSynced(false));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [tournaments, cloudConfig.token, cloudConfig.gistId]);

  const activeTournament = tournaments.find((t) => t.id === activeId) || tournaments[0] || null;

  const handleSaveApiKey = (key: string) => {
    setGeminiApiKey(key);
    localStorage.setItem(API_KEY_STORAGE, key);
  };

  const handleSaveCloudConfig = (cfg: CloudSyncConfig) => {
    setCloudConfig(cfg);
    localStorage.setItem(CLOUD_CONFIG_STORAGE, JSON.stringify(cfg));
    setCloudSynced(Boolean(cfg.token && cfg.gistId));
  };

  const handleCreateTournament = (t: Tournament) => {
    setTournaments((prev) => [t, ...prev]);
    setActiveId(t.id);
    setGroupFilter('all');
    setFormatFilter('all');
    setActiveTab('tables');
    setShowCreate(false);
  };

  const handleRebalanceFixtures = () => {
    if (!activeTournament) return;
    setTournaments((prev) =>
      prev.map((t) => (t.id === activeTournament.id ? rebalanceGroupFixtures(t) : t))
    );
  };

  const handleUpdateTeams = (updatedTeams: Tournament['teams']) => {
    if (!activeTournament) return;
    setTournaments((prev) =>
      prev.map((t) => (t.id === activeTournament.id ? { ...t, teams: updatedTeams } : t))
    );
    setShowEditTeams(false);
  };

  const handleDeleteTournament = (id: string) => {
    setTournaments((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id || '');
      }
      return next;
    });
  };

  const handleSaveMatch = (updatedMatch: Match) => {
    if (!activeTournament) return;
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== activeTournament.id) return t;
        const nextMatches = t.matches.map((m) => (m.id === updatedMatch.id ? updatedMatch : m));
        const updatedTournament = propagateKnockoutWinners({
          ...t,
          matches: nextMatches,
        });
        return updatedTournament;
      })
    );
    setEditingMatch(null);
  };

  const handleGenerateSuperStage = (configOverride: Partial<SuperStageConfig>) => {
    if (!activeTournament) return;
    const { matches: superMatches, config } = generateSuperStageMatches(
      activeTournament,
      configOverride
    );
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== activeTournament.id) return t;
        const groupOnly = t.matches.filter((m) => m.stage === 'group');
        return {
          ...t,
          postGroupMode: 'super',
          superStageConfig: config,
          status: 'super',
          championTeamId: undefined,
          matches: [...groupOnly, ...superMatches],
        };
      })
    );
    setActiveTab('super');
  };

  const handleGenerateKnockoutsFromSuper = () => {
    if (!activeTournament) return;
    const koMatches = generateKnockoutsFromSuperStage(activeTournament);
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== activeTournament.id) return t;
        const keep = t.matches.filter((m) => m.stage === 'group' || m.stage === 'super');
        return {
          ...t,
          status: 'knockout',
          championTeamId: undefined,
          matches: [...keep, ...koMatches],
        };
      })
    );
    setActiveTab('knockouts');
  };

  const handleGenerateKnockouts = () => {
    if (!activeTournament) return;
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== activeTournament.id) return t;
        if (t.postGroupMode === 'super' && t.matches.some((m) => m.stage === 'super')) {
          const koMatches = generateKnockoutsFromSuperStage(t);
          const keep = t.matches.filter((m) => m.stage === 'group' || m.stage === 'super');
          return {
            ...t,
            status: 'knockout',
            championTeamId: undefined,
            matches: [...keep, ...koMatches],
          };
        }
        const koMatches = generateKnockoutMatches(t);
        const groupOnly = t.matches.filter((m) => m.stage === 'group');
        return {
          ...t,
          status: 'knockout',
          championTeamId: undefined,
          matches: [...groupOnly, ...koMatches],
        };
      })
    );
    setActiveTab('knockouts');
  };

  const isBilateral = activeTournament?.format === 'bilateral';
  const isSingleTable = activeTournament ? activeTournament.groupCount === 1 : false;

  const availableFormats = activeTournament
    ? Array.from(
        new Set(
          activeTournament.matches
            .filter((m) => m.stage === 'group')
            .map((m) => getMatchFormatBadge(m))
            .filter(Boolean)
        )
      )
    : [];

  const groupMatches = activeTournament
    ? activeTournament.matches
        .filter((m) => m.stage === 'group')
        .filter((m) => (matchFilter === 'all' ? true : m.status === matchFilter))
        .filter((m) =>
          formatFilter === 'all' || availableFormats.length <= 1
            ? true
            : getMatchFormatBadge(m) === formatFilter
        )
    : [];

  const currentTab =
    (isBilateral && (activeTab === 'knockouts' || activeTab === 'super')) ||
    (isSingleTable && activeTab === 'super')
      ? 'tables'
      : activeTab;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-200">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                TourneyPro
              </h1>
              <p className="text-[11px] text-slate-400">
                Cricket 07 &amp; FIFA 14 Tournament Manager
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cloudSynced && (
              <span
                title="Synced to your private GitHub Gist"
                className="hidden items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-400 sm:inline-flex"
              >
                <Cloud className="h-3.5 w-3.5" />
                Cloud Synced
              </span>
            )}
            {diskSynced && (
              <span
                title="Tournament history is saved to data/tournaments.json on disk"
                className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 sm:inline-flex"
              >
                <HardDrive className="h-3.5 w-3.5" />
                Saved to Disk
              </span>
            )}
            {tournaments.length > 0 && (
              <select
                value={activeTournament?.id || ''}
                onChange={(e) => {
                  setActiveId(e.target.value);
                  setGroupFilter('all');
                  setFormatFilter('all');
                }}
                className="max-w-[220px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.sport === 'cricket' ? '🏏' : '⚽'} {t.name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              New Tournament
            </button>

            <button
              onClick={() => setShowSettings(true)}
              title="Settings & Backups"
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!activeTournament ? (
          <div className="mx-auto mt-12 max-w-2xl rounded-3xl border border-slate-800 bg-slate-900/60 p-10 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-3xl">
              🏆
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              Ditch the Excel Sheets Forever
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
              Run Bilateral multi-format series (T5, T10, T20, ODI &amp; Tests), Tri-Series,
              4-Team Series, or full 6–16 team Cricket 07 &amp; FIFA 14 tournaments with
              auto-calculated NRR, Goal Difference, knockout brackets, and photo-scan scorecards.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Create Your First Tournament
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tournament Banner */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 px-5 py-4">
              <div className="flex items-center gap-3.5">
                <span className="text-3xl">
                  {activeTournament.sport === 'cricket' ? '🏏' : '⚽'}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-extrabold text-white">{activeTournament.name}</h2>
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-300">
                      {activeTournament.format === 'bilateral'
                        ? `Bilateral Series • ${activeTournament.teamCount} Teams`
                        : activeTournament.format === 'tri-series'
                          ? `Tri-Series • ${activeTournament.teamCount} Teams`
                          : activeTournament.format === 'four-team'
                            ? `4-Team Series • ${activeTournament.teamCount} Teams`
                            : `${activeTournament.teamCount} Teams • ${activeTournament.groupCount} Groups`}
                    </span>
                    {activeTournament.sport === 'cricket' && activeTournament.format === 'bilateral' ? (
                      (activeTournament.bilateralConfig?.cricketLegs || []).map((leg) => (
                        <span
                          key={leg.format}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            leg.isTest
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {leg.count} {leg.isTest ? 'Test' : leg.format === 'Custom' ? `${leg.maxOvers} Ov` : leg.format}
                        </span>
                      ))
                    ) : (
                      activeTournament.sport === 'cricket' && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            activeTournament.seriesIsTest
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {activeTournament.seriesIsTest
                            ? 'Test Matches'
                            : `${activeTournament.maxOvers} Overs`}
                        </span>
                      )
                    )}
                    {!isSingleTable && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Lock className="h-3 w-3" />
                        Groups Locked
                      </span>
                    )}
                    {!isBilateral &&
                      !isSingleTable &&
                      activeTournament.postGroupMode === 'super' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-300">
                          <Sparkles className="h-3 w-3" />
                          {activeTournament.superStageConfig?.label || 'Super Stage'}
                        </span>
                      )}
                    {(activeTournament.format === 'tri-series' ||
                      activeTournament.format === 'four-team') && (
                      <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                        {activeTournament.seriesLegs === 2 ? 'Double RR' : 'Single RR'}
                      </span>
                    )}
                    {activeTournament.status === 'completed' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Completed
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {activeTournament.matches.filter((m) => m.status === 'completed').length} of{' '}
                    {activeTournament.matches.length} matches completed
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowEditTeams(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:bg-sky-500/10 hover:text-sky-300"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Teams
                </button>
                <button
                  onClick={() => handleDeleteTournament(activeTournament.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 px-3 py-2 text-xs font-medium text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
              {[
                {
                  id: 'tables',
                  label: isBilateral
                    ? 'Series Scoreboard'
                    : isSingleTable
                      ? 'Points Table'
                      : 'Group Tables',
                  icon: Layers,
                },
                { id: 'matches', label: 'Fixtures & Photo Scan', icon: Calendar },
                ...(!isBilateral && !isSingleTable
                  ? [
                      {
                        id: 'super',
                        label: activeTournament?.superStageConfig?.label || 'Super Stage',
                        icon: Sparkles,
                      },
                    ]
                  : []),
                ...(!isBilateral
                  ? [{ id: 'knockouts', label: 'Knockout Bracket', icon: GitBranch }]
                  : []),
                { id: 'players', label: 'Player Rankings', icon: Users },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = currentTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                      active
                        ? 'bg-white text-slate-950 shadow'
                        : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Views */}
            {currentTab === 'tables' && <GroupStandingsView tournament={activeTournament} />}

            {currentTab === 'matches' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex gap-1.5">
                      {(['all', 'scheduled', 'completed'] as const).map((f) => (
                        <button
                          key={f}
                          onClick={() => setMatchFilter(f)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                            matchFilter === f
                              ? 'bg-emerald-500 text-slate-950'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>

                    {/* Format filter pills for multi-format bilateral series */}
                    {availableFormats.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 border-l border-slate-800 pl-2">
                        <button
                          onClick={() => setFormatFilter('all')}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            formatFilter === 'all'
                              ? 'bg-amber-500 text-slate-950'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          All Formats
                        </button>
                        {availableFormats.map((fmt) => (
                          <button
                            key={fmt}
                            onClick={() => setFormatFilter(fmt)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                              formatFilter === fmt
                                ? 'bg-amber-500 text-slate-950'
                                : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Group filter pills */}
                    {activeTournament.groupCount >= 2 && (
                      <div className="flex flex-wrap gap-1.5 border-l border-slate-800 pl-2">
                        <button
                          onClick={() => setGroupFilter('all')}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            groupFilter === 'all'
                              ? 'bg-sky-500 text-slate-950'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          All Groups
                        </button>
                        {Array.from({ length: activeTournament.groupCount }, (_, g) => (
                          <button
                            key={g}
                            onClick={() => setGroupFilter(g)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                              groupFilter === g
                                ? 'bg-sky-500 text-slate-950'
                                : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                          >
                            Group {GROUP_LABELS[g]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isBilateral &&
                      activeTournament.matches.some(
                        (m) => m.stage === 'group' && m.status !== 'completed'
                      ) && (
                        <button
                          onClick={handleRebalanceFixtures}
                          title="Reorder upcoming matches to balance Home/Away and avoid consecutive games for any team"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Balance Upcoming Schedule
                        </button>
                      )}

                    {groupFilter === 'all' && activeTournament.groupCount >= 2 && (
                      <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => setFixturesLayout('side-by-side')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            fixturesLayout === 'side-by-side'
                              ? 'bg-white text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Columns2 className="h-3.5 w-3.5" />
                          Side by Side
                        </button>
                        <button
                          type="button"
                          onClick={() => setFixturesLayout('stacked')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            fixturesLayout === 'stacked'
                              ? 'bg-white text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Rows2 className="h-3.5 w-3.5" />
                          Stacked
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Split Group Fixtures */}
                <div
                  className={`grid gap-6 ${
                    groupFilter === 'all' &&
                    fixturesLayout === 'side-by-side' &&
                    activeTournament.groupCount >= 2
                      ? 'grid-cols-1 xl:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {Array.from({ length: activeTournament.groupCount }, (_, g) => g)
                    .filter((g) => (groupFilter === 'all' ? true : groupFilter === g))
                    .map((g) => {
                      const allInGroup = activeTournament.matches.filter(
                        (m) => m.stage === 'group' && m.groupIndex === g
                      );
                      const completedInGroup = allInGroup.filter(
                        (m) => m.status === 'completed'
                      ).length;
                      const visibleInGroup = groupMatches.filter((m) => m.groupIndex === g);

                      return (
                        <div
                          key={g}
                          className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
                        >
                          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-bold text-emerald-400">
                                {isSingleTable ? '★' : GROUP_LABELS[g]}
                              </span>
                              <h3 className="text-sm font-extrabold text-white">
                                {isBilateral
                                  ? 'Series Fixtures'
                                  : isSingleTable
                                    ? 'League Matches'
                                    : `Group ${GROUP_LABELS[g]} Matches`}
                              </h3>
                            </div>
                            <span className="text-xs font-medium text-slate-400">
                              {completedInGroup} / {allInGroup.length} completed
                            </span>
                          </div>

                          {visibleInGroup.length === 0 ? (
                            <p className="py-6 text-center text-xs text-slate-500">
                              No matches match the current filter.
                            </p>
                          ) : (
                            <div
                              className={`grid grid-cols-1 gap-3 ${
                                isSingleTable || groupFilter !== 'all' || fixturesLayout === 'stacked'
                                  ? 'md:grid-cols-2 lg:grid-cols-3'
                                  : 'sm:grid-cols-2'
                              }`}
                            >
                              {visibleInGroup.map((m) => {
                                const home = activeTournament.teams.find(
                                  (t) => t.id === m.homeTeamId
                                );
                                const away = activeTournament.teams.find(
                                  (t) => t.id === m.awayTeamId
                                );
                                if (!home || !away) return null;

                                let scoreSummary = 'Not played';
                                if (m.status === 'completed') {
                                  if (activeTournament.sport === 'cricket' && m.cricket) {
                                    if (m.cricket.isTest) {
                                      const h2 = m.cricket.homeSecondInnings;
                                      const a2 = m.cricket.awaySecondInnings;
                                      const h2Text =
                                        h2 && (h2.runs > 0 || h2.wickets > 0 || h2.overs > 0)
                                          ? ` & ${h2.runs}/${h2.wickets}`
                                          : '';
                                      const a2Text =
                                        a2 && (a2.runs > 0 || a2.wickets > 0 || a2.overs > 0)
                                          ? ` & ${a2.runs}/${a2.wickets}`
                                          : '';
                                      scoreSummary = `${home.shortName} ${m.cricket.homeInnings.runs}/${m.cricket.homeInnings.wickets}${h2Text} vs ${away.shortName} ${m.cricket.awayInnings.runs}/${m.cricket.awayInnings.wickets}${a2Text}`;
                                    } else {
                                      scoreSummary = `${home.shortName} ${m.cricket.homeInnings.runs}/${m.cricket.homeInnings.wickets} (${m.cricket.homeInnings.overs}) vs ${away.shortName} ${m.cricket.awayInnings.runs}/${m.cricket.awayInnings.wickets} (${m.cricket.awayInnings.overs})`;
                                    }
                                  } else if (activeTournament.sport === 'football' && m.football) {
                                    scoreSummary = `${home.shortName} ${m.football.homeGoals} - ${m.football.awayGoals} ${away.shortName}`;
                                  }
                                }

                                const fmtBadge = getMatchFormatBadge(m);

                                return (
                                  <div
                                    key={m.id}
                                    className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 transition hover:border-slate-700"
                                  >
                                    <div>
                                      <div className="mb-2 flex items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                                            {isSingleTable
                                              ? `${m.roundLabel} • #${m.matchNumber}`
                                              : `Group ${GROUP_LABELS[g]} • #${m.matchNumber}`}
                                          </span>
                                          {fmtBadge && (
                                            <span
                                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                                m.cricket?.isTest
                                                  ? 'bg-amber-500/20 text-amber-300'
                                                  : 'bg-emerald-500/15 text-emerald-300'
                                              }`}
                                            >
                                              {fmtBadge}
                                            </span>
                                          )}
                                        </div>
                                        <span
                                          className={`text-[11px] font-semibold ${
                                            m.status === 'completed'
                                              ? 'text-emerald-400'
                                              : 'text-amber-400'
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
                                                : m.status === 'completed' &&
                                                    m.winnerId &&
                                                    m.winnerId !== 'draw'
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
                                                : m.status === 'completed' &&
                                                    m.winnerId &&
                                                    m.winnerId !== 'draw'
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
                                            🏆{' '}
                                            {formatMatchResult(
                                              m,
                                              activeTournament.teams,
                                              activeTournament.sport
                                            )}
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
                                      onClick={() => setEditingMatch(m)}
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
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {currentTab === 'super' && !isBilateral && !isSingleTable && (
              <SuperStageView
                tournament={activeTournament}
                onGenerateSuperStage={handleGenerateSuperStage}
                onGenerateKnockoutsFromSuper={handleGenerateKnockoutsFromSuper}
                onOpenMatch={(m) => setEditingMatch(m)}
              />
            )}

            {currentTab === 'knockouts' && !isBilateral && (
              <KnockoutBracketView
                tournament={activeTournament}
                onGenerateKnockouts={handleGenerateKnockouts}
                onOpenMatch={(m) => setEditingMatch(m)}
              />
            )}

            {currentTab === 'players' && <PlayerRankingsView tournament={activeTournament} />}
          </div>
        )}
      </main>

      {showCreate && (
        <CreateTournamentModal
          onClose={() => setShowCreate(false)}
          onCreate={handleCreateTournament}
        />
      )}

      {showEditTeams && activeTournament && (
        <EditTeamsModal
          tournament={activeTournament}
          onClose={() => setShowEditTeams(false)}
          onSave={handleUpdateTeams}
        />
      )}

      {showSettings && (
        <SettingsModal
          geminiApiKey={geminiApiKey}
          onSaveApiKey={handleSaveApiKey}
          cloudConfig={cloudConfig}
          onSaveCloudConfig={handleSaveCloudConfig}
          tournaments={tournaments}
          onImportTournaments={(imported) => {
            setTournaments(imported);
            if (imported[0]) setActiveId(imported[0].id);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {editingMatch && activeTournament && (
        <MatchCenterModal
          tournament={activeTournament}
          match={editingMatch}
          geminiApiKey={geminiApiKey}
          onClose={() => setEditingMatch(null)}
          onSave={handleSaveMatch}
        />
      )}
    </div>
  );
}

export default App;
