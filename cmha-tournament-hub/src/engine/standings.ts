import {
  Game,
  PoolName,
  StandingRow,
  Team,
  TiebreakerKey,
  TournamentRules,
} from '../types/tournament';

const TIEBREAKER_LABELS: Record<TiebreakerKey, string> = {
  head_to_head: 'Head-to-Head',
  wins: 'Most Wins',
  goal_diff: 'Capped Goal Diff',
  gfa_percentage: 'GFA%',
  goals_against: 'Fewer Goals Against',
  least_pim: 'Least PIM',
  coin_toss: 'Coin Toss',
};

export function getTiebreakerLabel(key: TiebreakerKey): string {
  return TIEBREAKER_LABELS[key];
}

/**
 * Computes raw team statistics from FINAL round-robin games, applying the
 * tournament's per-game goal differential cap.
 */
function buildBaseRows(
  teams: Team[],
  finalRrGames: Game[],
  rules: TournamentRules
): Map<string, StandingRow> {
  const rows = new Map<string, StandingRow>();
  const cap = Math.max(1, rules.maxGoalDiffPerGame);

  for (const team of teams) {
    rows.set(team.id, {
      teamId: team.id,
      pool: team.pool,
      gp: 0,
      w: 0,
      l: 0,
      t: 0,
      pts: 0,
      gf: 0,
      ga: 0,
      rawDiff: 0,
      cappedDiff: 0,
      gfaPct: 0,
      pim: 0,
      rank: 0,
    });
  }

  for (const game of finalRrGames) {
    const home = rows.get(game.homeTeamId);
    const away = rows.get(game.awayTeamId);
    if (!home || !away) continue;

    home.gp += 1;
    away.gp += 1;

    home.gf += game.homeScore;
    home.ga += game.awayScore;
    away.gf += game.awayScore;
    away.ga += game.homeScore;

    home.pim += game.homePim;
    away.pim += game.awayPim;

    const rawHomeDiff = game.homeScore - game.awayScore;
    const cappedHomeDiff = Math.max(-cap, Math.min(cap, rawHomeDiff));

    home.rawDiff += rawHomeDiff;
    away.rawDiff -= rawHomeDiff;
    home.cappedDiff += cappedHomeDiff;
    away.cappedDiff -= cappedHomeDiff;

    if (game.homeScore > game.awayScore) {
      home.w += 1;
      home.pts += rules.points.win;
      away.l += 1;
      away.pts += rules.points.loss;
    } else if (game.awayScore > game.homeScore) {
      away.w += 1;
      away.pts += rules.points.win;
      home.l += 1;
      home.pts += rules.points.loss;
    } else {
      home.t += 1;
      away.t += 1;
      home.pts += rules.points.tie;
      away.pts += rules.points.tie;
    }
  }

  for (const row of rows.values()) {
    const totalGoals = row.gf + row.ga;
    row.gfaPct = totalGoals === 0 ? 0 : row.gf / totalGoals;
  }

  return rows;
}

/**
 * Evaluates a single tie-breaker criterion for a group of tied rows.
 * Returns a map of teamId -> numeric score where HIGHER is ALWAYS BETTER.
 * Returns null if the criterion cannot be applied (e.g., head-to-head when teams haven't played).
 */
function scoreGroupByCriterion(
  group: StandingRow[],
  key: TiebreakerKey,
  finalRrGames: Game[],
  rules: TournamentRules
): Map<string, number> | null {
  const scores = new Map<string, number>();

  if (key === 'head_to_head') {
    const idSet = new Set(group.map((r) => r.teamId));
    const h2hGames = finalRrGames.filter(
      (g) => idSet.has(g.homeTeamId) && idSet.has(g.awayTeamId)
    );
    if (h2hGames.length === 0) return null;

    // For 3+ teams, only apply H2H if every pair has played at least once
    if (group.length >= 3) {
      const pairsPlayed = new Set<string>();
      for (const g of h2hGames) {
        const pair = [g.homeTeamId, g.awayTeamId].sort().join('::');
        pairsPlayed.add(pair);
      }
      const requiredPairs = (group.length * (group.length - 1)) / 2;
      if (pairsPlayed.size < requiredPairs) {
        return null;
      }
    }

    for (const r of group) scores.set(r.teamId, 0);
    for (const g of h2hGames) {
      if (g.homeScore > g.awayScore) {
        scores.set(g.homeTeamId, (scores.get(g.homeTeamId) ?? 0) + rules.points.win);
        scores.set(g.awayTeamId, (scores.get(g.awayTeamId) ?? 0) + rules.points.loss);
      } else if (g.awayScore > g.homeScore) {
        scores.set(g.awayTeamId, (scores.get(g.awayTeamId) ?? 0) + rules.points.win);
        scores.set(g.homeTeamId, (scores.get(g.homeTeamId) ?? 0) + rules.points.loss);
      } else {
        scores.set(g.homeTeamId, (scores.get(g.homeTeamId) ?? 0) + rules.points.tie);
        scores.set(g.awayTeamId, (scores.get(g.awayTeamId) ?? 0) + rules.points.tie);
      }
    }
    return scores;
  }

  for (const r of group) {
    switch (key) {
      case 'wins':
        scores.set(r.teamId, r.w);
        break;
      case 'goal_diff':
        scores.set(r.teamId, r.cappedDiff);
        break;
      case 'gfa_percentage':
        // Round to 6 decimals to avoid float precision jitter
        scores.set(r.teamId, Math.round(r.gfaPct * 1_000_000));
        break;
      case 'goals_against':
        // Lower GA is better -> negate
        scores.set(r.teamId, -r.ga);
        break;
      case 'least_pim':
        // Lower PIM is better -> negate
        scores.set(r.teamId, -r.pim);
        break;
      case 'coin_toss':
        // Deterministic ordering by teamId so standings are stable across renders
        scores.set(r.teamId, 0);
        break;
    }
  }

  return scores;
}

