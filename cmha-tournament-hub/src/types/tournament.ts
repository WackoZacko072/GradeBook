export type PoolName = 'Pool A' | 'Pool B';

export type TiebreakerKey =
  | 'head_to_head'
  | 'wins'
  | 'goal_diff'
  | 'gfa_percentage'
  | 'goals_against'
  | 'least_pim'
  | 'coin_toss';

export type GameStage = 'ROUND_ROBIN' | 'SEMI' | 'BRONZE' | 'GOLD';

export type GameStatus = 'SCHEDULED' | 'LIVE' | 'FINAL';

export interface PlayoffMatchupRule {
  id: string; // e.g., 'SF1', 'SF2', 'BRONZE', 'GOLD'
  label: string; // e.g., 'Semifinal 1', 'Bronze Medal', 'Gold Medal'
  stage: Exclude<GameStage, 'ROUND_ROBIN'>;
  homeSeed: string; // e.g., 'Pool A #1', 'Winner SF1', 'Loser SF1'
  awaySeed: string; // e.g., 'Pool B #2', 'Winner SF2', 'Loser SF2'
  rink?: string;
  startTime?: string;
}

export interface CoachQuickFacts {
  timeouts: string;
  mercyRule: string;
  playoffOT: string;
  periodLengths: string;
  otherNotes: string[];
}

export interface TournamentRules {
  tournamentName: string;
  division: string;
  lockedAt?: string;
  points: {
    win: number;
    tie: number;
    loss: number;
    otLoss?: number;
  };
  maxGoalDiffPerGame: number;
  tiebreakers: {
    twoTeam: TiebreakerKey[];
    threePlusTeam: TiebreakerKey[];
    revertToTwoTeamAfterTopSeed: boolean;
  };
  playoffFormat: PlayoffMatchupRule[];
  coachQuickFacts: CoachQuickFacts;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  association: string;
  division: string;
  pool: PoolName;
  logoColor: string;
}

export interface PlayerRosterEntry {
  playerId: string;
  teamId: string;
  jerseyNumber: number;
  name: string;
  position: 'F' | 'D' | 'G';
}

export interface PlayerStat {
  playerId: string;
  teamId: string;
  jerseyNumber: number;
  name: string;
  position: 'F' | 'D' | 'G';
  gp: number;
  goals: number;
  assists: number;
  points: number;
  pim: number;
  ppGoals: number;
  shGoals: number;
}

export interface ScoringEvent {
  period: 1 | 2 | 3 | 'OT';
  time: string; // e.g. '11:42'
  teamId: string;
  scorerId: string;
  scorerName: string;
  scorerNumber: number;
  assist1Id?: string;
  assist1Name?: string;
  assist2Id?: string;
  assist2Name?: string;
  strength: 'EV' | 'PP' | 'SH' | 'EN';
}

export interface PenaltyEvent {
  period: 1 | 2 | 3 | 'OT';
  time: string;
  teamId: string;
  playerId: string;
  playerName: string;
  playerNumber: number;
  infraction: string;
  minutes: number;
}

export interface Game {
  id: string;
  gameNumber: number;
  stage: GameStage;
  status: GameStatus;
  startTime: string; // ISO string
  rink: string;
  pool?: PoolName;
  bracketSlotId?: string; // 'SF1' | 'SF2' | 'BRONZE' | 'GOLD'
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  homePim: number;
  awayPim: number;
  scoringSummary: ScoringEvent[];
  penaltySummary: PenaltyEvent[];
}

export interface StandingRow {
  teamId: string;
  pool: PoolName;
  gp: number;
  w: number;
  l: number;
  t: number;
  pts: number;
  gf: number;
  ga: number;
  rawDiff: number;
  cappedDiff: number;
  gfaPct: number; // GF / (GF + GA) as decimal 0..1
  pim: number;
  rank: number;
  tiebreakerReason?: string;
}

export interface ScoutingPlayerWatch {
  jerseyNumber?: number;
  name: string;
  note: string;
}

export interface ScoutingReport {
  teamId: string;
  updatedAt: string;
  summary: string;
  playersToWatch: ScoutingPlayerWatch[];
  disciplineNotes: string;
  specialTeamsNotes: string;
  keysToBeatThem: string[];
  source?: 'ai' | 'mock';
}

export interface BracketMatchup {
  id: string;
  label: string;
  stage: Exclude<GameStage, 'ROUND_ROBIN'>;
  homeSeedLabel: string;
  awaySeedLabel: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeScore?: number;
  awayScore?: number;
  winnerTeamId?: string;
  loserTeamId?: string;
  status: 'PROJECTED' | 'CONFIRMED' | 'LIVE' | 'FINAL';
  rink: string;
  startTime: string;
  gameId?: string;
}

export interface ClinchingScenario {
  teamId: string;
  status: 'CLINCHED_FIRST' | 'CLINCHED_PLAYOFFS' | 'IN_CONTENTION' | 'ELIMINATED';
  badgeLabel: string;
  detail: string;
  magicNumberPoints?: number;
}

export interface TeamStatsSummary {
  teamId: string;
  gp: number;
  gf: number;
  ga: number;
  ppGoals: number;
  shGoals: number;
  pim: number;
  pimPerGame: number;
  goalsPerGame: number;
  goalsAgainstPerGame: number;
}

export interface TournamentSnapshot {
  teams: Team[];
  roster: PlayerRosterEntry[];
  games: Game[];
  lastSyncedAt: string;
}
