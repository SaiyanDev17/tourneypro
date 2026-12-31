import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Clipboard,
  Columns2,
  Loader2,
  Plus,
  RotateCcw,
  Rows2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CricketBatterStat,
  CricketBowlerStat,
  CricketInnings,
  FootballPlayerStat,
  Match,
  Team,
  Tournament,
} from '../types/tournament';
import {
  computeCricketMatchImpact,
  computeFootballMatchImpact,
  createId,
  formatCricketMargin,
  formatTestCricketMargin,
  getCricketFormatLabel,
  parseOversToBalls,
} from '../utils/calculations';
import {
  extractMatchFromPhoto,
  type ParsedCricketResult,
  type ParsedFootballResult,
} from '../utils/ocrParser';
import {
  buildTournamentRosterByTeam,
  matchCanonicalPlayerName,
  normalizePlayerKey,
} from '../utils/playerMatcher';

interface Props {
  tournament: Tournament;
  match: Match;
  geminiApiKey: string;
  onClose: () => void;
  onSave: (updatedMatch: Match) => void;
}

export const MatchCenterModal: React.FC<Props> = ({
  tournament,
  match,
  geminiApiKey,
  onClose,
  onSave,
}) => {
  const homeTeam = tournament.teams.find((t) => t.id === match.homeTeamId) as Team;
  const awayTeam = tournament.teams.find((t) => t.id === match.awayTeamId) as Team;

  // Cricket state
  const [maxOvers, setMaxOvers] = useState(match.cricket?.maxOvers ?? tournament.maxOvers);
  const [isTestMatch, setIsTestMatch] = useState<boolean>(Boolean(match.cricket?.isTest));
  const [battedFirst, setBattedFirst] = useState<'home' | 'away'>(
    match.cricket?.battedFirst ?? 'home'
  );
  const [homeInnings, setHomeInnings] = useState<CricketInnings>(
    match.cricket?.homeInnings ?? { runs: 0, wickets: 0, overs: tournament.maxOvers, allOut: false }
  );
  const [awayInnings, setAwayInnings] = useState<CricketInnings>(
    match.cricket?.awayInnings ?? { runs: 0, wickets: 0, overs: tournament.maxOvers, allOut: false }
  );
  const [homeSecondInnings, setHomeSecondInnings] = useState<CricketInnings>(
    match.cricket?.homeSecondInnings ?? { runs: 0, wickets: 0, overs: 0, allOut: false }
  );
  const [awaySecondInnings, setAwaySecondInnings] = useState<CricketInnings>(
    match.cricket?.awaySecondInnings ?? { runs: 0, wickets: 0, overs: 0, allOut: false }
  );
  const [resultOverride, setResultOverride] = useState<'auto' | 'draw' | 'home' | 'away'>(
    match.cricket?.resultOverride ?? 'auto'
  );
  const [batters, setBatters] = useState<CricketBatterStat[]>(match.cricket?.batters ?? []);
  const [bowlers, setBowlers] = useState<CricketBowlerStat[]>(match.cricket?.bowlers ?? []);

  // Football state
  const [homeGoals, setHomeGoals] = useState<number>(match.football?.homeGoals ?? 0);
  const [awayGoals, setAwayGoals] = useState<number>(match.football?.awayGoals ?? 0);
  const [penaltiesHome, setPenaltiesHome] = useState<number | undefined>(
    match.football?.penaltiesHome
  );
  const [penaltiesAway, setPenaltiesAway] = useState<number | undefined>(
    match.football?.penaltiesAway
  );
  const [footballPlayers, setFootballPlayers] = useState<FootballPlayerStat[]>(
    match.football?.playerStats ?? []
  );

  const [motm, setMotm] = useState<string>(
    (tournament.sport === 'cricket' ? match.cricket?.motm : match.football?.motm) ?? ''
  );
  const [autoMotm, setAutoMotm] = useState<boolean>(
    !(tournament.sport === 'cricket' ? match.cricket?.motm : match.football?.motm)
  );
  const [teamViewLayout, setTeamViewLayout] = useState<'side-by-side' | 'stacked'>('side-by-side');

  const impactRankings = useMemo(() => {
    if (tournament.sport === 'cricket') {
      return computeCricketMatchImpact(
        homeTeam,
        awayTeam,
        homeInnings,
        awayInnings,
        batters,
        bowlers,
        {
          isTest: isTestMatch,
          homeSecondInnings,
          awaySecondInnings,
          resultOverride,
        }
      );
    }
    return computeFootballMatchImpact(
      homeTeam,
      awayTeam,
      homeGoals,
      awayGoals,
      footballPlayers
    );
  }, [
    tournament.sport,
    homeTeam,
    awayTeam,
    homeInnings,
    awayInnings,
    isTestMatch,
    homeSecondInnings,
    awaySecondInnings,
    resultOverride,
    batters,
    bowlers,
    homeGoals,
    awayGoals,
    footballPlayers,
  ]);

  // Automatically assign MOTM to #1 Impact player when Auto-MOTM is enabled
  useEffect(() => {
    if (!autoMotm) return;
    const topPlayer = impactRankings[0]?.playerName ?? '';
    if (topPlayer && topPlayer !== motm) {
      setMotm(topPlayer);
    }
  }, [autoMotm, impactRankings, motm]);

  // Photo / OCR state (supports multiple pictures per match)
  interface ScannedPhoto {
    id: string;
    name: string;
    previewUrl: string;
    status: 'scanning' | 'done' | 'error';
    method?: string;
    rawText?: string;
    error?: string;
  }

  const [scannedPhotos, setScannedPhotos] = useState<ScannedPhoto[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanStatusLabel, setScanStatusLabel] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [scanError, setScanError] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [autoMatchedCount, setAutoMatchedCount] = useState(0);

  const savedRosterByTeam = useMemo(
    () => buildTournamentRosterByTeam(tournament, match.id),
    [tournament, match.id]
  );

  const hasSavedRoster =
    (savedRosterByTeam.get(homeTeam.id)?.length || 0) > 0 ||
    (savedRosterByTeam.get(awayTeam.id)?.length || 0) > 0;

  const getTeamCandidates = (
    teamId: string,
    currentBatters: CricketBatterStat[] = batters,
    currentBowlers: CricketBowlerStat[] = bowlers,
    currentFootball: FootballPlayerStat[] = footballPlayers
  ): string[] => {
    const base = savedRosterByTeam.get(teamId) || [];
    const seen = new Set(base.map(normalizePlayerKey));
    const extras: string[] = [];

    const addIfNew = (name: string) => {
      const clean = name.trim();
      const key = normalizePlayerKey(clean);
      if (clean.length >= 2 && key && !seen.has(key)) {
        seen.add(key);
        extras.push(clean);
      }
    };

    currentBatters.filter((b) => b.teamId === teamId).forEach((b) => addIfNew(b.playerName));
    currentBowlers.filter((bw) => bw.teamId === teamId).forEach((bw) => addIfNew(bw.playerName));
    currentFootball.filter((p) => p.teamId === teamId).forEach((p) => addIfNew(p.playerName));

    return [...base, ...extras];
  };

  const applyRosterMatchingToCurrent = () => {
    let fixed = 0;
    if (tournament.sport === 'cricket') {
      setBatters((prev) =>
        prev.map((b) => {
          const { matchedName, wasCorrected } = matchCanonicalPlayerName(
            b.playerName,
            savedRosterByTeam.get(b.teamId) || []
          );
          if (wasCorrected) fixed++;
          return wasCorrected ? { ...b, playerName: matchedName } : b;
        })
      );
      setBowlers((prev) =>
        prev.map((bw) => {
          const { matchedName, wasCorrected } = matchCanonicalPlayerName(
            bw.playerName,
            savedRosterByTeam.get(bw.teamId) || []
          );
          if (wasCorrected) fixed++;
          return wasCorrected ? { ...bw, playerName: matchedName } : bw;
        })
      );
    } else {
      setFootballPlayers((prev) =>
        prev.map((p) => {
          const { matchedName, wasCorrected } = matchCanonicalPlayerName(
            p.playerName,
            savedRosterByTeam.get(p.teamId) || []
          );
          if (wasCorrected) fixed++;
          return wasCorrected ? { ...p, playerName: matchedName } : p;
        })
      );
    }
    if (fixed > 0) setAutoMatchedCount((c) => c + fixed);
  };

  const normPlayerKey = (name: string) => normalizePlayerKey(name);

  const mergeBatters = (existing: CricketBatterStat[], incoming: CricketBatterStat[]) => {
    const next = [...existing];
    for (const item of incoming) {
      const idx = next.findIndex(
        (b) => normPlayerKey(b.playerName) === normPlayerKey(item.playerName) && b.teamId === item.teamId
      );
      if (idx >= 0) {
        next[idx] = { ...next[idx], ...item, id: next[idx].id };
      } else {
        next.push(item);
      }
    }
    return next;
  };

  const mergeBowlers = (existing: CricketBowlerStat[], incoming: CricketBowlerStat[]) => {
    const next = [...existing];
    for (const item of incoming) {
      const idx = next.findIndex(
        (b) => normPlayerKey(b.playerName) === normPlayerKey(item.playerName) && b.teamId === item.teamId
      );
      if (idx >= 0) {
        next[idx] = { ...next[idx], ...item, id: next[idx].id };
      } else {
        next.push(item);
      }
    }
    return next;
  };

  const mergeFootballPlayers = (
    existing: FootballPlayerStat[],
    incoming: FootballPlayerStat[]
  ) => {
    const next = [...existing];
    for (const item of incoming) {
      const idx = next.findIndex(
        (p) =>
          p.playerName.trim().toLowerCase() === item.playerName.trim().toLowerCase() &&
          p.teamId === item.teamId
      );
      if (idx >= 0) {
        next[idx] = {
          ...next[idx],
          goals: Math.max(next[idx].goals, item.goals),
          assists: Math.max(next[idx].assists, item.assists),
          saves: Math.max(next[idx].saves, item.saves),
          cleanSheet: next[idx].cleanSheet || item.cleanSheet,
          yellowCards: Math.max(next[idx].yellowCards, item.yellowCards),
          redCards: Math.max(next[idx].redCards, item.redCards),
          rating: item.rating || next[idx].rating,
          motm: next[idx].motm || item.motm,
        };
      } else {
        next.push(item);
      }
    }
    return next;
  };

  const processPhotoFiles = async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setScanning(true);
    setScanError('');

    const newEntries: ScannedPhoto[] = imageFiles.map((file) => ({
      id: createId('photo'),
      name: file.name || 'Pasted screenshot',
      previewUrl: URL.createObjectURL(file),
      status: 'scanning',
    }));

    setScannedPhotos((prev) => [...prev, ...newEntries]);

    let nextHome = { ...homeInnings };
    let nextAway = { ...awayInnings };
    let nextBatters = [...batters];
    let nextBowlers = [...bowlers];
    const unassignedQueue: Partial<CricketInnings>[] = [];

    const mergeInningsPatch = (current: CricketInnings, patch: Partial<CricketInnings>): CricketInnings => {
      const wickets = patch.wickets ?? current.wickets;
      return {
        runs: patch.runs !== undefined && patch.runs > 0 ? patch.runs : current.runs,
        wickets,
        overs: patch.overs !== undefined && patch.overs > 0 ? patch.overs : current.overs,
        allOut: patch.allOut ?? (wickets >= 10 || current.allOut),
      };
    };

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      const entry = newEntries[i];
      setScanStatusLabel(
        `Scanning photo ${i + 1} of ${imageFiles.length} (${entry.name})...`
      );
      setScanProgress(5);

      try {
        const result = await extractMatchFromPhoto(
          file,
          tournament.sport,
          homeTeam,
          awayTeam,
          geminiApiKey,
          setScanProgress
        );

        const methodLabel =
          result.method === 'gemini-vision' ? 'Gemini Vision AI' : 'Local Offline OCR';

        setScannedPhotos((prev) =>
          prev.map((p) =>
            p.id === entry.id
              ? { ...p, status: 'done', method: methodLabel, rawText: result.rawText }
              : p
          )
        );

        if (tournament.sport === 'cricket') {
          const cr = result as ParsedCricketResult;
          if (cr.homeInnings) {
            nextHome = mergeInningsPatch(nextHome, cr.homeInnings);
          }
          if (cr.awayInnings) {
            nextAway = mergeInningsPatch(nextAway, cr.awayInnings);
          }
          if (cr.unassignedInnings?.length) {
            unassignedQueue.push(...cr.unassignedInnings);
          }

          if (cr.batters.length > 0) {
            const matchedBatters = cr.batters.map((b) => {
              const candidates = getTeamCandidates(b.teamId, nextBatters, nextBowlers);
              const { matchedName, wasCorrected } = matchCanonicalPlayerName(
                b.playerName,
                candidates
              );
              if (wasCorrected) setAutoMatchedCount((c) => c + 1);
              return { ...b, playerName: matchedName };
            });
            nextBatters = mergeBatters(nextBatters, matchedBatters);
            setBatters(nextBatters);
          }
          if (cr.bowlers.length > 0) {
            const matchedBowlers = cr.bowlers.map((bw) => {
              const candidates = getTeamCandidates(bw.teamId, nextBatters, nextBowlers);
              const { matchedName, wasCorrected } = matchCanonicalPlayerName(
                bw.playerName,
                candidates
              );
              if (wasCorrected) setAutoMatchedCount((c) => c + 1);
              return { ...bw, playerName: matchedName };
            });
            nextBowlers = mergeBowlers(nextBowlers, matchedBowlers);
            setBowlers(nextBowlers);
          }
          setHomeInnings(nextHome);
          setAwayInnings(nextAway);
          if (cr.motm) setMotm(cr.motm);
        } else {
          const fb = result as ParsedFootballResult;
          if (fb.homeGoals !== undefined) setHomeGoals(fb.homeGoals);
          if (fb.awayGoals !== undefined) setAwayGoals(fb.awayGoals);
          if (fb.playerStats.length > 0) {
            const matchedPlayers = fb.playerStats.map((p) => {
              const candidates = getTeamCandidates(p.teamId);
              const { matchedName, wasCorrected } = matchCanonicalPlayerName(
                p.playerName,
                candidates
              );
              if (wasCorrected) setAutoMatchedCount((c) => c + 1);
              return { ...p, playerName: matchedName };
            });
            setFootballPlayers((prev) => mergeFootballPlayers(prev, matchedPlayers));
          }
          if (fb.motm) setMotm(fb.motm);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to scan image';
        setScanError(msg);
        setScannedPhotos((prev) =>
          prev.map((p) => (p.id === entry.id ? { ...p, status: 'error', error: msg } : p))
        );
      }
    }

    // Place any team-less innings totals into whichever side matches batter totals or is still 0
    if (tournament.sport === 'cricket' && unassignedQueue.length > 0) {
      const homeBatSum = nextBatters
        .filter((b) => b.teamId === homeTeam.id)
        .reduce((s, b) => s + b.runs, 0);
      const awayBatSum = nextBatters
        .filter((b) => b.teamId === awayTeam.id)
        .reduce((s, b) => s + b.runs, 0);

      for (const u of unassignedQueue) {
        const uRuns = u.runs ?? 0;
        if (uRuns === 0) continue;

        if (nextHome.runs === uRuns) {
          nextHome = mergeInningsPatch(nextHome, u);
        } else if (nextAway.runs === uRuns) {
          nextAway = mergeInningsPatch(nextAway, u);
        } else if (nextHome.runs === 0 && nextAway.runs > 0) {
          nextHome = mergeInningsPatch(nextHome, u);
        } else if (nextAway.runs === 0 && nextHome.runs > 0) {
          nextAway = mergeInningsPatch(nextAway, u);
        } else if (nextHome.runs === 0 && nextAway.runs === 0) {
          // Match closest to batter sums (total runs >= bat sum because of extras)
          const diffHome = Math.abs(uRuns - homeBatSum);
          const diffAway = Math.abs(uRuns - awayBatSum);
          if (diffAway < diffHome) nextAway = mergeInningsPatch(nextAway, u);
          else nextHome = mergeInningsPatch(nextHome, u);
        }
      }
      setHomeInnings(nextHome);
      setAwayInnings(nextAway);
    }

    // Fallback: if an innings total still wasn't found, estimate from batter/bowler rows
    if (tournament.sport === 'cricket') {
      const fillInningsFromRows = (teamId: string, oppTeamId: string, current: CricketInnings): CricketInnings => {
        if (current.runs > 0) return current;
        const teamBatters = nextBatters.filter((b) => b.teamId === teamId);
        const oppBowlers = nextBowlers.filter((b) => b.teamId === oppTeamId);

        const batRuns = teamBatters.reduce((sum, b) => sum + b.runs, 0);
        const bowlRuns = oppBowlers.reduce((sum, b) => sum + b.runsConceded, 0);
        const estimatedRuns = Math.max(batRuns, bowlRuns);
        if (estimatedRuns === 0) return current;

        const batWkts = teamBatters.filter((b) => b.isOut).length;
        const bowlWkts = oppBowlers.reduce((sum, b) => sum + b.wickets, 0);
        const estimatedWkts = Math.min(10, Math.max(batWkts, bowlWkts));
        const bowlBalls = oppBowlers.reduce((sum, b) => sum + parseOversToBalls(b.overs), 0);
        const estimatedOvers =
          bowlBalls > 0
            ? Number(`${Math.floor(bowlBalls / 6)}.${bowlBalls % 6}`)
            : current.overs;

        return {
          runs: estimatedRuns,
          wickets: estimatedWkts,
          overs: Math.min(maxOvers, estimatedOvers),
          allOut: estimatedWkts >= 10,
        };
      };

      setHomeInnings(fillInningsFromRows(homeTeam.id, awayTeam.id, nextHome));
      setAwayInnings(fillInningsFromRows(awayTeam.id, homeTeam.id, nextAway));
    }

    setScanning(false);
    setScanStatusLabel('');
  };

  // Support Ctrl+V paste of one or more screenshots directly in modal
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        processPhotoFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleSave = () => {
    if (tournament.sport === 'cricket') {
      const homeTotal = homeInnings.runs + (isTestMatch ? homeSecondInnings.runs : 0);
      const awayTotal = awayInnings.runs + (isTestMatch ? awaySecondInnings.runs : 0);
      let winnerId: string | 'draw' = 'draw';
      if (isTestMatch && resultOverride === 'draw') {
        winnerId = 'draw';
      } else if (isTestMatch && resultOverride === 'home') {
        winnerId = homeTeam.id;
      } else if (isTestMatch && resultOverride === 'away') {
        winnerId = awayTeam.id;
      } else if (homeTotal > awayTotal) {
        winnerId = homeTeam.id;
      } else if (awayTotal > homeTotal) {
        winnerId = awayTeam.id;
      }

      const resolvedFormat = getCricketFormatLabel(maxOvers, isTestMatch);
      onSave({
        ...match,
        formatLabel:
          isTestMatch
            ? 'TEST'
            : resolvedFormat === 'Custom'
              ? `${maxOvers} OV`
              : resolvedFormat,
        status: 'completed',
        winnerId,
        cricket: {
          maxOvers: isTestMatch ? Math.max(90, maxOvers) : maxOvers,
          format: resolvedFormat,
          isTest: isTestMatch,
          battedFirst,
          homeInnings,
          awayInnings,
          ...(isTestMatch
            ? {
                homeSecondInnings,
                awaySecondInnings,
                resultOverride,
              }
            : {}),
          batters: batters.filter((b) => b.playerName.trim() !== ''),
          bowlers: bowlers.filter((b) => b.playerName.trim() !== ''),
          motm: motm.trim() || undefined,
        },
      });
    } else {
      let winnerId: string | 'draw' = 'draw';
      if (homeGoals > awayGoals) winnerId = homeTeam.id;
      else if (awayGoals > homeGoals) winnerId = awayTeam.id;
      else if (
        match.stage !== 'group' &&
        match.stage !== 'super' &&
        penaltiesHome !== undefined &&
        penaltiesAway !== undefined
      ) {
        if (penaltiesHome > penaltiesAway) winnerId = homeTeam.id;
        else if (penaltiesAway > penaltiesHome) winnerId = awayTeam.id;
      }

      const motmClean = motm.trim().toLowerCase();
      onSave({
        ...match,
        status: 'completed',
        winnerId,
        football: {
          homeGoals,
          awayGoals,
          penaltiesHome,
          penaltiesAway,
          playerStats: footballPlayers
            .filter((p) => p.playerName.trim() !== '')
            .map((p) => ({
              ...p,
              motm: motmClean !== '' ? p.playerName.trim().toLowerCase() === motmClean : p.motm,
            })),
          motm: motm.trim() || undefined,
        },
      });
    }
  };

  const addBatter = (teamId: string) => {
    setBatters((prev) => [
      ...prev,
      {
        id: createId('bat'),
        playerName: '',
        teamId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: true,
      },
    ]);
  };

  const addBowler = (teamId: string) => {
    setBowlers((prev) => [
      ...prev,
      {
        id: createId('bowl'),
        playerName: '',
        teamId,
        overs: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
      },
    ]);
  };

  const addFootballPlayer = (teamId: string) => {
    setFootballPlayers((prev) => [
      ...prev,
      {
        id: createId('fp'),
        playerName: '',
        teamId,
        goals: 0,
        assists: 0,
        saves: 0,
        cleanSheet: false,
        yellowCards: 0,
        redCards: 0,
        rating: 7.0,
        motm: false,
      },
    ]);
  };

  if (!homeTeam || !awayTeam) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
      <div
        className={`max-h-[94vh] w-full overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl transition-all ${
          teamViewLayout === 'side-by-side' ? 'max-w-7xl' : 'max-w-5xl'
        }`}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-6 py-4 backdrop-blur">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              <span>{match.roundLabel} • Match #{match.matchNumber}</span>
              {tournament.sport === 'cricket' && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    isTestMatch
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {isTestMatch ? 'TEST MATCH' : match.formatLabel || `${maxOvers} OV`}
                </span>
              )}
            </div>
            <h2 className="text-lg font-extrabold text-white">
              {homeTeam.name} vs {awayTeam.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Photo / Screenshot Auto-Extractor (Multi-photo + Drag & Drop) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                processPhotoFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-2xl border p-4 transition ${
              isDragging
                ? 'border-indigo-400 bg-indigo-950/60 ring-2 ring-indigo-400/40'
                : 'border-indigo-500/30 bg-gradient-to-br from-indigo-950/40 via-slate-950 to-slate-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
                  <Camera className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    Scan Scorecard / Match Photos
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                      <Sparkles className="h-3 w-3" />
                      {geminiApiKey ? 'Gemini Vision AI' : 'Built-in Local OCR'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Select or drop multiple photos (e.g. Batting, Bowling, Summary), or press{' '}
                    <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                      Ctrl+V
                    </kbd>{' '}
                    to paste.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScannedPhotos([]);
                    setScanError('');
                    setAutoMatchedCount(0);
                    if (tournament.sport === 'cricket') {
                      setHomeInnings({ runs: 0, wickets: 0, overs: maxOvers, allOut: false });
                      setAwayInnings({ runs: 0, wickets: 0, overs: maxOvers, allOut: false });
                      setBatters([]);
                      setBowlers([]);
                    } else {
                      setHomeGoals(0);
                      setAwayGoals(0);
                      setFootballPlayers([]);
                    }
                    setMotm('');
                  }}
                  title="Clear all scores & players in this match before re-scanning"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Stats
                </button>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 hover:bg-indigo-400">
                  <Upload className="h-4 w-4" />
                  Upload Photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        processPhotoFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {scanning && (
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-900/90 px-4 py-2.5 text-xs text-indigo-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {scanStatusLabel || 'Extracting scores & player stats...'} {scanProgress}%
                </span>
              </div>
            )}

            {scanError && (
              <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
                {scanError}
              </div>
            )}

            {scannedPhotos.length > 0 && (
              <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {scannedPhotos.length} photo{scannedPhotos.length > 1 ? 's' : ''} attached —{' '}
                      {tournament.sport === 'cricket'
                        ? `${batters.length} batters, ${bowlers.length} bowlers loaded below`
                        : `${footballPlayers.length} players loaded below`}
                    </span>
                    {autoMatchedCount > 0 && (
                      <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                        ✨ Auto-corrected {autoMatchedCount} name{autoMatchedCount > 1 ? 's' : ''} from saved roster
                      </span>
                    )}
                  </div>
                  {scannedPhotos.some((p) => p.rawText) && (
                    <button
                      type="button"
                      onClick={() => setShowRawText((s) => !s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                    >
                      <Clipboard className="h-3 w-3" />
                      {showRawText ? 'Hide Raw Text' : 'View Raw Text'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  {scannedPhotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="group relative flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/90 p-1.5 pr-7"
                    >
                      <img
                        src={photo.previewUrl}
                        alt={photo.name}
                        className="h-11 w-16 rounded-lg object-cover ring-1 ring-slate-700"
                      />
                      <div className="max-w-[130px] text-[11px]">
                        <div className="truncate font-semibold text-slate-200">
                          #{idx + 1} {photo.name}
                        </div>
                        <div
                          className={
                            photo.status === 'done'
                              ? 'text-emerald-400'
                              : photo.status === 'error'
                                ? 'text-rose-400'
                                : 'text-indigo-300'
                          }
                        >
                          {photo.status === 'done'
                            ? photo.method || 'Done'
                            : photo.status === 'error'
                              ? 'Error'
                              : 'Scanning...'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setScannedPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                        }
                        title="Remove photo"
                        className="absolute right-1.5 top-1.5 rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showRawText && scannedPhotos.some((p) => p.rawText) && (
              <pre className="mt-2 max-h-40 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-400">
                {scannedPhotos
                  .filter((p) => p.rawText)
                  .map((p, i) => `--- Photo #${i + 1}: ${p.name} ---\n${p.rawText}`)
                  .join('\n\n')}
              </pre>
            )}
          </div>

          {/* Score Entry Section */}
          {tournament.sport === 'cricket' ? (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Home Innings */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: homeTeam.color }}
                      />
                      {homeTeam.name} Innings
                      <button
                        type="button"
                        onClick={() => setBattedFirst('home')}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                          battedFirst === 'home'
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {battedFirst === 'home' ? 'Batted 1st' : 'Set Batted 1st'}
                      </button>
                    </div>
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        checked={homeInnings.allOut}
                        onChange={(e) =>
                          setHomeInnings({
                            ...homeInnings,
                            allOut: e.target.checked,
                            wickets: e.target.checked ? 10 : homeInnings.wickets,
                          })
                        }
                        className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                      />
                      All Out (NRR full overs)
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Runs</label>
                      <input
                        type="number"
                        min={0}
                        value={homeInnings.runs}
                        onChange={(e) =>
                          setHomeInnings({ ...homeInnings, runs: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Wickets</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={homeInnings.wickets}
                        onChange={(e) => {
                          const w = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                          setHomeInnings({ ...homeInnings, wickets: w, allOut: w === 10 });
                        }}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Overs (e.g. 19.4)</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={isTestMatch ? 300 : maxOvers}
                        value={homeInnings.overs}
                        onChange={(e) =>
                          setHomeInnings({ ...homeInnings, overs: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  {isTestMatch && (
                    <div className="mt-3 border-t border-slate-800/80 pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          2nd Innings
                        </span>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <input
                            type="checkbox"
                            checked={homeSecondInnings.allOut}
                            onChange={(e) =>
                              setHomeSecondInnings({
                                ...homeSecondInnings,
                                allOut: e.target.checked,
                                wickets: e.target.checked ? 10 : homeSecondInnings.wickets,
                              })
                            }
                            className="rounded border-slate-700 bg-slate-900 text-amber-500"
                          />
                          All Out
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <input
                          type="number"
                          min={0}
                          placeholder="Runs"
                          value={homeSecondInnings.runs}
                          onChange={(e) =>
                            setHomeSecondInnings({ ...homeSecondInnings, runs: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                        <input
                          type="number"
                          min={0}
                          max={10}
                          placeholder="Wkts"
                          value={homeSecondInnings.wickets}
                          onChange={(e) => {
                            const w = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                            setHomeSecondInnings({ ...homeSecondInnings, wickets: w, allOut: w === 10 });
                          }}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={300}
                          placeholder="Overs"
                          value={homeSecondInnings.overs}
                          onChange={(e) =>
                            setHomeSecondInnings({ ...homeSecondInnings, overs: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="mt-1.5 text-right font-mono text-[11px] font-semibold text-amber-300">
                        Total: {homeInnings.runs + homeSecondInnings.runs} runs
                      </div>
                    </div>
                  )}
                </div>

                {/* Away Innings */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: awayTeam.color }}
                      />
                      {awayTeam.name} Innings
                      <button
                        type="button"
                        onClick={() => setBattedFirst('away')}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                          battedFirst === 'away'
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {battedFirst === 'away' ? 'Batted 1st' : 'Set Batted 1st'}
                      </button>
                    </div>
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        checked={awayInnings.allOut}
                        onChange={(e) =>
                          setAwayInnings({
                            ...awayInnings,
                            allOut: e.target.checked,
                            wickets: e.target.checked ? 10 : awayInnings.wickets,
                          })
                        }
                        className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                      />
                      All Out (NRR full overs)
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Runs</label>
                      <input
                        type="number"
                        min={0}
                        value={awayInnings.runs}
                        onChange={(e) =>
                          setAwayInnings({ ...awayInnings, runs: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Wickets</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={awayInnings.wickets}
                        onChange={(e) => {
                          const w = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                          setAwayInnings({ ...awayInnings, wickets: w, allOut: w === 10 });
                        }}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Overs (e.g. 19.4)</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={isTestMatch ? 300 : maxOvers}
                        value={awayInnings.overs}
                        onChange={(e) =>
                          setAwayInnings({ ...awayInnings, overs: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base font-bold text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  {isTestMatch && (
                    <div className="mt-3 border-t border-slate-800/80 pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          2nd Innings
                        </span>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <input
                            type="checkbox"
                            checked={awaySecondInnings.allOut}
                            onChange={(e) =>
                              setAwaySecondInnings({
                                ...awaySecondInnings,
                                allOut: e.target.checked,
                                wickets: e.target.checked ? 10 : awaySecondInnings.wickets,
                              })
                            }
                            className="rounded border-slate-700 bg-slate-900 text-amber-500"
                          />
                          All Out
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <input
                          type="number"
                          min={0}
                          placeholder="Runs"
                          value={awaySecondInnings.runs}
                          onChange={(e) =>
                            setAwaySecondInnings({ ...awaySecondInnings, runs: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                        <input
                          type="number"
                          min={0}
                          max={10}
                          placeholder="Wkts"
                          value={awaySecondInnings.wickets}
                          onChange={(e) => {
                            const w = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                            setAwaySecondInnings({ ...awaySecondInnings, wickets: w, allOut: w === 10 });
                          }}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={300}
                          placeholder="Overs"
                          value={awaySecondInnings.overs}
                          onChange={(e) =>
                            setAwaySecondInnings({ ...awaySecondInnings, overs: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-500"
                        />
                      </div>
                      <div className="mt-1.5 text-right font-mono text-[11px] font-semibold text-amber-300">
                        Total: {awayInnings.runs + awaySecondInnings.runs} runs
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {(homeInnings.runs > 0 ||
                awayInnings.runs > 0 ||
                homeSecondInnings.runs > 0 ||
                awaySecondInnings.runs > 0) && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-bold text-emerald-300">
                  <span>🏆</span>
                  <span>
                    {isTestMatch
                      ? formatTestCricketMargin(
                          homeTeam,
                          awayTeam,
                          homeInnings,
                          awayInnings,
                          homeSecondInnings,
                          awaySecondInnings,
                          battedFirst,
                          resultOverride
                        )
                      : formatCricketMargin(
                          homeTeam,
                          awayTeam,
                          homeInnings.runs,
                          homeInnings.wickets,
                          awayInnings.runs,
                          awayInnings.wickets,
                          battedFirst
                        )}
                  </span>
                </div>
              )}

              {/* Match Max Overs / Test Options & Impact-Calculated MOTM */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="space-y-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs font-semibold text-amber-300">
                    <input
                      type="checkbox"
                      checked={isTestMatch}
                      onChange={(e) => setIsTestMatch(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-amber-500"
                    />
                    Test Match (2 Innings • No NRR)
                  </label>
                  {isTestMatch ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-400">
                        Test Match Result
                      </label>
                      <select
                        value={resultOverride}
                        onChange={(e) =>
                          setResultOverride(e.target.value as 'auto' | 'draw' | 'home' | 'away')
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                      >
                        <option value="auto">Auto (by total runs)</option>
                        <option value="draw">Match Drawn</option>
                        <option value="home">{homeTeam.name} Won</option>
                        <option value="away">{awayTeam.name} Won</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-400">
                        Match Overs Quota
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={maxOvers}
                        onChange={(e) => setMaxOvers(Math.max(1, Number(e.target.value) || 20))}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="lg:col-span-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      Man of the Match (Calculated by Impact)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoMotm(true);
                        if (impactRankings[0]) setMotm(impactRankings[0].playerName);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        autoMotm
                          ? 'bg-amber-500 text-slate-950'
                          : 'border border-amber-500/40 text-amber-300 hover:bg-amber-500/20'
                      }`}
                    >
                      {autoMotm ? 'Auto by Impact: ON' : 'Use Top Impact'}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={motm}
                    onChange={(e) => {
                      setAutoMotm(false);
                      setMotm(e.target.value);
                    }}
                    placeholder="Auto-picks #1 Impact player once stats load..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-amber-400"
                  />

                  {impactRankings.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {impactRankings.slice(0, 3).map((imp, idx) => {
                        const selected = motm.trim().toLowerCase() === imp.playerName.toLowerCase();
                        return (
                          <button
                            key={imp.key}
                            type="button"
                            onClick={() => {
                              setAutoMotm(idx === 0);
                              setMotm(imp.playerName);
                            }}
                            className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                              selected
                                ? 'border-amber-400 bg-amber-500/20 text-white'
                                : 'border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <span>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                            <div>
                              <div className="font-bold">
                                {imp.playerName}{' '}
                                <span className="text-[10px] text-slate-400">({imp.teamShort})</span>
                              </div>
                              <div className="text-[10px] text-amber-300">
                                {imp.impactScore} Impact • {imp.summary}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Team Lists View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3">
                <div className="text-xs font-bold text-white">
                  Team Scorecards ({homeTeam.shortName} &amp; {awayTeam.shortName})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasSavedRoster && (
                    <button
                      type="button"
                      onClick={applyRosterMatchingToCurrent}
                      title="Correct OCR player names using previously saved names from earlier matches"
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/20"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Match Saved Names
                    </button>
                  )}
                  {batters.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBatters((prev) =>
                          prev.map((b) => ({
                            ...b,
                            balls: b.runs,
                            fours: b.balls,
                            sixes: b.fours,
                            runs: b.sixes,
                          }))
                        )
                      }
                      title="Shift previously scanned rows from R/B/4/6 into B/4/6/R"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                    >
                      Fix Cols (R,B,4,6 → B,4,6,R)
                    </button>
                  )}

                  <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-0.5">
                    <button
                      type="button"
                      onClick={() => setTeamViewLayout('side-by-side')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        teamViewLayout === 'side-by-side'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Side by Side
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeamViewLayout('stacked')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        teamViewLayout === 'stacked'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Rows2 className="h-3.5 w-3.5" />
                      Stacked
                    </button>
                  </div>
                </div>
              </div>

              {/* Separate Team Cards (Side by Side or Stacked) */}
              <div
                className={`grid gap-5 ${
                  teamViewLayout === 'side-by-side' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {[
                  { team: homeTeam, oppTeam: awayTeam, innings: homeInnings },
                  { team: awayTeam, oppTeam: homeTeam, innings: awayInnings },
                ].map(({ team, oppTeam, innings }) => {
                  const teamBatters = batters.filter((b) => b.teamId === team.id);
                  const teamBowlers = bowlers.filter((bw) => bw.teamId === team.id);

                  return (
                    <div
                      key={team.id}
                      className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4"
                    >
                      {/* Team Card Header */}
                      <datalist id={`roster-${team.id}`}>
                        {getTeamCandidates(team.id).map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <h3 className="text-sm font-extrabold text-white">{team.name}</h3>
                          <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                            {innings.runs}/{innings.wickets} ({innings.overs})
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => addBatter(team.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Plus className="h-3 w-3" /> Batter
                          </button>
                          <button
                            type="button"
                            onClick={() => addBowler(team.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Plus className="h-3 w-3" /> Bowler
                          </button>
                        </div>
                      </div>

                      {/* Team Batting Sub-Table */}
                      <div>
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          {team.shortName} Batting ({teamBatters.length})
                        </div>
                        {teamBatters.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-800 py-3 text-center text-[11px] text-slate-500">
                            No {team.name} batters yet.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-[10px] uppercase text-slate-400">
                                <tr>
                                  <th className="py-1.5 pr-1.5">Player</th>
                                  <th className="px-1 py-1.5 text-center">B</th>
                                  <th className="px-1 py-1.5 text-center">4s</th>
                                  <th className="px-1 py-1.5 text-center">6s</th>
                                  <th className="px-1 py-1.5 text-center text-white">R</th>
                                  <th className="px-1.5 py-1.5 text-right text-emerald-400">SR</th>
                                  <th className="px-1 py-1.5 text-center">Out</th>
                                  <th className="py-1.5 pl-1"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {teamBatters.map((b) => {
                                  const sr =
                                    b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                                  return (
                                    <tr key={b.id}>
                                      <td className="py-1 pr-1.5">
                                        <input
                                          type="text"
                                          list={`roster-${team.id}`}
                                          value={b.playerName}
                                          onChange={(e) =>
                                            setBatters((prev) =>
                                              prev.map((x) =>
                                                x.id === b.id
                                                  ? { ...x, playerName: e.target.value }
                                                  : x
                                              )
                                            )
                                          }
                                          placeholder="Name"
                                          className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none sm:w-32"
                                        />
                                      </td>
                                      {(['balls', 'fours', 'sixes', 'runs'] as const).map((field) => (
                                        <td key={field} className="px-1 py-1">
                                          <input
                                            type="number"
                                            min={0}
                                            value={b[field]}
                                            onChange={(e) =>
                                              setBatters((prev) =>
                                                prev.map((x) =>
                                                  x.id === b.id
                                                    ? { ...x, [field]: Number(e.target.value) || 0 }
                                                    : x
                                                )
                                              )
                                            }
                                            className="w-11 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-center text-xs text-white outline-none"
                                          />
                                        </td>
                                      ))}
                                      <td className="px-1.5 py-1 text-right font-mono text-[11px] font-semibold text-emerald-400">
                                        {sr}
                                      </td>
                                      <td className="px-1 py-1 text-center">
                                        <input
                                          type="checkbox"
                                          checked={b.isOut}
                                          onChange={(e) =>
                                            setBatters((prev) =>
                                              prev.map((x) =>
                                                x.id === b.id ? { ...x, isOut: e.target.checked } : x
                                              )
                                            )
                                          }
                                        />
                                      </td>
                                      <td className="whitespace-nowrap py-1 pl-1 text-right">
                                        <button
                                          type="button"
                                          title={`Move to ${oppTeam.shortName}`}
                                          onClick={() =>
                                            setBatters((prev) =>
                                              prev.map((x) =>
                                                x.id === b.id ? { ...x, teamId: oppTeam.id } : x
                                              )
                                            )
                                          }
                                          className="mr-0.5 rounded p-1 text-slate-500 hover:text-sky-400"
                                        >
                                          <ArrowLeftRight className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setBatters((prev) => prev.filter((x) => x.id !== b.id))
                                          }
                                          className="rounded p-1 text-slate-500 hover:text-rose-400"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {/* Team Bowling Sub-Table */}
                      <div>
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
                          {team.shortName} Bowling ({teamBowlers.length})
                        </div>
                        {teamBowlers.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-800 py-3 text-center text-[11px] text-slate-500">
                            No {team.name} bowlers yet.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="text-[10px] uppercase text-slate-400">
                                <tr>
                                  <th className="py-1.5 pr-1.5">Bowler</th>
                                  <th className="px-1 py-1.5 text-center">O</th>
                                  <th className="px-1 py-1.5 text-center">M</th>
                                  <th className="px-1 py-1.5 text-center">R</th>
                                  <th className="px-1 py-1.5 text-center">W</th>
                                  <th className="px-1 py-1.5 text-right text-amber-300">Eco</th>
                                  <th className="px-1 py-1.5 text-right text-sky-400">Avg</th>
                                  <th className="px-1 py-1.5 text-right text-slate-300">SR</th>
                                  <th className="py-1.5 pl-1"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {teamBowlers.map((bw) => {
                                  const balls = parseOversToBalls(bw.overs);
                                  const eco =
                                    balls > 0
                                      ? (bw.runsConceded / (balls / 6)).toFixed(2)
                                      : '0.00';
                                  const avg =
                                    bw.wickets > 0
                                      ? (bw.runsConceded / bw.wickets).toFixed(2)
                                      : '-';
                                  const sr =
                                    bw.wickets > 0 && balls > 0
                                      ? (balls / bw.wickets).toFixed(1)
                                      : '-';

                                  return (
                                    <tr key={bw.id}>
                                      <td className="py-1 pr-1.5">
                                        <input
                                          type="text"
                                          list={`roster-${team.id}`}
                                          value={bw.playerName}
                                          onChange={(e) =>
                                            setBowlers((prev) =>
                                              prev.map((x) =>
                                                x.id === bw.id
                                                  ? { ...x, playerName: e.target.value }
                                                  : x
                                              )
                                            )
                                          }
                                          placeholder="Bowler"
                                          className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none sm:w-32"
                                        />
                                      </td>
                                      <td className="px-1 py-1">
                                        <input
                                          type="number"
                                          step="0.1"
                                          min={0}
                                          value={bw.overs}
                                          onChange={(e) =>
                                            setBowlers((prev) =>
                                              prev.map((x) =>
                                                x.id === bw.id
                                                  ? { ...x, overs: Number(e.target.value) || 0 }
                                                  : x
                                              )
                                            )
                                          }
                                          className="w-12 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-center text-xs text-white outline-none"
                                        />
                                      </td>
                                      {(['maidens', 'runsConceded', 'wickets'] as const).map(
                                        (field) => (
                                          <td key={field} className="px-1 py-1">
                                            <input
                                              type="number"
                                              min={0}
                                              value={bw[field]}
                                              onChange={(e) =>
                                                setBowlers((prev) =>
                                                  prev.map((x) =>
                                                    x.id === bw.id
                                                      ? {
                                                          ...x,
                                                          [field]: Number(e.target.value) || 0,
                                                        }
                                                      : x
                                                  )
                                                )
                                              }
                                              className="w-11 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-center text-xs text-white outline-none"
                                            />
                                          </td>
                                        )
                                      )}
                                      <td className="px-1 py-1 text-right font-mono text-[11px] font-semibold text-amber-300">
                                        {eco}
                                      </td>
                                      <td className="px-1 py-1 text-right font-mono text-[11px] font-semibold text-sky-400">
                                        {avg}
                                      </td>
                                      <td className="px-1 py-1 text-right font-mono text-[11px] text-slate-300">
                                        {sr}
                                      </td>
                                      <td className="whitespace-nowrap py-1 pl-1 text-right">
                                        <button
                                          type="button"
                                          title={`Move to ${oppTeam.shortName}`}
                                          onClick={() =>
                                            setBowlers((prev) =>
                                              prev.map((x) =>
                                                x.id === bw.id ? { ...x, teamId: oppTeam.id } : x
                                              )
                                            )
                                          }
                                          className="mr-0.5 rounded p-1 text-slate-500 hover:text-sky-400"
                                        >
                                          <ArrowLeftRight className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setBowlers((prev) => prev.filter((x) => x.id !== bw.id))
                                          }
                                          className="rounded p-1 text-slate-500 hover:text-rose-400"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Football Scoreline */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5">
                <div className="grid grid-cols-3 items-center gap-4 text-center">
                  <div>
                    <div className="mb-2 flex items-center justify-center gap-2 font-bold text-white">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: homeTeam.color }}
                      />
                      {homeTeam.name}
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={homeGoals}
                      onChange={(e) => setHomeGoals(Math.max(0, Number(e.target.value) || 0))}
                      className="mx-auto w-24 rounded-xl border border-slate-700 bg-slate-900 py-3 text-center text-2xl font-extrabold text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="text-sm font-bold uppercase tracking-widest text-slate-500">
                    VS
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-center gap-2 font-bold text-white">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: awayTeam.color }}
                      />
                      {awayTeam.name}
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={awayGoals}
                      onChange={(e) => setAwayGoals(Math.max(0, Number(e.target.value) || 0))}
                      className="mx-auto w-24 rounded-xl border border-slate-700 bg-slate-900 py-3 text-center text-2xl font-extrabold text-white outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {match.stage !== 'group' && match.stage !== 'super' && homeGoals === awayGoals && (
                  <div className="mt-4 border-t border-slate-800 pt-4 text-center">
                    <div className="mb-2 text-xs font-semibold text-amber-400">
                      Knockout Draw — Enter Penalty Shootout Score
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <input
                        type="number"
                        min={0}
                        value={penaltiesHome ?? 0}
                        onChange={(e) => setPenaltiesHome(Number(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-center text-sm font-bold text-white"
                      />
                      <span className="text-xs text-slate-500">PENS</span>
                      <input
                        type="number"
                        min={0}
                        value={penaltiesAway ?? 0}
                        onChange={(e) => setPenaltiesAway(Number(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-center text-sm font-bold text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Football Impact MOTM Card */}
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    Man of the Match (Calculated by Impact)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoMotm(true);
                      if (impactRankings[0]) setMotm(impactRankings[0].playerName);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      autoMotm
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-amber-500/40 text-amber-300 hover:bg-amber-500/20'
                    }`}
                  >
                    {autoMotm ? 'Auto by Impact: ON' : 'Use Top Impact'}
                  </button>
                </div>

                <input
                  type="text"
                  value={motm}
                  onChange={(e) => {
                    setAutoMotm(false);
                    setMotm(e.target.value);
                  }}
                  placeholder="Auto-picks #1 Impact player once stats load..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-amber-400"
                />

                {impactRankings.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {impactRankings.slice(0, 3).map((imp, idx) => {
                      const selected = motm.trim().toLowerCase() === imp.playerName.toLowerCase();
                      return (
                        <button
                          key={imp.key}
                          type="button"
                          onClick={() => {
                            setAutoMotm(idx === 0);
                            setMotm(imp.playerName);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                            selected
                              ? 'border-amber-400 bg-amber-500/20 text-white'
                              : 'border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                          <div>
                            <div className="font-bold">
                              {imp.playerName}{' '}
                              <span className="text-[10px] text-slate-400">({imp.teamShort})</span>
                            </div>
                            <div className="text-[10px] text-amber-300">
                              {imp.impactScore} Impact • {imp.summary}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Team Lists View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3">
                <div className="text-xs font-bold text-white">
                  Player Performances ({homeTeam.shortName} &amp; {awayTeam.shortName})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasSavedRoster && (
                    <button
                      type="button"
                      onClick={applyRosterMatchingToCurrent}
                      title="Correct OCR player names using previously saved names from earlier matches"
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/20"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Match Saved Names
                    </button>
                  )}
                  <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTeamViewLayout('side-by-side')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      teamViewLayout === 'side-by-side'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Side by Side
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamViewLayout('stacked')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      teamViewLayout === 'stacked'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Rows2 className="h-3.5 w-3.5" />
                    Stacked
                  </button>
                  </div>
                </div>
              </div>

              {/* Separate Football Team Cards */}
              <div
                className={`grid gap-5 ${
                  teamViewLayout === 'side-by-side' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {[
                  { team: homeTeam, oppTeam: awayTeam, goals: homeGoals },
                  { team: awayTeam, oppTeam: homeTeam, goals: awayGoals },
                ].map(({ team, oppTeam, goals }) => {
                  const list = footballPlayers.filter((p) => p.teamId === team.id);
                  return (
                    <div
                      key={team.id}
                      className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4"
                    >
                      <datalist id={`roster-${team.id}`}>
                        {getTeamCandidates(team.id).map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <h3 className="text-sm font-extrabold text-white">{team.name}</h3>
                          <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                            {goals} Goals
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => addFootballPlayer(team.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <Plus className="h-3 w-3" /> Player
                        </button>
                      </div>

                      {list.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-800 py-4 text-center text-[11px] text-slate-500">
                          No {team.name} players yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="text-[10px] uppercase text-slate-400">
                              <tr>
                                <th className="py-1.5 pr-1.5">Player</th>
                                <th className="px-1 py-1.5 text-center">G</th>
                                <th className="px-1 py-1.5 text-center">A</th>
                                <th className="px-1 py-1.5 text-center">Sv</th>
                                <th className="px-1 py-1.5 text-center">CS</th>
                                <th className="px-1 py-1.5 text-center">Rat</th>
                                <th className="py-1.5 pl-1"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60">
                              {list.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-1 pr-1.5">
                                    <input
                                      type="text"
                                      list={`roster-${team.id}`}
                                      value={p.playerName}
                                      onChange={(e) =>
                                        setFootballPlayers((prev) =>
                                          prev.map((x) =>
                                            x.id === p.id
                                              ? { ...x, playerName: e.target.value }
                                              : x
                                          )
                                        )
                                      }
                                      placeholder="Name"
                                      className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none sm:w-32"
                                    />
                                  </td>
                                  {(['goals', 'assists', 'saves'] as const).map((field) => (
                                    <td key={field} className="px-1 py-1">
                                      <input
                                        type="number"
                                        min={0}
                                        value={p[field]}
                                        onChange={(e) =>
                                          setFootballPlayers((prev) =>
                                            prev.map((x) =>
                                              x.id === p.id
                                                ? { ...x, [field]: Number(e.target.value) || 0 }
                                                : x
                                            )
                                          )
                                        }
                                        className="w-11 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-center text-xs text-white outline-none"
                                      />
                                    </td>
                                  ))}
                                  <td className="px-1 py-1 text-center">
                                    <input
                                      type="checkbox"
                                      checked={p.cleanSheet}
                                      onChange={(e) =>
                                        setFootballPlayers((prev) =>
                                          prev.map((x) =>
                                            x.id === p.id
                                              ? { ...x, cleanSheet: e.target.checked }
                                              : x
                                          )
                                        )
                                      }
                                    />
                                  </td>
                                  <td className="px-1 py-1">
                                    <input
                                      type="number"
                                      step="0.1"
                                      min={1}
                                      max={10}
                                      value={p.rating}
                                      onChange={(e) =>
                                        setFootballPlayers((prev) =>
                                          prev.map((x) =>
                                            x.id === p.id
                                              ? { ...x, rating: Number(e.target.value) || 7.0 }
                                              : x
                                          )
                                        )
                                      }
                                      className="w-12 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-center text-xs text-white outline-none"
                                    />
                                  </td>
                                  <td className="whitespace-nowrap py-1 pl-1 text-right">
                                    <button
                                      type="button"
                                      title={`Move to ${oppTeam.shortName}`}
                                      onClick={() =>
                                        setFootballPlayers((prev) =>
                                          prev.map((x) =>
                                            x.id === p.id ? { ...x, teamId: oppTeam.id } : x
                                          )
                                        )
                                      }
                                      className="mr-0.5 rounded p-1 text-slate-500 hover:text-sky-400"
                                    >
                                      <ArrowLeftRight className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFootballPlayers((prev) =>
                                          prev.filter((x) => x.id !== p.id)
                                        )
                                      }
                                      className="rounded p-1 text-slate-500 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Save Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
            >
              Save Match & Update Tables
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
