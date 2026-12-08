import { MOCK_GAMES, MOCK_ROSTER, MOCK_TEAMS } from '../data/mockTournament';
import {
  Game,
  PenaltyEvent,
  PlayerRosterEntry,
  ScoringEvent,
  TournamentSnapshot,
} from '../types/tournament';

export interface SyncDiffResult {
  snapshot: TournamentSnapshot;
  newlyFinalizedGames: Game[];
}

export interface TournamentDataSource {
  readonly name: string;
  fetchSnapshot(): Promise<TournamentSnapshot>;
}

/**
 * Identifies games that transitioned from non-FINAL -> FINAL between two snapshots.
 * Used to ensure Gemini AI scouting is ONLY triggered on newly completed games.
 */
export function diffNewlyFinalizedGames(
  previousGames: Game[],
  nextGames: Game[]
): Game[] {
  const prevStatusById = new Map(previousGames.map((g) => [g.id, g.status]));
  return nextGames.filter((game) => {
    const prevStatus = prevStatusById.get(game.id);
    return game.status === 'FINAL' && prevStatus !== 'FINAL';
  });
}

/**
 * Local realistic 8-team, 2-pool CMHA tournament dataset for instant dev/demo use.
 */
export class MockSpordleSource implements TournamentDataSource {
  readonly name = 'MockSpordleSource (CMHA U13 C Demo)';

  async fetchSnapshot(): Promise<TournamentSnapshot> {
    return {
      teams: structuredClone(MOCK_TEAMS),
      roster: structuredClone(MOCK_ROSTER),
      games: structuredClone(MOCK_GAMES),
      lastSyncedAt: new Date().toISOString(),
    };
  }
}

export interface SpordleJsonSourceConfig {
  /** Public Spordle JSON endpoint or Cloudflare Worker cached JSON endpoint */
  endpointUrl: string;
  /** Optional bearer token or custom header if proxied */
  apiKey?: string;
  /** Poll interval in milliseconds (defaults to 5 minutes) */
  pollIntervalMs?: number;
}

/**
 * Production Spordle JSON adapter designed to consume either:
 * 1) A Cloudflare Worker cached snapshot endpoint (recommended 5-min cron architecture), or
 * 2) Direct public Spordle JSON schedule/game-sheet endpoints.
 */
export class SpordleJsonSource implements TournamentDataSource {
  readonly name = 'SpordleJsonSource';
  private readonly config: Required<Pick<SpordleJsonSourceConfig, 'endpointUrl' | 'pollIntervalMs'>> &
    Pick<SpordleJsonSourceConfig, 'apiKey'>;
  private lastGames: Game[] = [];
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(config: SpordleJsonSourceConfig) {
    this.config = {
      endpointUrl: config.endpointUrl,
      apiKey: config.apiKey,
      pollIntervalMs: config.pollIntervalMs ?? 5 * 60 * 1000,
    };
  }

  async fetchSnapshot(): Promise<TournamentSnapshot> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const res = await fetch(this.config.endpointUrl, { headers });
    if (!res.ok) {
      throw new Error(`Spordle sync failed (${res.status} ${res.statusText})`);
    }

    const raw = (await res.json()) as Partial<TournamentSnapshot>;
    if (!Array.isArray(raw.teams) || !Array.isArray(raw.games)) {
      throw new Error(
        'Unexpected Spordle payload shape. Expected { teams: Team[], games: Game[], roster?: PlayerRosterEntry[] }.'
      );
    }

