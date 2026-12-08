import {
  BracketMatchup,
  Game,
  PoolName,
  StandingRow,
  TournamentRules,
} from '../types/tournament';

function isPoolRoundRobinComplete(pool: PoolName, games: Game[]): boolean {
  const poolGames = games.filter((g) => g.stage === 'ROUND_ROBIN' && g.pool === pool);
  return poolGames.length > 0 && poolGames.every((g) => g.status === 'FINAL');
}

interface ResolvedSeed {
  teamId?: string;
  confirmed: boolean;
}

function resolveSeedReference(
  seedRef: string,
  standings: Record<PoolName, StandingRow[]>,
  poolComplete: Record<PoolName, boolean>,
  resolvedMatchups: Map<string, BracketMatchup>
): ResolvedSeed {
  // Pattern 1: "Pool A #1", "Pool B #2"
  const poolMatch = seedRef.match(/^(Pool [AB])\s*#(\d+)$/i);
  if (poolMatch) {
    const pool = (poolMatch[1].toLowerCase() === 'pool a' ? 'Pool A' : 'Pool B') as PoolName;
    const rank = Number(poolMatch[2]);
    const row = standings[pool]?.find((r) => r.rank === rank);
    return {
      teamId: row?.teamId,
      confirmed: poolComplete[pool] && Boolean(row?.teamId),
    };
  }

  // Pattern 2: "Winner SF1", "Loser SF2"
  const bracketMatch = seedRef.match(/^(Winner|Loser)\s+([A-Za-z0-9_-]+)$/i);
  if (bracketMatch) {
    const outcome = bracketMatch[1].toLowerCase();
    const sourceId = bracketMatch[2];
    const source = resolvedMatchups.get(sourceId);
    if (!source) return { confirmed: false };

    if (source.status === 'FINAL') {
      const teamId = outcome === 'winner' ? source.winnerTeamId : source.loserTeamId;
      return { teamId, confirmed: Boolean(teamId) };
    }

    // Projected preview: higher seed (homeTeamId) projected to advance if SF not final yet
    return { teamId: undefined, confirmed: false };
  }

  return { confirmed: false };
}

/**
 * Generates live/projected Semifinals, Bronze, and Gold medal bracket matchups
 * from pool standings, playoff game results, and tournament rules.
 */
export function generateBracket(
  standings: Record<PoolName, StandingRow[]>,
  games: Game[],
  rules: TournamentRules
): BracketMatchup[] {
  const poolComplete: Record<PoolName, boolean> = {
    'Pool A': isPoolRoundRobinComplete('Pool A', games),
    'Pool B': isPoolRoundRobinComplete('Pool B', games),
  };

  // Ensure Semifinals are resolved before Bronze/Gold so Winner/Loser references work
  const orderedRules = [...rules.playoffFormat].sort((a, b) => {
    const order = { SEMI: 1, BRONZE: 2, GOLD: 3 };
    return order[a.stage] - order[b.stage];
  });

  const resolvedMap = new Map<string, BracketMatchup>();
  const matchups: BracketMatchup[] = [];

  for (const rule of orderedRules) {
    const homeResolved = resolveSeedReference(
      rule.homeSeed,
      standings,
      poolComplete,
      resolvedMap
    );
    const awayResolved = resolveSeedReference(
      rule.awaySeed,
      standings,
      poolComplete,
      resolvedMap
    );

    const existingGame = games.find((g) => g.bracketSlotId === rule.id);

    const homeTeamId = existingGame?.homeTeamId || homeResolved.teamId;
    const awayTeamId = existingGame?.awayTeamId || awayResolved.teamId;

    let status: BracketMatchup['status'] =
      homeResolved.confirmed && awayResolved.confirmed ? 'CONFIRMED' : 'PROJECTED';
    let winnerTeamId: string | undefined;
    let loserTeamId: string | undefined;

    if (existingGame) {
      if (existingGame.status === 'FINAL') {
        status = 'FINAL';
        if (existingGame.homeScore >= existingGame.awayScore) {
          winnerTeamId = existingGame.homeTeamId;
          loserTeamId = existingGame.awayTeamId;
        } else {
          winnerTeamId = existingGame.awayTeamId;
          loserTeamId = existingGame.homeTeamId;
        }
      } else if (existingGame.status === 'LIVE') {
        status = 'LIVE';
      }
    }

    const matchup: BracketMatchup = {
      id: rule.id,
      label: rule.label,
      stage: rule.stage,
      homeSeedLabel: rule.homeSeed,
      awaySeedLabel: rule.awaySeed,
      homeTeamId,
      awayTeamId,
      homeScore: existingGame?.status !== 'SCHEDULED' ? existingGame?.homeScore : undefined,
      awayScore: existingGame?.status !== 'SCHEDULED' ? existingGame?.awayScore : undefined,
      winnerTeamId,
      loserTeamId,
      status,
      rink: existingGame?.rink ?? rule.rink ?? 'TBD Rink',
      startTime: existingGame?.startTime ?? rule.startTime ?? '',
      gameId: existingGame?.id,
    };

    resolvedMap.set(rule.id, matchup);
    matchups.push(matchup);
  }

  return matchups;
}
