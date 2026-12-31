import type {
  BilateralConfig,
  CricketBatterStat,
  CricketBowlerStat,
  CricketInnings,
  CricketMatchData,
  CricketMatchFormat,
  CricketPlayerRanking,
  CricketStandingRow,
  FootballPlayerRanking,
  FootballPlayerStat,
  FootballStandingRow,
  GroupCountOption,
  Match,
  SportType,
  SuperStageConfig,
  SuperStageEndMode,
  Team,
  TeamCountOption,
  Tournament,
} from '../types/tournament';
import {
  buildTournamentRosterByTeam,
  matchCanonicalPlayerName,
  normalizePlayerKey,
} from './playerMatcher';

export const TEAM_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#06b6d4', '#f97316',
  '#84cc16', '#14b8a6', '#6366f1', '#eab308',
  '#f43f5e', '#0ea5e9', '#a855f7', '#22c55e',
];

export const GROUP_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function createId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Converts cricket overs notation (e.g. 19.4 = 19 overs 4 balls) to total balls.
 */
export function parseOversToBalls(overs: number): number {
  if (!Number.isFinite(overs) || overs <= 0) return 0;
  const whole = Math.floor(overs);
  const decimalPart = Math.round((overs - whole) * 10);
  const balls = Math.min(5, Math.max(0, decimalPart));
  return whole * 6 + balls;
}

/**
 * Converts total balls back to cricket overs display (e.g. 118 balls -> "19.4").
 */
export function ballsToOversDisplay(totalBalls: number): string {
  if (!Number.isFinite(totalBalls) || totalBalls <= 0) return '0.0';
  const whole = Math.floor(totalBalls / 6);
  const rem = totalBalls % 6;
  return `${whole}.${rem}`;
}

export function formatCricketMargin(
  homeTeam: Team,
  awayTeam: Team,
  homeRuns: number,
  homeWickets: number,
  awayRuns: number,
  awayWickets: number,
  battedFirst: 'home' | 'away' = 'home'
): string {
  if (homeRuns === awayRuns) return 'Match Tied';

  const firstTeam = battedFirst === 'home' ? homeTeam : awayTeam;
  const secondTeam = battedFirst === 'home' ? awayTeam : homeTeam;
  const firstRuns = battedFirst === 'home' ? homeRuns : awayRuns;
  const secondRuns = battedFirst === 'home' ? awayRuns : homeRuns;
  const secondWickets = battedFirst === 'home' ? awayWickets : homeWickets;

  if (firstRuns > secondRuns) {
    const diff = firstRuns - secondRuns;
    return `${firstTeam.name} won by ${diff} run${diff === 1 ? '' : 's'}`;
  }

  const wktsLeft = Math.max(1, 10 - secondWickets);
  return `${secondTeam.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
}

export function getCricketFormatLabel(maxOvers: number, isTest?: boolean): CricketMatchFormat {
  if (isTest) return 'Test';
  if (maxOvers === 5) return 'T5';
  if (maxOvers === 10) return 'T10';
  if (maxOvers === 20) return 'T20';
  if (maxOvers === 50) return 'ODI';
  return 'Custom';
}

export function getMatchFormatBadge(match: Match): string {
  if (match.formatLabel) return match.formatLabel;
  if (match.cricket?.isTest) return 'TEST';
  if (match.cricket) return `${match.cricket.maxOvers} OV`;
  return '';
}

export function getCricketTotalRuns(cricket: CricketMatchData, side: 'home' | 'away'): number {
  if (side === 'home') {
    return cricket.homeInnings.runs + (cricket.isTest ? cricket.homeSecondInnings?.runs || 0 : 0);
  }
  return cricket.awayInnings.runs + (cricket.isTest ? cricket.awaySecondInnings?.runs || 0 : 0);
}

export function formatTestCricketMargin(
  homeTeam: Team,
  awayTeam: Team,
  homeFirst: CricketInnings,
  awayFirst: CricketInnings,
  homeSecond?: CricketInnings,
  awaySecond?: CricketInnings,
  battedFirst: 'home' | 'away' = 'home',
  resultOverride: 'auto' | 'draw' | 'home' | 'away' = 'auto'
): string {
  if (resultOverride === 'draw') return 'Match Drawn';

  const h2 = homeSecond ?? { runs: 0, wickets: 0, overs: 0, allOut: false };
  const a2 = awaySecond ?? { runs: 0, wickets: 0, overs: 0, allOut: false };
  const homeTotal = homeFirst.runs + h2.runs;
  const awayTotal = awayFirst.runs + a2.runs;

  if (resultOverride === 'home') {
    const diff = homeTotal - awayTotal;
    return diff > 0 ? `${homeTeam.name} won by ${diff} run${diff === 1 ? '' : 's'}` : `${homeTeam.name} won`;
  }
  if (resultOverride === 'away') {
    const diff = awayTotal - homeTotal;
    return diff > 0 ? `${awayTeam.name} won by ${diff} run${diff === 1 ? '' : 's'}` : `${awayTeam.name} won`;
  }

  if (homeTotal === awayTotal) return 'Match Drawn';

  const winnerSide: 'home' | 'away' = homeTotal > awayTotal ? 'home' : 'away';
  const loserSide: 'home' | 'away' = winnerSide === 'home' ? 'away' : 'home';
  const winnerTeam = winnerSide === 'home' ? homeTeam : awayTeam;
  const winnerTotal = winnerSide === 'home' ? homeTotal : awayTotal;
  const loserTotal = loserSide === 'home' ? homeTotal : awayTotal;
  const winnerSecond = winnerSide === 'home' ? h2 : a2;
  const winnerSecondPlayed = winnerSecond.runs > 0 || winnerSecond.wickets > 0 || winnerSecond.overs > 0;
  const loserSecond = loserSide === 'home' ? h2 : a2;
  const loserSecondPlayed = loserSecond.runs > 0 || loserSecond.wickets > 0 || loserSecond.overs > 0;

  // Innings victory: winner didn't bat 2nd while loser did (or had to follow on)
  if (!winnerSecondPlayed && loserSecondPlayed) {
    const diff = winnerTotal - loserTotal;
    return `${winnerTeam.name} won by an innings and ${diff} run${diff === 1 ? '' : 's'}`;
  }

  // If the team batting second overall chased down the target in the 4th innings
  if (winnerSide !== battedFirst && winnerSecondPlayed && winnerSecond.wickets < 10 && !winnerSecond.allOut) {
    const wktsLeft = Math.max(1, 10 - winnerSecond.wickets);
    return `${winnerTeam.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
  }

  const diff = winnerTotal - loserTotal;
  return `${winnerTeam.name} won by ${diff} run${diff === 1 ? '' : 's'}`;
}

export function formatMatchResult(
  match: Match,
  teams: Team[],
  sport: SportType
): string {
  if (match.status !== 'completed') return 'Scheduled';
  const home = teams.find((t) => t.id === match.homeTeamId);
  const away = teams.find((t) => t.id === match.awayTeamId);
  if (!home || !away) return 'Completed';

  if (sport === 'cricket' && match.cricket) {
    if (match.cricket.isTest) {
      return formatTestCricketMargin(
        home,
        away,
        match.cricket.homeInnings,
        match.cricket.awayInnings,
        match.cricket.homeSecondInnings,
        match.cricket.awaySecondInnings,
        match.cricket.battedFirst ?? 'home',
        match.cricket.resultOverride ?? 'auto'
      );
    }
    return formatCricketMargin(
      home,
      away,
      match.cricket.homeInnings.runs,
      match.cricket.homeInnings.wickets,
      match.cricket.awayInnings.runs,
      match.cricket.awayInnings.wickets,
      match.cricket.battedFirst ?? 'home'
    );
  }

  if (sport === 'football' && match.football) {
    const { homeGoals, awayGoals, penaltiesHome, penaltiesAway } = match.football;
    if (homeGoals > awayGoals) {
      const diff = homeGoals - awayGoals;
      return `${home.name} won by ${diff} goal${diff === 1 ? '' : 's'}`;
    }
    if (awayGoals > homeGoals) {
      const diff = awayGoals - homeGoals;
      return `${away.name} won by ${diff} goal${diff === 1 ? '' : 's'}`;
    }
    if (
      penaltiesHome !== undefined &&
      penaltiesAway !== undefined &&
      penaltiesHome !== penaltiesAway
    ) {
      const winner = penaltiesHome > penaltiesAway ? home : away;
      return `${winner.name} won ${Math.max(penaltiesHome, penaltiesAway)}-${Math.min(penaltiesHome, penaltiesAway)} on pens`;
    }
    return `Match Drawn (${homeGoals}-${awayGoals})`;
  }

  return 'Completed';
}

