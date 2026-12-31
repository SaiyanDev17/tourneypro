export type SportType = 'cricket' | 'football';

export type TournamentFormat = 'tournament' | 'bilateral' | 'tri-series' | 'four-team';
export type TeamCountOption = 2 | 3 | 4 | 6 | 8 | 10 | 12 | 16;
export type GroupCountOption = 1 | 2 | 4 | 6 | 8;
export type CricketMatchFormat = 'T5' | 'T10' | 'T20' | 'ODI' | 'Test' | 'Custom';

export interface BilateralFormatLeg {
  format: CricketMatchFormat;
  label: string;
  maxOvers: number;
  count: number;
  isTest?: boolean;
}

export interface BilateralConfig {
  cricketLegs?: BilateralFormatLeg[];
  footballMatches?: number;
}

export type PostGroupMode = 'knockout' | 'super';
export type SuperStageEndMode = 'final' | 'sf-final' | 'none';

export interface SuperStageConfig {
  label: string; // e.g., 'Super 4', 'Super 6', 'Super 8'
  teamCount: number; // 4, 6, 8, etc.
  legs: 1 | 2;
  carryForwardPoints: boolean;
  endMode: SuperStageEndMode;
  teamIds?: string[]; // locked qualified teams once Super Stage is generated
}

export type MatchStage = 'group' | 'super' | 'qf' | 'sf' | 'final';

export interface Team {
  id: string;
  name: string;
  shortName: string;
  groupIndex: number;
  color: string;
}

export interface CricketInnings {
  runs: number;
  wickets: number;
  overs: number; // e.g., 19.4 means 19 overs and 4 balls
  allOut: boolean;
}

export interface CricketBatterStat {
  id: string;
  playerName: string;
  teamId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
}

export interface CricketBowlerStat {
  id: string;
  playerName: string;
  teamId: string;
  overs: number; // e.g. 4.0 or 3.2
  maidens: number;
  runsConceded: number;
  wickets: number;
}

export interface CricketMatchData {
  maxOvers: number;
  format?: CricketMatchFormat;
  isTest?: boolean;
  battedFirst?: 'home' | 'away';
  homeInnings: CricketInnings;
  awayInnings: CricketInnings;
  homeSecondInnings?: CricketInnings;
  awaySecondInnings?: CricketInnings;
  resultOverride?: 'auto' | 'draw' | 'home' | 'away';
  batters: CricketBatterStat[];
  bowlers: CricketBowlerStat[];
  motm?: string;
}

export interface FootballPlayerStat {
  id: string;
  playerName: string;
  teamId: string;
  goals: number;
  assists: number;
  saves: number;
  cleanSheet: boolean;
  yellowCards: number;
  redCards: number;
  rating: number; // 1.0 - 10.0
  motm: boolean;
}

export interface FootballMatchData {
  homeGoals: number;
  awayGoals: number;
  penaltiesHome?: number;
  penaltiesAway?: number;
  playerStats: FootballPlayerStat[];
  motm?: string;
}

export interface Match {
  id: string;
  stage: MatchStage;
  groupIndex?: number;
  roundLabel: string;
  formatLabel?: string;
  matchNumber: number;
  homeTeamId?: string;
  awayTeamId?: string;
  status: 'scheduled' | 'completed';
  winnerId?: string | 'draw';
  cricket?: CricketMatchData;
  football?: FootballMatchData;
  screenshotName?: string;
}

export interface Tournament {
  id: string;
  name: string;
  sport: SportType;
  format?: TournamentFormat;
  createdAt: string;
  teamCount: TeamCountOption;
  groupCount: GroupCountOption;
  maxOvers: number; // used for cricket
  seriesIsTest?: boolean; // used when tri-series or 4-team series is all Test matches
  seriesLegs?: 1 | 2; // single or double round-robin for tri-series / 4-team series
  bilateralConfig?: BilateralConfig;
  qualifiersPerGroup: 1 | 2 | 3 | 4;
  postGroupMode?: PostGroupMode;
  superStageConfig?: SuperStageConfig;
  teams: Team[];
  matches: Match[];
  groupsLocked?: boolean;
  status: 'group' | 'super' | 'knockout' | 'completed';
  championTeamId?: string;
}

export interface CricketStandingRow {
  team: Team;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
  nrr: number;
}

export interface FootballStandingRow {
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface CricketPlayerRanking {
  key: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShort: string;
  teamColor: string;
  matches: number;
  innings: number;
  notOuts: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  highScore: number;
  highScoreNotOut: boolean;
  fifties: number;
  hundreds: number;
  battingAvg: number | null;
  strikeRate: number;
  bowlingInnings: number;
  ballsBowled: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  bowlingAvg: number | null;
  bestWickets: number;
  bestRuns: number;
  motmCount: number;
  mvpScore: number;
}

export interface FootballPlayerRanking {
  key: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShort: string;
  teamColor: string;
  matches: number;
  goals: number;
  assists: number;
  goalContributions: number;
  saves: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  motmCount: number;
  avgRating: number;
  mvpScore: number;
}