/**
 * Recursively resolves a tied group of 2 or more teams using the configured
 * 2-team / 3+-team tie-breaker chains and revertToTwoTeamAfterTopSeed rule.
 */
function resolveTieGroup(
  group: StandingRow[],
  finalRrGames: Game[],
  rules: TournamentRules,
  startCriterionIndex = 0,
  forceThreePlusChain = false
): StandingRow[] {
  if (group.length <= 1) return group;

  const useTwoTeamChain = group.length === 2 && !forceThreePlusChain;
  const chain = useTwoTeamChain
    ? rules.tiebreakers.twoTeam
    : rules.tiebreakers.threePlusTeam;

  for (let i = startCriterionIndex; i < chain.length; i++) {
    const key = chain[i];

    if (key === 'coin_toss') {
      const sorted = [...group].sort((a, b) => a.teamId.localeCompare(b.teamId));
      return sorted.map((row, idx) => ({
        ...row,
        tiebreakerReason:
          row.tiebreakerReason ??
          (idx === 0 ? 'Ahead via Coin Toss' : 'Behind via Coin Toss'),
      }));
    }

    const scoreMap = scoreGroupByCriterion(group, key, finalRrGames, rules);
    if (!scoreMap) continue;

    // Partition into descending buckets by score
    const bucketsMap = new Map<number, StandingRow[]>();
    for (const row of group) {
      const val = scoreMap.get(row.teamId) ?? 0;
      const bucket = bucketsMap.get(val) ?? [];
      bucket.push(row);
      bucketsMap.set(val, bucket);
    }

    // If all teams landed in a single bucket, this criterion didn't separate anyone
    if (bucketsMap.size <= 1) continue;

    const sortedBucketKeys = [...bucketsMap.keys()].sort((a, b) => b - a);
    const label = getTiebreakerLabel(key);
    const resolved: StandingRow[] = [];

    for (let bIdx = 0; bIdx < sortedBucketKeys.length; bIdx++) {
      const bucket = bucketsMap.get(sortedBucketKeys[bIdx])!;
      const isTopBucket = bIdx === 0;
      const isBottomBucket = bIdx === sortedBucketKeys.length - 1;

      if (bucket.length === 1) {
        const single = { ...bucket[0] };
        if (!single.tiebreakerReason) {
          single.tiebreakerReason = isBottomBucket
            ? `Behind via ${label}`
            : `Ahead via ${label}`;
        }
        resolved.push(single);
      } else {
        // Sub-group is still tied!
        // If revertToTwoTeamAfterTopSeed is enabled and sub-group has dropped to 2 teams,
        // restart from the top of the twoTeam tie-breaker chain.
        const shouldRevertToTwoTeam =
          bucket.length === 2 && rules.tiebreakers.revertToTwoTeamAfterTopSeed;

        const subResolved = resolveTieGroup(
          bucket,
          finalRrGames,
          rules,
          shouldRevertToTwoTeam ? 0 : i + 1,
          !shouldRevertToTwoTeam && !useTwoTeamChain
        );

        // Ensure every team in a separated sub-bucket has a reason if not already assigned
        for (const item of subResolved) {
          if (!item.tiebreakerReason) {
            item.tiebreakerReason = isTopBucket
              ? `Ahead via ${label}`
              : `Behind via ${label}`;
          }
          resolved.push(item);
        }
      }
    }

    return resolved;
  }

  // Fallback if all criteria exhausted without separation
  return [...group]
    .sort((a, b) => a.teamId.localeCompare(b.teamId))
    .map((row) => ({
      ...row,
      tiebreakerReason: row.tiebreakerReason ?? 'Tied (Pending Tie-Breaker)',
    }));
}

/**
 * Calculates deterministic pool standings for all teams according to `rules.json`.
 * Returns a map keyed by PoolName ('Pool A' | 'Pool B') with ranked StandingRow[].
 */
export function calculateStandings(
  teams: Team[],
  games: Game[],
  rules: TournamentRules
): Record<PoolName, StandingRow[]> {
  const finalRrGames = games.filter(
    (g) => g.stage === 'ROUND_ROBIN' && g.status === 'FINAL'
  );
  const baseRows = buildBaseRows(teams, finalRrGames, rules);

  const pools: PoolName[] = ['Pool A', 'Pool B'];
  const result: Record<PoolName, StandingRow[]> = {
    'Pool A': [],
    'Pool B': [],
  };

  for (const pool of pools) {
    const poolRows = teams
      .filter((t) => t.pool === pool)
      .map((t) => baseRows.get(t.id)!)
      .filter(Boolean);

    // Group by points descending
    const byPoints = new Map<number, StandingRow[]>();
    for (const row of poolRows) {
      const list = byPoints.get(row.pts) ?? [];
      list.push(row);
      byPoints.set(row.pts, list);
    }

    const sortedPointTotals = [...byPoints.keys()].sort((a, b) => b - a);
    const ranked: StandingRow[] = [];

    for (const pts of sortedPointTotals) {
      const group = byPoints.get(pts)!;
      if (group.length === 1) {
        ranked.push({ ...group[0] });
      } else {
        const resolved = resolveTieGroup(group, finalRrGames, rules);
        ranked.push(...resolved);
      }
    }

    result[pool] = ranked.map((row, idx) => ({
      ...row,
      rank: idx + 1,
    }));
  }

  return result;
}