export function getValidGroupCounts(teamCount: TeamCountOption): GroupCountOption[] {
  if (teamCount <= 4) return [1];
  const all: GroupCountOption[] = [2, 4, 6, 8];
  // Need at least 2 teams per group (except 6 teams / 6 groups wouldn't make sense, so <= teamCount / 2)
  return all.filter((g) => g <= Math.floor(teamCount / 2));
}

export function generateDefaultTeams(
  teamCount: TeamCountOption,
  groupCount: GroupCountOption,
  sport: SportType
): Team[] {
  const cricketPresets = [
    ['India', 'IND'], ['Australia', 'AUS'], ['England', 'ENG'], ['Pakistan', 'PAK'],
    ['South Africa', 'RSA'], ['New Zealand', 'NZ'], ['Sri Lanka', 'SL'], ['West Indies', 'WI'],
    ['Bangladesh', 'BAN'], ['Afghanistan', 'AFG'], ['Ireland', 'IRE'], ['Zimbabwe', 'ZIM'],
    ['Netherlands', 'NED'], ['Scotland', 'SCO'], ['Nepal', 'NEP'], ['USA', 'USA'],
  ];
  const footballPresets = [
    ['Real Madrid', 'RMA'], ['FC Barcelona', 'BAR'], ['Bayern Munich', 'BAY'], ['Manchester Utd', 'MUN'],
    ['Chelsea', 'CHE'], ['Arsenal', 'ARS'], ['Liverpool', 'LIV'], ['Manchester City', 'MCI'],
    ['PSG', 'PSG'], ['Juventus', 'JUV'], ['AC Milan', 'ACM'], ['Borussia Dortmund', 'BVB'],
    ['Atletico Madrid', 'ATM'], ['Inter Milan', 'INT'], ['Brazil', 'BRA'], ['Argentina', 'ARG'],
  ];

  const presets = sport === 'cricket' ? cricketPresets : footballPresets;
  const teams: Team[] = [];
  for (let i = 0; i < teamCount; i++) {
    const [name, shortName] = presets[i] || [`Team ${i + 1}`, `T${i + 1}`];
    teams.push({
      id: createId('team'),
      name,
      shortName,
      groupIndex: i % groupCount,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
    });
  }
  return teams;
}

function createGroupMatchObject(
  groupIndex: number,
  matchNumber: number,
  homeTeamId: string,
  awayTeamId: string,
  sport: SportType,
  maxOvers: number,
  options?: {
    roundLabel?: string;
    formatLabel?: string;
    format?: CricketMatchFormat;
    isTest?: boolean;
  }
): Match {
  const isTest = Boolean(options?.isTest);
  const format: CricketMatchFormat = options?.format ?? getCricketFormatLabel(maxOvers, isTest);
  const defaultFormatBadge = isTest ? 'TEST' : format === 'Custom' ? `${maxOvers} OV` : format;

  return {
    id: createId('match'),
    stage: 'group',
    groupIndex,
    roundLabel: options?.roundLabel ?? `Group ${GROUP_LABELS[groupIndex]}`,
    formatLabel: sport === 'cricket' ? (options?.formatLabel ?? defaultFormatBadge) : options?.formatLabel,
    matchNumber,
    homeTeamId,
    awayTeamId,
    status: 'scheduled',
    ...(sport === 'cricket'
      ? {
          cricket: {
            maxOvers: isTest ? 90 : maxOvers,
            format,
            isTest,
            homeInnings: { runs: 0, wickets: 0, overs: isTest ? 0 : maxOvers, allOut: false },
            awayInnings: { runs: 0, wickets: 0, overs: isTest ? 0 : maxOvers, allOut: false },
            ...(isTest
              ? {
                  homeSecondInnings: { runs: 0, wickets: 0, overs: 0, allOut: false },
                  awaySecondInnings: { runs: 0, wickets: 0, overs: 0, allOut: false },
                  resultOverride: 'auto' as const,
                }
              : {}),
            batters: [],
            bowlers: [],
          },
        }
      : {
          football: {
            homeGoals: 0,
            awayGoals: 0,
            playerStats: [],
          },
        }),
  };
}

/**
 * Generates multi-format bilateral series fixtures between 2 teams,
 * alternating Home/Away across the entire series.
 */
export function generateBilateralMatches(
  teamA: Team,
  teamB: Team,
  sport: SportType,
  bilateralConfig: BilateralConfig
): Match[] {
  const matches: Match[] = [];
  let matchCounter = 1;

  if (sport === 'cricket') {
    const legs = (bilateralConfig.cricketLegs || []).filter((leg) => leg.count > 0);
    for (const leg of legs) {
      const isTest = Boolean(leg.isTest);
      const badge = isTest
        ? 'TEST'
        : leg.format === 'Custom'
          ? `${leg.maxOvers} OV`
          : leg.format;
      const seriesTitle = isTest
        ? 'Test'
        : leg.format === 'Custom'
          ? `${leg.maxOvers}-Over`
          : leg.format;

      for (let i = 0; i < leg.count; i++) {
        const home = (matchCounter - 1) % 2 === 0 ? teamA : teamB;
        const away = home.id === teamA.id ? teamB : teamA;
        matches.push(
          createGroupMatchObject(0, matchCounter++, home.id, away.id, 'cricket', leg.maxOvers, {
            roundLabel: `${seriesTitle} • Match ${i + 1} of ${leg.count}`,
            formatLabel: badge,
            format: leg.format,
            isTest,
          })
        );
      }
    }
  } else {
    const total = Math.max(1, bilateralConfig.footballMatches || 3);
    for (let i = 0; i < total; i++) {
      const home = i % 2 === 0 ? teamA : teamB;
      const away = home.id === teamA.id ? teamB : teamA;
      matches.push(
        createGroupMatchObject(0, matchCounter++, home.id, away.id, 'football', 0, {
          roundLabel: `Match ${i + 1} of ${total}`,
        })
      );
    }
  }

  return matches;
}

/**
 * Generates Circle (Berger) round-robin rounds for a single group so:
 * - Every team plays at most once per round (never 3 consecutive matches)
 * - Home/Away alternates cleanly across rounds for every team
 */
function buildGroupRounds(
  groupTeams: Team[],
  legs: 1 | 2 = 1
): { homeId: string; awayId: string }[][] {
  if (groupTeams.length < 2) return [];
  const list: (Team | null)[] = [...groupTeams];
  if (list.length % 2 === 1) list.push(null);

  const n = list.length;
  const totalRounds = n - 1;
  const pivot = list[0];
  let ring = list.slice(1);

  const rawRounds: [Team, Team][][] = [];

  for (let r = 0; r < totalRounds; r++) {
    const roundPairs: [Team, Team][] = [];
    const current = [pivot, ...ring];
    for (let i = 0; i < n / 2; i++) {
      const a = current[i];
      const b = current[n - 1 - i];
      if (a && b) {
        roundPairs.push([a, b]);
      }
    }
    rawRounds.push(roundPairs);
    // Rotate ring clockwise
    ring = [ring[ring.length - 1], ...ring.slice(0, -1)];
  }

  // Reorder matches inside rounds to minimize back-to-back games across round boundaries
  for (let r = 1; r < rawRounds.length; r++) {
    const prevLast = rawRounds[r - 1][rawRounds[r - 1].length - 1];
    const prevSet = new Set([prevLast[0].id, prevLast[1].id]);
    const curr = rawRounds[r];
    if (curr.length > 1 && (prevSet.has(curr[0][0].id) || prevSet.has(curr[0][1].id))) {
      const altIdx = curr.findIndex((p) => !prevSet.has(p[0].id) && !prevSet.has(p[1].id));
      if (altIdx > 0) {
        const [picked] = curr.splice(altIdx, 1);
        curr.unshift(picked);
      }
    }
  }

  // Balance Home / Away counts and prevent consecutive Home or Away streaks
  const homeCount = new Map<string, number>();
  const awayCount = new Map<string, number>();
  const lastSide = new Map<string, 'H' | 'A'>();

  const scoreOrientation = (homeId: string, awayId: string): number => {
    const hDiff = (homeCount.get(homeId) || 0) + 1 - (awayCount.get(homeId) || 0);
    const aDiff = (awayCount.get(awayId) || 0) + 1 - (homeCount.get(awayId) || 0);
    let penalty = Math.abs(hDiff) * 3 + Math.abs(aDiff) * 3;
    if (lastSide.get(homeId) === 'H') penalty += 5;
    if (lastSide.get(awayId) === 'A') penalty += 5;
    return penalty;
  };

  const leg1 = rawRounds.map((pairs) =>
    pairs.map(([a, b]) => {
      const pAB = scoreOrientation(a.id, b.id);
      const pBA = scoreOrientation(b.id, a.id);
      const [home, away] = pAB <= pBA ? [a, b] : [b, a];
      homeCount.set(home.id, (homeCount.get(home.id) || 0) + 1);
      awayCount.set(away.id, (awayCount.get(away.id) || 0) + 1);
      lastSide.set(home.id, 'H');
      lastSide.set(away.id, 'A');
      return { homeId: home.id, awayId: away.id };
    })
  );

  if (legs === 2) {
    const leg2 = leg1.map((round) =>
      round.map((p) => ({ homeId: p.awayId, awayId: p.homeId }))
    );
    return [...leg1, ...leg2];
  }
  return leg1;
}