    return {
      teams: raw.teams,
      roster: raw.roster ?? [],
      games: raw.games,
      lastSyncedAt: raw.lastSyncedAt ?? new Date().toISOString(),
    };
  }

  /**
   * Fetches the latest snapshot and diffs against previous games, returning only
   * games that newly transitioned to FINAL so callers can trigger AI scouting once.
   */
  async syncWithDiff(): Promise<SyncDiffResult> {
    const snapshot = await this.fetchSnapshot();
    const newlyFinalizedGames = diffNewlyFinalizedGames(this.lastGames, snapshot.games);
    this.lastGames = snapshot.games;
    return { snapshot, newlyFinalizedGames };
  }

  /**
   * Starts a 5-minute polling loop (for client-side fallback when not using SSE/Worker push).
   */
  startPolling(onSync: (result: SyncDiffResult) => void, onError?: (err: unknown) => void): void {
    this.stopPolling();
    const run = async () => {
      try {
        const result = await this.syncWithDiff();
        onSync(result);
      } catch (err) {
        onError?.(err);
      }
    };
    void run();
    this.timerId = setInterval(() => void run(), this.config.pollIntervalMs);
  }

  stopPolling(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

const SAMPLE_INFRACTIONS = [
  'Tripping',
  'Hooking',
  'Body Contact',
  'Slashing',
  'Interference',
  'Roughing',
  'Holding',
];

/**
 * Generates a realistic completed game sheet (goals, assists, penalties) for dev simulation.
 */
export function buildSimulatedFinalGame(
  game: Game,
  roster: PlayerRosterEntry[],
  customScore?: { homeScore: number; awayScore: number }
): Game {
  const isPlayoff = game.stage !== 'ROUND_ROBIN';
  let homeScore = customScore?.homeScore ?? Math.floor(Math.random() * 6);
  let awayScore = customScore?.awayScore ?? Math.floor(Math.random() * 6);

  // Playoffs cannot end in a tie
  if (isPlayoff && homeScore === awayScore) {
    homeScore += 1;
  }

  const homeSkaters = roster.filter((p) => p.teamId === game.homeTeamId && p.position !== 'G');
  const awaySkaters = roster.filter((p) => p.teamId === game.awayTeamId && p.position !== 'G');

  const pickRandom = <T,>(arr: T[]): T | undefined =>
    arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined;

  const scoringSummary: ScoringEvent[] = [];
  const addGoalsForTeam = (teamId: string, count: number, skaters: PlayerRosterEntry[]) => {
    for (let i = 0; i < count; i++) {
      const scorer = pickRandom(skaters);
      const assist1 = pickRandom(skaters.filter((s) => s.playerId !== scorer?.playerId));
      const period = (Math.floor(Math.random() * 3) + 1) as 1 | 2 | 3;
      const mins = String(Math.floor(Math.random() * 14) + 1).padStart(2, '0');
      const secs = String(Math.floor(Math.random() * 59)).padStart(2, '0');
      const roll = Math.random();
      const strength: ScoringEvent['strength'] = roll < 0.25 ? 'PP' : roll < 0.32 ? 'SH' : 'EV';

      scoringSummary.push({
        period,
        time: `${mins}:${secs}`,
        teamId,
        scorerId: scorer?.playerId ?? `${teamId}-unknown`,
        scorerName: scorer?.name ?? 'Team Scorer',
        scorerNumber: scorer?.jerseyNumber ?? 99,
        assist1Id: assist1?.playerId,
        assist1Name: assist1?.name,
        strength,
      });
    }
  };

  addGoalsForTeam(game.homeTeamId, homeScore, homeSkaters);
  addGoalsForTeam(game.awayTeamId, awayScore, awaySkaters);

  const penaltySummary: PenaltyEvent[] = [];
  const addPenaltiesForTeam = (teamId: string, skaters: PlayerRosterEntry[]): number => {
    const count = Math.floor(Math.random() * 4) + 1; // 1 to 4 minors
    let totalPim = 0;
    for (let i = 0; i < count; i++) {
      const player = pickRandom(skaters);
      const period = (Math.floor(Math.random() * 3) + 1) as 1 | 2 | 3;
      const mins = String(Math.floor(Math.random() * 14) + 1).padStart(2, '0');
      const secs = String(Math.floor(Math.random() * 59)).padStart(2, '0');
      const minutes = Math.random() < 0.15 ? 4 : 2;
      totalPim += minutes;
      penaltySummary.push({
        period,
        time: `${mins}:${secs}`,
        teamId,
        playerId: player?.playerId ?? `${teamId}-pen`,
        playerName: player?.name ?? 'Team Skater',
        playerNumber: player?.jerseyNumber ?? 0,
        infraction: SAMPLE_INFRACTIONS[Math.floor(Math.random() * SAMPLE_INFRACTIONS.length)],
        minutes,
      });
    }
    return totalPim;
  };

  const homePim = addPenaltiesForTeam(game.homeTeamId, homeSkaters);
  const awayPim = addPenaltiesForTeam(game.awayTeamId, awaySkaters);

  scoringSummary.sort((a, b) => Number(a.period) - Number(b.period));
  penaltySummary.sort((a, b) => Number(a.period) - Number(b.period));

  return {
    ...game,
    status: 'FINAL',
    homeScore,
    awayScore,
    homePim,
    awayPim,
    scoringSummary,
    penaltySummary,
  };
}