export function generateGroupMatches(
  teams: Team[],
  groupCount: GroupCountOption,
  sport: SportType,
  maxOvers: number,
  options?: {
    legs?: 1 | 2;
    isTest?: boolean;
    roundLabel?: string;
    formatLabel?: string;
  }
): Match[] {
  const legs = options?.legs ?? 1;
  const isTest = Boolean(options?.isTest);

  const roundsByGroup = Array.from({ length: groupCount }, (_, g) => {
    const leg1 = buildGroupRounds(teams.filter((t) => t.groupIndex === g));
    if (legs === 2) {
      const leg2 = leg1.map((round) =>
        round.map((pair) => ({ homeId: pair.awayId, awayId: pair.homeId }))
      );
      return [...leg1, ...leg2];
    }
    return leg1;
  });

  const maxRounds = Math.max(0, ...roundsByGroup.map((r) => r.length));
  const matches: Match[] = [];
  let matchCounter = 1;

  // Interleave by round across groups (Matchday 1: Group A R1, Group B R1, ...)
  for (let r = 0; r < maxRounds; r++) {
    for (let g = 0; g < groupCount; g++) {
      const roundMatches = roundsByGroup[g][r] || [];
      for (const pair of roundMatches) {
        matches.push(
          createGroupMatchObject(g, matchCounter++, pair.homeId, pair.awayId, sport, maxOvers, {
            roundLabel:
              options?.roundLabel ??
              (groupCount === 1 ? `League Round ${r + 1}` : `Group ${GROUP_LABELS[g]}`),
            formatLabel: options?.formatLabel,
            isTest,
          })
        );
      }
    }
  }

  return matches;
}

/**
 * Rebalances remaining scheduled group matches in an existing tournament while preserving
 * all completed matches and knockout fixtures.
 */
export function rebalanceGroupFixtures(tournament: Tournament): Tournament {
  if (tournament.format === 'bilateral') return tournament;
  const superMatches = tournament.matches.filter((m) => m.stage === 'super');
  const koMatches = tournament.matches.filter((m) => m.stage !== 'group' && m.stage !== 'super');
  const perGroupOrdered: Match[][] = [];

  for (let g = 0; g < tournament.groupCount; g++) {
    const groupMatches = tournament.matches.filter(
      (m) => m.stage === 'group' && m.groupIndex === g
    );
    const completed = groupMatches.filter((m) => m.status === 'completed');
    const pending = groupMatches.filter((m) => m.status !== 'completed');

    if (pending.length <= 1) {
      perGroupOrdered.push([...completed, ...pending]);
      continue;
    }

    const playedCount = new Map<string, number>();
    const homeCount = new Map<string, number>();
    const awayCount = new Map<string, number>();
    const lastSide = new Map<string, 'H' | 'A'>();
    let prevMatchTeams = new Set<string>();

    for (const m of completed) {
      if (!m.homeTeamId || !m.awayTeamId) continue;
      playedCount.set(m.homeTeamId, (playedCount.get(m.homeTeamId) || 0) + 1);
      playedCount.set(m.awayTeamId, (playedCount.get(m.awayTeamId) || 0) + 1);
      homeCount.set(m.homeTeamId, (homeCount.get(m.homeTeamId) || 0) + 1);
      awayCount.set(m.awayTeamId, (awayCount.get(m.awayTeamId) || 0) + 1);
      lastSide.set(m.homeTeamId, 'H');
      lastSide.set(m.awayTeamId, 'A');
      prevMatchTeams = new Set([m.homeTeamId, m.awayTeamId]);
    }

    const remaining = [...pending];
    const scheduledOrdered: Match[] = [];

    while (remaining.length > 0) {
      // Pick the matchup whose teams have played fewest matches and weren't in the last match
      let bestIdx = 0;
      let bestMatchScore = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const m = remaining[i];
        const h = m.homeTeamId || '';
        const a = m.awayTeamId || '';
        const overlap = (prevMatchTeams.has(h) ? 1 : 0) + (prevMatchTeams.has(a) ? 1 : 0);
        const totalPlayed = (playedCount.get(h) || 0) + (playedCount.get(a) || 0);
        const maxPlayed = Math.max(playedCount.get(h) || 0, playedCount.get(a) || 0);
        const score = overlap * 100 + maxPlayed * 10 + totalPlayed;
        if (score < bestMatchScore) {
          bestMatchScore = score;
          bestIdx = i;
        }
      }

      const chosen = { ...remaining.splice(bestIdx, 1)[0] };
      const t1 = chosen.homeTeamId || '';
      const t2 = chosen.awayTeamId || '';

      const orientPenalty = (hId: string, aId: string) => {
        const hImbalance = Math.abs((homeCount.get(hId) || 0) + 1 - (awayCount.get(hId) || 0));
        const aImbalance = Math.abs((awayCount.get(aId) || 0) + 1 - (homeCount.get(aId) || 0));
        let p = (hImbalance + aImbalance) * 3;
        if (lastSide.get(hId) === 'H') p += 5;
        if (lastSide.get(aId) === 'A') p += 5;
        return p;
      };

      const flip = orientPenalty(t2, t1) < orientPenalty(t1, t2);
      const finalHome = flip ? t2 : t1;
      const finalAway = flip ? t1 : t2;

      chosen.homeTeamId = finalHome;
      chosen.awayTeamId = finalAway;

      playedCount.set(finalHome, (playedCount.get(finalHome) || 0) + 1);
      playedCount.set(finalAway, (playedCount.get(finalAway) || 0) + 1);
      homeCount.set(finalHome, (homeCount.get(finalHome) || 0) + 1);
      awayCount.set(finalAway, (awayCount.get(finalAway) || 0) + 1);
      lastSide.set(finalHome, 'H');
      lastSide.set(finalAway, 'A');
      prevMatchTeams = new Set([finalHome, finalAway]);

      scheduledOrdered.push(chosen);
    }

    perGroupOrdered.push([...completed, ...scheduledOrdered]);
  }

  // Recompute clean interleaved match numbers across groups
  const maxLen = Math.max(0, ...perGroupOrdered.map((g) => g.length));
  const mergedGroupMatches: Match[] = [];
  let matchNum = 1;
  for (let i = 0; i < maxLen; i++) {
    for (let g = 0; g < tournament.groupCount; g++) {
      const m = perGroupOrdered[g][i];
      if (m) {
        mergedGroupMatches.push({ ...m, matchNumber: matchNum++ });
      }
    }
  }

  const renumberedSuper = superMatches.map((m) => ({ ...m, matchNumber: matchNum++ }));
  const renumberedKo = koMatches.map((m) => ({ ...m, matchNumber: matchNum++ }));
  return {
    ...tournament,
    matches: [...mergedGroupMatches, ...renumberedSuper, ...renumberedKo],
  };
}

export function computeCricketGroupStandings(
  tournament: Tournament,
  groupIndex: number
): CricketStandingRow[] {
  const groupTeams = tournament.teams.filter((t) => t.groupIndex === groupIndex);
  const map = new Map<string, CricketStandingRow>();

  for (const team of groupTeams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      points: 0,
      runsFor: 0,
      ballsFaced: 0,
      runsAgainst: 0,
      ballsBowled: 0,
      nrr: 0,
    });
  }

  const groupMatches = tournament.matches.filter(
    (m) => m.stage === 'group' && m.groupIndex === groupIndex && m.status === 'completed' && m.cricket
  );

  for (const m of groupMatches) {
    if (!m.homeTeamId || !m.awayTeamId || !m.cricket) continue;
    const home = map.get(m.homeTeamId);
    const away = map.get(m.awayTeamId);
    if (!home || !away) continue;

    const { homeInnings, awayInnings, maxOvers, isTest, resultOverride } = m.cricket;

    home.played += 1;
    away.played += 1;

    // Skip Test matches from limited-overs NRR calculations
    if (!isTest) {
      const maxBalls = maxOvers * 6;

      // ICC NRR rule: if all out (10 wickets or allOut flag), full quota balls count
      const homeBallsFaced =
        homeInnings.allOut || homeInnings.wickets >= 10
          ? maxBalls
          : Math.max(1, parseOversToBalls(homeInnings.overs));
      const awayBallsFaced =
        awayInnings.allOut || awayInnings.wickets >= 10
          ? maxBalls
          : Math.max(1, parseOversToBalls(awayInnings.overs));

      home.runsFor += homeInnings.runs;
      home.ballsFaced += homeBallsFaced;
      home.runsAgainst += awayInnings.runs;
      home.ballsBowled += awayBallsFaced;

      away.runsFor += awayInnings.runs;
      away.ballsFaced += awayBallsFaced;
      away.runsAgainst += homeInnings.runs;
      away.ballsBowled += homeBallsFaced;
    }

    const homeTotal = getCricketTotalRuns(m.cricket, 'home');
    const awayTotal = getCricketTotalRuns(m.cricket, 'away');

    if (isTest && resultOverride === 'draw') {
      home.tied += 1;
      away.tied += 1;
      home.points += 1;
      away.points += 1;
    } else if ((isTest && resultOverride === 'home') || ((!isTest || !resultOverride || resultOverride === 'auto') && homeTotal > awayTotal)) {
      home.won += 1;
      home.points += 2;
      away.lost += 1;
    } else if ((isTest && resultOverride === 'away') || ((!isTest || !resultOverride || resultOverride === 'auto') && awayTotal > homeTotal)) {
      away.won += 1;
      away.points += 2;
      home.lost += 1;
    } else {
      home.tied += 1;
      away.tied += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  const rows = Array.from(map.values()).map((r) => {
    const forRate = r.ballsFaced > 0 ? r.runsFor / (r.ballsFaced / 6) : 0;
    const againstRate = r.ballsBowled > 0 ? r.runsAgainst / (r.ballsBowled / 6) : 0;
    return {
      ...r,
      nrr: r.played > 0 ? Number((forRate - againstRate).toFixed(3)) : 0,
    };
  });

  return rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    if (b.won !== a.won) return b.won - a.won;
    return b.runsFor - a.runsFor;
  });
}

export function computeFootballGroupStandings(
  tournament: Tournament,
  groupIndex: number
): FootballStandingRow[] {
  const groupTeams = tournament.teams.filter((t) => t.groupIndex === groupIndex);
  const map = new Map<string, FootballStandingRow>();

  for (const team of groupTeams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    });
  }

  const groupMatches = tournament.matches.filter(
    (m) => m.stage === 'group' && m.groupIndex === groupIndex && m.status === 'completed' && m.football
  );

  for (const m of groupMatches) {
    if (!m.homeTeamId || !m.awayTeamId || !m.football) continue;
    const home = map.get(m.homeTeamId);
    const away = map.get(m.awayTeamId);
    if (!home || !away) continue;

    const { homeGoals, awayGoals } = m.football;
    home.played += 1;
    away.played += 1;
    home.gf += homeGoals;
    home.ga += awayGoals;
    away.gf += awayGoals;
    away.ga += homeGoals;

    if (homeGoals > awayGoals) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (awayGoals > homeGoals) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
  }));

  return rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return b.won - a.won;
  });
}

function accumulateCricketStandings(
  teams: Team[],
  matches: Match[]
): CricketStandingRow[] {
  const map = new Map<string, CricketStandingRow>();
  for (const team of teams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      points: 0,
      runsFor: 0,
      ballsFaced: 0,
      runsAgainst: 0,
      ballsBowled: 0,
      nrr: 0,
    });
  }

  for (const m of matches) {
    if (m.status !== 'completed' || !m.cricket || !m.homeTeamId || !m.awayTeamId) continue;
    const home = map.get(m.homeTeamId);
    const away = map.get(m.awayTeamId);
    if (!home || !away) continue;

    const { homeInnings, awayInnings, maxOvers, isTest, resultOverride } = m.cricket;
    home.played += 1;
    away.played += 1;

    if (!isTest) {
      const maxBalls = maxOvers * 6;
      const homeBallsFaced =
        homeInnings.allOut || homeInnings.wickets >= 10
          ? maxBalls
          : Math.max(1, parseOversToBalls(homeInnings.overs));
      const awayBallsFaced =
        awayInnings.allOut || awayInnings.wickets >= 10
          ? maxBalls
          : Math.max(1, parseOversToBalls(awayInnings.overs));

      home.runsFor += homeInnings.runs;
      home.ballsFaced += homeBallsFaced;
      home.runsAgainst += awayInnings.runs;
      home.ballsBowled += awayBallsFaced;

      away.runsFor += awayInnings.runs;
      away.ballsFaced += awayBallsFaced;
      away.runsAgainst += homeInnings.runs;
      away.ballsBowled += homeBallsFaced;
    }

    const homeTotal = getCricketTotalRuns(m.cricket, 'home');
    const awayTotal = getCricketTotalRuns(m.cricket, 'away');

    if (isTest && resultOverride === 'draw') {
      home.tied += 1;
      away.tied += 1;
      home.points += 1;
      away.points += 1;
    } else if (
      (isTest && resultOverride === 'home') ||
      ((!isTest || !resultOverride || resultOverride === 'auto') && homeTotal > awayTotal)
    ) {
      home.won += 1;
      home.points += 2;
      away.lost += 1;
    } else if (
      (isTest && resultOverride === 'away') ||
      ((!isTest || !resultOverride || resultOverride === 'auto') && awayTotal > homeTotal)
    ) {
      away.won += 1;
      away.points += 2;
      home.lost += 1;
    } else {
      home.tied += 1;
      away.tied += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  return Array.from(map.values())
    .map((r) => {
      const forRate = r.ballsFaced > 0 ? r.runsFor / (r.ballsFaced / 6) : 0;
      const againstRate = r.ballsBowled > 0 ? r.runsAgainst / (r.ballsBowled / 6) : 0;
      return {
        ...r,
        nrr: r.played > 0 ? Number((forRate - againstRate).toFixed(3)) : 0,
      };
    })
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.nrr !== a.nrr) return b.nrr - a.nrr;
      if (b.won !== a.won) return b.won - a.won;
      return b.runsFor - a.runsFor;
    });
}

function accumulateFootballStandings(
  teams: Team[],
  matches: Match[]
): FootballStandingRow[] {
  const map = new Map<string, FootballStandingRow>();
  for (const team of teams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    });
  }

  for (const m of matches) {
    if (m.status !== 'completed' || !m.football || !m.homeTeamId || !m.awayTeamId) continue;
    const home = map.get(m.homeTeamId);
    const away = map.get(m.awayTeamId);
    if (!home || !away) continue;

    const { homeGoals, awayGoals } = m.football;
    home.played += 1;
    away.played += 1;
    home.gf += homeGoals;
    home.ga += awayGoals;
    away.gf += awayGoals;
    away.ga += homeGoals;

    if (homeGoals > awayGoals) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (awayGoals > homeGoals) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  return Array.from(map.values())
    .map((r) => ({ ...r, gd: r.gf - r.ga }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return b.won - a.won;
    });
}

function getSuperStageTeamsAndMatches(tournament: Tournament): {
  teams: Team[];
  matches: Match[];
} {
  const superMatches = tournament.matches.filter((m) => m.stage === 'super');
  const idSet = new Set<string>(tournament.superStageConfig?.teamIds || []);

  if (idSet.size === 0) {
    for (const m of superMatches) {
      if (m.homeTeamId) idSet.add(m.homeTeamId);
      if (m.awayTeamId) idSet.add(m.awayTeamId);
    }
  }

  const teams = tournament.teams.filter((t) => idSet.has(t.id));
  const carryMatches = tournament.superStageConfig?.carryForwardPoints
    ? tournament.matches.filter(
        (m) =>
          m.stage === 'group' &&
          m.status === 'completed' &&
          m.homeTeamId &&
          m.awayTeamId &&
          idSet.has(m.homeTeamId) &&
          idSet.has(m.awayTeamId)
      )
    : [];

  return { teams, matches: [...carryMatches, ...superMatches] };
}

export function computeCricketSuperStandings(tournament: Tournament): CricketStandingRow[] {
  const { teams, matches } = getSuperStageTeamsAndMatches(tournament);
  return accumulateCricketStandings(teams, matches);
}

export function computeFootballSuperStandings(tournament: Tournament): FootballStandingRow[] {
  const { teams, matches } = getSuperStageTeamsAndMatches(tournament);
  return accumulateFootballStandings(teams, matches);
}

export function getQualifiedTeamsForSuper(
  tournament: Tournament,
  targetCount: number
): Team[] {
  const primary: { team: Team; pos: number; rankScore: number }[] = [];
  const extras: { team: Team; pos: number; rankScore: number }[] = [];

  for (let g = 0; g < tournament.groupCount; g++) {
    const scored =
      tournament.sport === 'cricket'
        ? computeCricketGroupStandings(tournament, g).map((r, idx) => ({
            team: r.team,
            pos: idx + 1,
            rankScore: r.points * 1000 + r.nrr,
          }))
        : computeFootballGroupStandings(tournament, g).map((r, idx) => ({
            team: r.team,
            pos: idx + 1,
            rankScore: r.points * 1000 + r.gd * 10 + r.gf,
          }));

    scored.forEach((entry, idx) => {
      if (idx < tournament.qualifiersPerGroup) primary.push(entry);
      else extras.push(entry);
    });
  }

  const sortSeed = (
    a: { pos: number; rankScore: number },
    b: { pos: number; rankScore: number }
  ) => (a.pos !== b.pos ? a.pos - b.pos : b.rankScore - a.rankScore);

  primary.sort(sortSeed);
  extras.sort(sortSeed);

  const clamped = Math.max(2, Math.min(tournament.teams.length, targetCount));
  const combined = [...primary, ...extras].slice(0, clamped);
  return combined.map((c) => c.team);
}

export function generateSuperStageMatches(
  tournament: Tournament,
  overrides?: Partial<SuperStageConfig>
): { matches: Match[]; config: SuperStageConfig } {
  const defaultCount = Math.min(
    tournament.teams.length,
    Math.max(2, tournament.groupCount * tournament.qualifiersPerGroup)
  );
  const teamCount = Math.max(
    2,
    Math.min(
      tournament.teams.length,
      overrides?.teamCount ?? tournament.superStageConfig?.teamCount ?? defaultCount
    )
  );
  const legs: 1 | 2 = overrides?.legs ?? tournament.superStageConfig?.legs ?? 1;
  const carryForwardPoints =
    overrides?.carryForwardPoints ?? tournament.superStageConfig?.carryForwardPoints ?? false;
  const endMode: SuperStageEndMode =
    overrides?.endMode ?? tournament.superStageConfig?.endMode ?? (teamCount >= 6 ? 'sf-final' : 'final');
  const label = overrides?.label ?? tournament.superStageConfig?.label ?? `Super ${teamCount}`;

  const qualifiedTeams = getQualifiedTeamsForSuper(tournament, teamCount);
  const teamIds = qualifiedTeams.map((t) => t.id);

  const groupMatches = tournament.matches.filter((m) => m.stage === 'group');
  const completedGroupPairKeys = new Set<string>();
  if (carryForwardPoints) {
    for (const m of groupMatches) {
      if (m.status === 'completed' && m.homeTeamId && m.awayTeamId) {
        const pairKey = [m.homeTeamId, m.awayTeamId].sort().join('::');
        completedGroupPairKeys.add(pairKey);
      }
    }
  }

  const rounds = buildGroupRounds(qualifiedTeams, legs);
  const isTest = Boolean(tournament.seriesIsTest);
  const fmt = getCricketFormatLabel(tournament.maxOvers, isTest);
  const fmtBadge = isTest ? 'TEST' : fmt === 'Custom' ? `${tournament.maxOvers} OV` : fmt;

  const matches: Match[] = [];
  const carriedOnceKeys = new Set<string>();
  let matchNum = groupMatches.length + 1;

  for (const roundPairs of rounds) {
    for (const pair of roundPairs) {
      const pairKey = [pair.homeId, pair.awayId].sort().join('::');
      if (carryForwardPoints && completedGroupPairKeys.has(pairKey) && !carriedOnceKeys.has(pairKey)) {
        carriedOnceKeys.add(pairKey);
        continue;
      }
      const m = createGroupMatchObject(
        0,
        matchNum++,
        pair.homeId,
        pair.awayId,
        tournament.sport,
        tournament.maxOvers,
        { isTest, formatLabel: tournament.sport === 'cricket' ? fmtBadge : undefined }
      );
      m.stage = 'super';
      m.groupIndex = undefined;
      m.roundLabel = label;
      matches.push(m);
    }
  }

  const config: SuperStageConfig = {
    label,
    teamCount: qualifiedTeams.length,
    legs,
    carryForwardPoints,
    endMode,
    teamIds,
  };

  return { matches, config };
}

export function generateKnockoutsFromSuperStage(tournament: Tournament): Match[] {
  const endMode: SuperStageEndMode = tournament.superStageConfig?.endMode ?? 'final';
  if (endMode === 'none') return [];

  const rankedTeams =
    tournament.sport === 'cricket'
      ? computeCricketSuperStandings(tournament).map((r) => r.team)
      : computeFootballSuperStandings(tournament).map((r) => r.team);

  if (rankedTeams.length < 2) return [];

  const baseMatchNum =
    tournament.matches.filter((m) => m.stage === 'group' || m.stage === 'super').length + 1;
  const koIsTest = Boolean(tournament.seriesIsTest);

  if (endMode === 'sf-final' && rankedTeams.length >= 4) {
    return [
      createEmptyKnockoutMatch('sf', 'Semifinal 1', baseMatchNum, tournament.sport, tournament.maxOvers, rankedTeams[0].id, rankedTeams[3].id, koIsTest),
      createEmptyKnockoutMatch('sf', 'Semifinal 2', baseMatchNum + 1, tournament.sport, tournament.maxOvers, rankedTeams[1].id, rankedTeams[2].id, koIsTest),
      createEmptyKnockoutMatch('final', 'Final', baseMatchNum + 2, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest),
    ];
  }

  return [
    createEmptyKnockoutMatch('final', 'Final', baseMatchNum, tournament.sport, tournament.maxOvers, rankedTeams[0].id, rankedTeams[1].id, koIsTest),
  ];
}

export interface BilateralFormatBreakdown {
  label: string;
  total: number;
  completed: number;
  teamAWins: number;
  teamBWins: number;
  draws: number;
}

export interface BilateralSummary {
  teamA: Team;
  teamB: Team;
  totalMatches: number;
  completedMatches: number;
  teamAWins: number;
  teamBWins: number;
  draws: number;
  statusText: string;
  leaderTeamId?: string;
  isDecided: boolean;
  formatBreakdown: BilateralFormatBreakdown[];
}

export function computeBilateralSummary(tournament: Tournament): BilateralSummary | null {
  if (tournament.teams.length < 2) return null;
  const [teamA, teamB] = tournament.teams;
  const seriesMatches = tournament.matches.filter((m) => m.stage === 'group');

  let teamAWins = 0;
  let teamBWins = 0;
  let draws = 0;
  let completedMatches = 0;

  const formatMap = new Map<string, BilateralFormatBreakdown>();

  for (const m of seriesMatches) {
    const label = getMatchFormatBadge(m) || (tournament.sport === 'football' ? 'Matches' : 'Series');
    const bucket = formatMap.get(label) || {
      label,
      total: 0,
      completed: 0,
      teamAWins: 0,
      teamBWins: 0,
      draws: 0,
    };
    bucket.total += 1;

    if (m.status === 'completed') {
      completedMatches += 1;
      bucket.completed += 1;
      if (m.winnerId === teamA.id) {
        teamAWins += 1;
        bucket.teamAWins += 1;
      } else if (m.winnerId === teamB.id) {
        teamBWins += 1;
        bucket.teamBWins += 1;
      } else {
        draws += 1;
        bucket.draws += 1;
      }
    }

    formatMap.set(label, bucket);
  }

  const remaining = seriesMatches.length - completedMatches;
  const isDecided =
    seriesMatches.length > 0 &&
    (remaining === 0 || teamAWins > teamBWins + remaining || teamBWins > teamAWins + remaining);

  let statusText = 'Series Not Started';
  let leaderTeamId: string | undefined;

  if (completedMatches > 0) {
    if (teamAWins > teamBWins) {
      leaderTeamId = teamA.id;
      statusText = isDecided
        ? `${teamA.name} won the series ${teamAWins}–${teamBWins}`
        : `${teamA.name} lead ${teamAWins}–${teamBWins}`;
    } else if (teamBWins > teamAWins) {
      leaderTeamId = teamB.id;
      statusText = isDecided
        ? `${teamB.name} won the series ${teamBWins}–${teamAWins}`
        : `${teamB.name} lead ${teamBWins}–${teamAWins}`;
    } else {
      statusText =
        remaining === 0
          ? `Series Drawn ${teamAWins}–${teamBWins}`
          : `Series Level ${teamAWins}–${teamBWins}`;
    }
  }

  return {
    teamA,
    teamB,
    totalMatches: seriesMatches.length,
    completedMatches,
    teamAWins,
    teamBWins,
    draws,
    statusText,
    leaderTeamId,
    isDecided,
    formatBreakdown: Array.from(formatMap.values()),
  };
}

function createEmptyKnockoutMatch(
  stage: 'qf' | 'sf' | 'final',
  roundLabel: string,
  matchNumber: number,
  sport: SportType,
  maxOvers: number,
  homeTeamId?: string,
  awayTeamId?: string,
  isTest = false
): Match {
  const format = getCricketFormatLabel(maxOvers, isTest);
  const formatBadge = isTest ? 'TEST' : format === 'Custom' ? `${maxOvers} OV` : format;

  return {
    id: createId('ko'),
    stage,
    roundLabel,
    formatLabel: sport === 'cricket' ? formatBadge : undefined,
    matchNumber,
    homeTeamId,
    awayTeamId,
    status: 'scheduled',
    ...(sport === 'cricket'
      ? {
          cricket: {
            maxOvers: isTest ? 90 : maxOvers,
            format,
            isTest,
            homeInnings: { runs: 0, wickets: 0, overs: isTest ? 0 : maxOvers, allOut: false },
            awayInnings: { runs: 0, wickets: 0, overs: isTest ? 0 : maxOvers, allOut: false },
            ...(isTest
              ? {
                  homeSecondInnings: { runs: 0, wickets: 0, overs: 0, allOut: false },
                  awaySecondInnings: { runs: 0, wickets: 0, overs: 0, allOut: false },
                  resultOverride: 'auto' as const,
                }
              : {}),
            batters: [],
            bowlers: [],
          },
        }
      : {
          football: {
            homeGoals: 0,
            awayGoals: 0,
            playerStats: [],
          },
        }),
  };
}

/**
 * Generates knockout bracket from current group standings.
 * Supports 1, 2, 4, 6, 8 groups with 1, 2, or 4 qualifiers per group:
 * - 2 qualifiers -> Final
 * - 4 qualifiers -> 2 Semifinals + Final
 * - 6 qualifiers -> Top 2 get Bye to SF, remaining 4 play 2 Quarterfinals -> 2 SF -> Final
 * - 8 qualifiers -> 4 Quarterfinals -> 2 SF -> Final
 */
export function generateKnockoutMatches(tournament: Tournament): Match[] {
  const qualified: { team: Team; groupIdx: number; pos: number; rankScore: number }[] = [];
  const koIsTest = Boolean(tournament.seriesIsTest);

  for (let g = 0; g < tournament.groupCount; g++) {
    if (tournament.sport === 'cricket') {
      const rows = computeCricketGroupStandings(tournament, g);
      rows.slice(0, tournament.qualifiersPerGroup).forEach((r, idx) => {
        qualified.push({
          team: r.team,
          groupIdx: g,
          pos: idx + 1,
          rankScore: r.points * 1000 + r.nrr,
        });
      });
    } else {
      const rows = computeFootballGroupStandings(tournament, g);
      rows.slice(0, tournament.qualifiersPerGroup).forEach((r, idx) => {
        qualified.push({
          team: r.team,
          groupIdx: g,
          pos: idx + 1,
          rankScore: r.points * 1000 + r.gd * 10 + r.gf,
        });
      });
    }
  }

  // If 6 groups x 2 = 12, take top 8 (all 6 group winners + top 2 runners-up) for clean 8-team QF
  let bracketTeams = qualified;
  if (bracketTeams.length > 8) {
    const winners = bracketTeams.filter((q) => q.pos === 1);
    const runners = bracketTeams
      .filter((q) => q.pos > 1)
      .sort((a, b) => b.rankScore - a.rankScore)
      .slice(0, 8 - winners.length);
    bracketTeams = [...winners, ...runners];
  }

  const count = bracketTeams.length;
  const baseMatchNum = tournament.matches.filter((m) => m.stage === 'group').length + 1;
  const koMatches: Match[] = [];

  if (count === 2) {
    koMatches.push(
      createEmptyKnockoutMatch(
        'final',
        'Final',
        baseMatchNum,
        tournament.sport,
        tournament.maxOvers,
        bracketTeams[0].team.id,
        bracketTeams[1].team.id,
        koIsTest
      )
    );
    return koMatches;
  }

  if (count === 4) {
    // Pair across groups: 0 vs 3, 1 vs 2 (works for 1 group x 4, 2 groups x 2, or 4 groups x 1)
    const pairs: [string, string][] =
      tournament.groupCount === 2 && tournament.qualifiersPerGroup === 2
        ? [
            [bracketTeams[0].team.id, bracketTeams[3].team.id], // 1A vs 2B
            [bracketTeams[2].team.id, bracketTeams[1].team.id], // 1B vs 2A
          ]
        : [
            [bracketTeams[0].team.id, bracketTeams[3].team.id], // 1st vs 4th
            [bracketTeams[1].team.id, bracketTeams[2].team.id], // 2nd vs 3rd
          ];

    koMatches.push(
      createEmptyKnockoutMatch('sf', 'Semifinal 1', baseMatchNum, tournament.sport, tournament.maxOvers, pairs[0][0], pairs[0][1], koIsTest),
      createEmptyKnockoutMatch('sf', 'Semifinal 2', baseMatchNum + 1, tournament.sport, tournament.maxOvers, pairs[1][0], pairs[1][1], koIsTest),
      createEmptyKnockoutMatch('final', 'Final', baseMatchNum + 2, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest)
    );
    return koMatches;
  }

  if (count === 6) {
    // Top 2 ranked teams get bye to SF; remaining 4 play 2 Playoff/QF matches
    const sorted = [...bracketTeams].sort((a, b) => b.rankScore - a.rankScore);
    koMatches.push(
      createEmptyKnockoutMatch('qf', 'Quarterfinal 1', baseMatchNum, tournament.sport, tournament.maxOvers, sorted[2].team.id, sorted[5].team.id, koIsTest),
      createEmptyKnockoutMatch('qf', 'Quarterfinal 2', baseMatchNum + 1, tournament.sport, tournament.maxOvers, sorted[3].team.id, sorted[4].team.id, koIsTest),
      createEmptyKnockoutMatch('sf', 'Semifinal 1', baseMatchNum + 2, tournament.sport, tournament.maxOvers, sorted[0].team.id, undefined, koIsTest),
      createEmptyKnockoutMatch('sf', 'Semifinal 2', baseMatchNum + 3, tournament.sport, tournament.maxOvers, sorted[1].team.id, undefined, koIsTest),
      createEmptyKnockoutMatch('final', 'Final', baseMatchNum + 4, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest)
    );
    return koMatches;
  }

  // 8 teams -> 4 QFs, 2 SFs, 1 Final
  const seeded = [...bracketTeams].sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    return b.rankScore - a.rankScore;
  });

  const qfPairs: [number, number][] = [
    [0, 7],
    [3, 4],
    [1, 6],
    [2, 5],
  ];

  qfPairs.forEach(([i, j], idx) => {
    koMatches.push(
      createEmptyKnockoutMatch(
        'qf',
        `Quarterfinal ${idx + 1}`,
        baseMatchNum + idx,
        tournament.sport,
        tournament.maxOvers,
        seeded[i]?.team.id,
        seeded[j]?.team.id,
        koIsTest
      )
    );
  });

  koMatches.push(
    createEmptyKnockoutMatch('sf', 'Semifinal 1', baseMatchNum + 4, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest),
    createEmptyKnockoutMatch('sf', 'Semifinal 2', baseMatchNum + 5, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest),
    createEmptyKnockoutMatch('final', 'Final', baseMatchNum + 6, tournament.sport, tournament.maxOvers, undefined, undefined, koIsTest)
  );

  return koMatches;
}

/**
 * After a knockout match is saved, propagates winners into SF / Final and sets champion if Final is done.
 */
export function propagateKnockoutWinners(tournament: Tournament): Tournament {
  const matches = tournament.matches.map((m) => ({ ...m }));
  const qfs = matches.filter((m) => m.stage === 'qf');
  const sfs = matches.filter((m) => m.stage === 'sf');
  const finals = matches.filter((m) => m.stage === 'final');

  if (qfs.length === 4 && sfs.length === 2) {
    sfs[0].homeTeamId = qfs[0].winnerId && qfs[0].winnerId !== 'draw' ? qfs[0].winnerId : sfs[0].homeTeamId;
    sfs[0].awayTeamId = qfs[1].winnerId && qfs[1].winnerId !== 'draw' ? qfs[1].winnerId : sfs[0].awayTeamId;
    sfs[1].homeTeamId = qfs[2].winnerId && qfs[2].winnerId !== 'draw' ? qfs[2].winnerId : sfs[1].homeTeamId;
    sfs[1].awayTeamId = qfs[3].winnerId && qfs[3].winnerId !== 'draw' ? qfs[3].winnerId : sfs[1].awayTeamId;
  } else if (qfs.length === 2 && sfs.length === 2) {
    // 6-team bracket where SFs already had homeTeamId seeded with Bye
    sfs[0].awayTeamId = qfs[0].winnerId && qfs[0].winnerId !== 'draw' ? qfs[0].winnerId : sfs[0].awayTeamId;
    sfs[1].awayTeamId = qfs[1].winnerId && qfs[1].winnerId !== 'draw' ? qfs[1].winnerId : sfs[1].awayTeamId;
  }

  if (sfs.length === 2 && finals.length === 1) {
    finals[0].homeTeamId = sfs[0].winnerId && sfs[0].winnerId !== 'draw' ? sfs[0].winnerId : finals[0].homeTeamId;
    finals[0].awayTeamId = sfs[1].winnerId && sfs[1].winnerId !== 'draw' ? sfs[1].winnerId : finals[0].awayTeamId;
  }

  const finalMatch = finals[0];
  const isCompleted = finalMatch?.status === 'completed' && finalMatch.winnerId && finalMatch.winnerId !== 'draw';

  if (tournament.format === 'bilateral') {
    const summary = computeBilateralSummary({ ...tournament, matches });
    const allDone = summary ? summary.completedMatches === summary.totalMatches && summary.totalMatches > 0 : false;
    return {
      ...tournament,
      matches,
      status: allDone ? 'completed' : 'group',
      championTeamId: summary?.isDecided ? summary.leaderTeamId : undefined,
    };
  }

  if (tournament.postGroupMode === 'super' && tournament.superStageConfig?.endMode === 'none') {
    const superMatches = matches.filter((m) => m.stage === 'super');
    const allSuperDone =
      superMatches.length > 0 && superMatches.every((m) => m.status === 'completed');
    if (allSuperDone) {
      const updated = { ...tournament, matches };
      const topTeam =
        tournament.sport === 'cricket'
          ? computeCricketSuperStandings(updated)[0]?.team
          : computeFootballSuperStandings(updated)[0]?.team;
      return {
        ...updated,
        status: 'completed',
        championTeamId: topTeam?.id,
      };
    }
  }

  return {
    ...tournament,
    matches,
    status: isCompleted ? 'completed' : tournament.status,
    championTeamId: isCompleted ? finalMatch.winnerId : tournament.championTeamId,
  };
}

export function computeCricketPlayerRankings(tournament: Tournament): CricketPlayerRanking[] {
  const teamMap = new Map(tournament.teams.map((t) => [t.id, t]));
  const rosterByTeam = buildTournamentRosterByTeam(tournament);
  const players = new Map<string, CricketPlayerRanking & { matchIds: Set<string>; dismissals: number }>();

  const ensurePlayer = (rawName: string, teamId: string) => {
    const candidates = rosterByTeam.get(teamId) || [];
    const { matchedName } = matchCanonicalPlayerName(rawName.trim(), candidates);
    const cleanName = matchedName || rawName.trim();
    const key = `${teamId}::${normalizePlayerKey(cleanName) || cleanName.toLowerCase()}`;
    let existing = players.get(key);
    if (!existing) {
      const team = teamMap.get(teamId);
      existing = {
        key,
        playerName: cleanName,
        teamId,
        teamName: team?.name || 'Unknown',
        teamShort: team?.shortName || 'UNK',
        teamColor: team?.color || '#64748b',
        matches: 0,
        innings: 0,
        notOuts: 0,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        highScore: 0,
        highScoreNotOut: false,
        fifties: 0,
        hundreds: 0,
        battingAvg: null,
        strikeRate: 0,
        bowlingInnings: 0,
        ballsBowled: 0,
        oversDisplay: '0.0',
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
        bowlingAvg: null,
        bestWickets: 0,
        bestRuns: 0,
        motmCount: 0,
        mvpScore: 0,
        matchIds: new Set<string>(),
        dismissals: 0,
      };
      players.set(key, existing);
    }
    return existing;
  };

  for (const m of tournament.matches) {
    if (m.status !== 'completed' || !m.cricket) continue;

    for (const b of m.cricket.batters) {
      if (!b.playerName.trim()) continue;
      const p = ensurePlayer(b.playerName, b.teamId);
      p.matchIds.add(m.id);
      p.innings += 1;
      if (!b.isOut) p.notOuts += 1;
      else p.dismissals += 1;

      p.runs += b.runs;
      p.balls += b.balls;
      p.fours += b.fours;
      p.sixes += b.sixes;

      if (b.runs > p.highScore || (b.runs === p.highScore && !b.isOut && p.highScoreNotOut === false)) {
        p.highScore = b.runs;
        p.highScoreNotOut = !b.isOut;
      }
      if (b.runs >= 100) p.hundreds += 1;
      else if (b.runs >= 50) p.fifties += 1;
    }

    for (const bw of m.cricket.bowlers) {
      if (!bw.playerName.trim()) continue;
      const p = ensurePlayer(bw.playerName, bw.teamId);
      p.matchIds.add(m.id);
      p.bowlingInnings += 1;
      const balls = parseOversToBalls(bw.overs);
      p.ballsBowled += balls;
      p.maidens += bw.maidens;
      p.runsConceded += bw.runsConceded;
      p.wickets += bw.wickets;

      if (
        bw.wickets > p.bestWickets ||
        (bw.wickets === p.bestWickets && (p.bestWickets === 0 || bw.runsConceded < p.bestRuns))
      ) {
        p.bestWickets = bw.wickets;
        p.bestRuns = bw.runsConceded;
      }
    }

    if (m.cricket.motm) {
      const motmKey = normalizePlayerKey(m.cricket.motm);
      for (const p of players.values()) {
        if (p.matchIds.has(m.id) && normalizePlayerKey(p.playerName) === motmKey) {
          p.motmCount += 1;
        }
      }
    }
  }

  return Array.from(players.values())
    .map((p) => {
      const matches = p.matchIds.size;
      const battingAvg = p.dismissals > 0 ? Number((p.runs / p.dismissals).toFixed(2)) : p.innings > 0 ? p.runs : null;
      const strikeRate = p.balls > 0 ? Number(((p.runs / p.balls) * 100).toFixed(2)) : 0;
      const economy = p.ballsBowled > 0 ? Number((p.runsConceded / (p.ballsBowled / 6)).toFixed(2)) : 0;
      const bowlingAvg = p.wickets > 0 ? Number((p.runsConceded / p.wickets).toFixed(2)) : null;

      // Balanced Cricket Tournament MVP Formula
      const srBonus = p.balls >= 15 && strikeRate > 120 ? (strikeRate - 120) * 0.25 : 0;
      const ecoBonus = p.ballsBowled >= 12 && economy < 7 ? (7 - economy) * 5 : 0;
      const mvpScore = Number(
        (
          p.runs * 1 +
          p.fours * 1 +
          p.sixes * 2 +
          p.fifties * 15 +
          p.hundreds * 30 +
          p.wickets * 25 +
          p.maidens * 5 +
          p.motmCount * 20 +
          srBonus +
          ecoBonus
        ).toFixed(1)
      );

      return {
        ...p,
        matches,
        battingAvg,
        strikeRate,
        oversDisplay: ballsToOversDisplay(p.ballsBowled),
        economy,
        bowlingAvg,
        mvpScore,
      };
    })
    .sort((a, b) => b.mvpScore - a.mvpScore);
}

export function computeFootballPlayerRankings(tournament: Tournament): FootballPlayerRanking[] {
  const teamMap = new Map(tournament.teams.map((t) => [t.id, t]));
  const rosterByTeam = buildTournamentRosterByTeam(tournament);
  const players = new Map<string, FootballPlayerRanking & { ratingSum: number; ratingCount: number }>();

  for (const m of tournament.matches) {
    if (m.status !== 'completed' || !m.football) continue;

    for (const ps of m.football.playerStats) {
      if (!ps.playerName.trim()) continue;
      const candidates = rosterByTeam.get(ps.teamId) || [];
      const { matchedName } = matchCanonicalPlayerName(ps.playerName.trim(), candidates);
      const cleanName = matchedName || ps.playerName.trim();
      const key = `${ps.teamId}::${normalizePlayerKey(cleanName) || cleanName.toLowerCase()}`;
      let existing = players.get(key);
      if (!existing) {
        const team = teamMap.get(ps.teamId);
        existing = {
          key,
          playerName: cleanName,
          teamId: ps.teamId,
          teamName: team?.name || 'Unknown',
          teamShort: team?.shortName || 'UNK',
          teamColor: team?.color || '#64748b',
          matches: 0,
          goals: 0,
          assists: 0,
          goalContributions: 0,
          saves: 0,
          cleanSheets: 0,
          yellowCards: 0,
          redCards: 0,
          motmCount: 0,
          avgRating: 0,
          mvpScore: 0,
          ratingSum: 0,
          ratingCount: 0,
        };
        players.set(key, existing);
      }

      existing.matches += 1;
      existing.goals += ps.goals;
      existing.assists += ps.assists;
      existing.goalContributions += ps.goals + ps.assists;
      existing.saves += ps.saves;
      if (ps.cleanSheet) existing.cleanSheets += 1;
      existing.yellowCards += ps.yellowCards;
      existing.redCards += ps.redCards;
      if (
        ps.motm ||
        (m.football.motm && normalizePlayerKey(m.football.motm) === normalizePlayerKey(cleanName))
      ) {
        existing.motmCount += 1;
      }
      if (ps.rating > 0) {
        existing.ratingSum += ps.rating;
        existing.ratingCount += 1;
      }
    }
  }

  return Array.from(players.values())
    .map((p) => {
      const avgRating = p.ratingCount > 0 ? Number((p.ratingSum / p.ratingCount).toFixed(2)) : 7.0;
      const mvpScore = Number(
        (
          p.goals * 10 +
          p.assists * 7 +
          p.motmCount * 15 +
          p.cleanSheets * 6 +
          p.saves * 1.5 +
          avgRating * 2 -
          p.yellowCards * 2 -
          p.redCards * 6
        ).toFixed(1)
      );
      return {
        ...p,
        avgRating,
        mvpScore,
      };
    })
    .sort((a, b) => b.mvpScore - a.mvpScore);
}

export interface MatchImpactPlayer {
  key: string;
  playerName: string;
  teamId: string;
  teamShort: string;
  teamColor: string;
  batImpact: number;
  bowlImpact: number;
  winBonus: number;
  impactScore: number;
  summary: string;
}

export function computeCricketMatchImpact(
  homeTeam: Team,
  awayTeam: Team,
  homeInnings: CricketInnings,
  awayInnings: CricketInnings,
  batters: CricketBatterStat[],
  bowlers: CricketBowlerStat[],
  options?: {
    isTest?: boolean;
    homeSecondInnings?: CricketInnings;
    awaySecondInnings?: CricketInnings;
    resultOverride?: 'auto' | 'draw' | 'home' | 'away';
  }
): MatchImpactPlayer[] {
  const isTest = Boolean(options?.isTest);
  const homeTotal = homeInnings.runs + (isTest ? options?.homeSecondInnings?.runs || 0 : 0);
  const awayTotal = awayInnings.runs + (isTest ? options?.awaySecondInnings?.runs || 0 : 0);

  let winnerTeamId: string | undefined;
  if (isTest && options?.resultOverride === 'draw') {
    winnerTeamId = undefined;
  } else if (isTest && options?.resultOverride === 'home') {
    winnerTeamId = homeTeam.id;
  } else if (isTest && options?.resultOverride === 'away') {
    winnerTeamId = awayTeam.id;
  } else if (homeTotal > awayTotal) {
    winnerTeamId = homeTeam.id;
  } else if (awayTotal > homeTotal) {
    winnerTeamId = awayTeam.id;
  }

  const totalOversDec =
    (parseOversToBalls(homeInnings.overs) +
      parseOversToBalls(awayInnings.overs) +
      (isTest
        ? parseOversToBalls(options?.homeSecondInnings?.overs || 0) +
          parseOversToBalls(options?.awaySecondInnings?.overs || 0)
        : 0)) /
    6;
  const totalRuns = homeTotal + awayTotal;
  const matchRPO =
    totalOversDec > 0 ? Math.min(22, Math.max(isTest ? 2.5 : 5, totalRuns / totalOversDec)) : isTest ? 3.5 : 9.0;

  const totalBatBalls = batters.reduce((s, b) => s + b.balls, 0);
  const totalBatRuns = batters.reduce((s, b) => s + b.runs, 0);
  const matchSR =
    totalBatBalls > 0 ? Math.min(250, Math.max(100, (totalBatRuns / totalBatBalls) * 100)) : 135;

  const map = new Map<
    string,
    {
      playerName: string;
      team: Team;
      batImpact: number;
      bowlImpact: number;
      batText?: string;
      bowlText?: string;
    }
  >();

  const normKey = (teamId: string, name: string) =>
    `${teamId}::${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  const getTeam = (id: string) => (id === awayTeam.id ? awayTeam : homeTeam);

  for (const b of batters) {
    if (!b.playerName.trim()) continue;
    const key = normKey(b.teamId, b.playerName);
    const entry = map.get(key) || {
      playerName: b.playerName.trim(),
      team: getTeam(b.teamId),
      batImpact: 0,
      bowlImpact: 0,
    };

    const sr = b.balls > 0 ? (b.runs / b.balls) * 100 : 0;
    const milestone =
      b.runs >= 100 ? 40 : b.runs >= 75 ? 25 : b.runs >= 50 ? 16 : b.runs >= 25 ? 7 : 0;
    const duckPenalty = b.runs === 0 && b.isOut ? -5 : 0;
    const srDelta =
      b.balls >= 5
        ? Math.max(-10, Math.min(25, ((sr - matchSR) / 25) * (b.runs / 20)))
        : 0;

    entry.batImpact += b.runs + b.fours + b.sixes * 2 + milestone + duckPenalty + srDelta;
    const batRunText = `${b.runs}${b.isOut ? '' : '*'} (${b.balls}b)`;
    entry.batText = entry.batText ? `${entry.batText} & ${batRunText}` : batRunText;
    map.set(key, entry);
  }

  for (const bw of bowlers) {
    if (!bw.playerName.trim()) continue;
    const key = normKey(bw.teamId, bw.playerName);
    const entry = map.get(key) || {
      playerName: bw.playerName.trim(),
      team: getTeam(bw.teamId),
      batImpact: 0,
      bowlImpact: 0,
    };

    const balls = parseOversToBalls(bw.overs);
    const oversDec = balls / 6;
    const eco = oversDec > 0 ? bw.runsConceded / oversDec : matchRPO;
    const haulBonus =
      bw.wickets >= 5 ? 32 : bw.wickets >= 4 ? 20 : bw.wickets >= 3 ? 10 : 0;
    const ecoDelta =
      balls >= 6 ? Math.max(-15, Math.min(30, (matchRPO - eco) * oversDec * 1.5)) : 0;

    entry.bowlImpact += bw.wickets * 25 + bw.maidens * 8 + haulBonus + ecoDelta;
    const bowlRunText = `${bw.wickets}/${bw.runsConceded} (${bw.overs})`;
    entry.bowlText = entry.bowlText ? `${entry.bowlText} & ${bowlRunText}` : bowlRunText;
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, p]) => {
      const winBonus = winnerTeamId && p.team.id === winnerTeamId ? 15 : 0;
      const total = Number((p.batImpact + p.bowlImpact + winBonus).toFixed(1));
      const parts = [p.batText, p.bowlText].filter(Boolean);
      return {
        key,
        playerName: p.playerName,
        teamId: p.team.id,
        teamShort: p.team.shortName,
        teamColor: p.team.color,
        batImpact: Number(p.batImpact.toFixed(1)),
        bowlImpact: Number(p.bowlImpact.toFixed(1)),
        winBonus,
        impactScore: total,
        summary: parts.join(' • '),
      };
    })
    .sort((a, b) => b.impactScore - a.impactScore);
}

export function computeFootballMatchImpact(
  homeTeam: Team,
  awayTeam: Team,
  homeGoals: number,
  awayGoals: number,
  playerStats: FootballPlayerStat[]
): MatchImpactPlayer[] {
  const winnerTeamId =
    homeGoals > awayGoals ? homeTeam.id : awayGoals > homeGoals ? awayTeam.id : undefined;

  return playerStats
    .filter((p) => p.playerName.trim() !== '')
    .map((p) => {
      const team = p.teamId === awayTeam.id ? awayTeam : homeTeam;
      const winBonus = winnerTeamId && team.id === winnerTeamId ? 8 : 0;
      const perf =
        p.goals * 12 +
        p.assists * 8 +
        p.saves * 1.5 +
        (p.cleanSheet ? 8 : 0) +
        p.rating * 3 -
        p.yellowCards * 3 -
        p.redCards * 10;
      const total = Number((perf + winBonus).toFixed(1));
      const parts: string[] = [];
      if (p.goals > 0) parts.push(`${p.goals}G`);
      if (p.assists > 0) parts.push(`${p.assists}A`);
      if (p.saves > 0) parts.push(`${p.saves}Sv`);
      if (p.cleanSheet) parts.push('CS');
      parts.push(`${p.rating.toFixed(1)}★`);

      return {
        key: `${p.teamId}::${p.playerName.toLowerCase()}`,
        playerName: p.playerName.trim(),
        teamId: team.id,
        teamShort: team.shortName,
        teamColor: team.color,
        batImpact: Number(perf.toFixed(1)),
        bowlImpact: 0,
        winBonus,
        impactScore: total,
        summary: parts.join(' • '),
      };
    })
    .sort((a, b) => b.impactScore - a.impactScore);
}
