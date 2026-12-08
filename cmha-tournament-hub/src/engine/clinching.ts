import {
  ClinchingScenario,
  Game,
  PoolName,
  StandingRow,
  Team,
  TournamentRules,
} from '../types/tournament';
import { calculateStandings } from './standings';

type Outcome = 'HOME_WIN' | 'AWAY_WIN' | 'TIE';

function applySimulatedOutcome(game: Game, outcome: Outcome): Game {
  if (outcome === 'HOME_WIN') {
    return { ...game, status: 'FINAL', homeScore: 3, awayScore: 1 };
  }
  if (outcome === 'AWAY_WIN') {
    return { ...game, status: 'FINAL', homeScore: 1, awayScore: 3 };
  }
  return { ...game, status: 'FINAL', homeScore: 2, awayScore: 2 };
}

/**
 * Exact scenario enumerator over remaining round-robin games in a team's pool.
 * Determines whether a team has clinched #1, clinched a Semifinal spot (top 2),
 * can clinch with a win/tie in their next game, needs outside help, or is eliminated.
 */
export function calculateClinchingScenarios(
  teamId: string,
  teams: Team[],
  games: Game[],
  rules: TournamentRules,
  currentStandings?: Record<PoolName, StandingRow[]>
): ClinchingScenario {
  const team = teams.find((t) => t.id === teamId);
  if (!team) {
    return {
      teamId,
      status: 'IN_CONTENTION',
      badgeLabel: 'In Contention',
      detail: 'Pool standings in progress.',
    };
  }

  const standings = currentStandings ?? calculateStandings(teams, games, rules);
  const poolTeams = teams.filter((t) => t.pool === team.pool);
  const poolGames = games.filter(
    (g) => g.stage === 'ROUND_ROBIN' && g.pool === team.pool
  );
  const remainingPoolGames = poolGames.filter((g) => g.status !== 'FINAL');
  const currentRow = standings[team.pool].find((r) => r.teamId === teamId);

  // If all pool games are FINAL, standings are locked
  if (remainingPoolGames.length === 0) {
    const rank = currentRow?.rank ?? 4;
    if (rank === 1) {
      return {
        teamId,
        status: 'CLINCHED_FIRST',
        badgeLabel: `Clinched ${team.pool} #1`,
        detail: `Finished 1st in ${team.pool} and locked in home ice for the Semifinals.`,
      };
    }
    if (rank === 2) {
      return {
        teamId,
        status: 'CLINCHED_PLAYOFFS',
        badgeLabel: `Clinched ${team.pool} #2`,
        detail: `Finished 2nd in ${team.pool} and advanced to the Semifinals.`,
      };
    }
    return {
      teamId,
      status: 'ELIMINATED',
      badgeLabel: 'Eliminated from Semis',
      detail: `Finished #${rank} in ${team.pool}. Top 2 teams advance to the Semifinals.`,
    };
  }

  // Guard against combinatorial explosion if a huge custom pool is ever loaded
  if (remainingPoolGames.length > 6) {
    return {
      teamId,
      status: 'IN_CONTENTION',
      badgeLabel: 'In Contention',
      detail: `${remainingPoolGames.length} round-robin games remain in ${team.pool}.`,
    };
  }

  const finalPoolGames = poolGames.filter((g) => g.status === 'FINAL');
  const outcomes: Outcome[] = ['HOME_WIN', 'AWAY_WIN', 'TIE'];

  let minRank = Infinity;
  let maxRank = 0;

  // Track next game for this team
  const teamNextGameIndex = remainingPoolGames.findIndex(
    (g) => g.homeTeamId === teamId || g.awayTeamId === teamId
  );
  const teamNextGame =
    teamNextGameIndex >= 0 ? remainingPoolGames[teamNextGameIndex] : undefined;

  let maxRankIfWinNext = 0;
  let maxRankIfTieNext = 0;
  let minRankIfWinNext = Infinity;

  // For "needs help" messaging: track if another specific team losing helps
  const otherGameIndices = remainingPoolGames
    .map((_, idx) => idx)
    .filter((idx) => idx !== teamNextGameIndex);

  const chosen: Outcome[] = new Array(remainingPoolGames.length);

  const enumerate = (idx: number) => {
    if (idx === remainingPoolGames.length) {
      const simGames = [
        ...finalPoolGames,
        ...remainingPoolGames.map((g, i) => applySimulatedOutcome(g, chosen[i])),
      ];
      const simStandings = calculateStandings(poolTeams, simGames, rules);
      const rank =
        simStandings[team.pool].find((r) => r.teamId === teamId)?.rank ?? 4;

      if (rank < minRank) minRank = rank;
      if (rank > maxRank) maxRank = rank;

      if (teamNextGame && teamNextGameIndex >= 0) {
        const teamIsHome = teamNextGame.homeTeamId === teamId;
        const nextOutcome = chosen[teamNextGameIndex];
        const teamWonNext =
          (teamIsHome && nextOutcome === 'HOME_WIN') ||
          (!teamIsHome && nextOutcome === 'AWAY_WIN');
        const teamTiedNext = nextOutcome === 'TIE';

        if (teamWonNext) {
          if (rank > maxRankIfWinNext) maxRankIfWinNext = rank;
          if (rank < minRankIfWinNext) minRankIfWinNext = rank;
        }
        if (teamTiedNext) {
          if (rank > maxRankIfTieNext) maxRankIfTieNext = rank;
        }
      }
      return;
    }

    for (const o of outcomes) {
      chosen[idx] = o;
      enumerate(idx + 1);
    }
  };

  enumerate(0);

  // 1. Already clinched #1 overall in pool
  if (maxRank === 1) {
    return {
      teamId,
      status: 'CLINCHED_FIRST',
      badgeLabel: `Clinched ${team.pool} #1`,
      detail: `Guaranteed 1st place in ${team.pool} regardless of remaining results.`,
    };
  }

  // 2. Already clinched Top 2 (Semifinals)
  if (maxRank <= 2) {
    if (teamNextGame && maxRankIfWinNext === 1) {
      const oppId =
        teamNextGame.homeTeamId === teamId
          ? teamNextGame.awayTeamId
          : teamNextGame.homeTeamId;
      const oppName = teams.find((t) => t.id === oppId)?.shortName ?? 'next opponent';
      return {
        teamId,
        status: 'CLINCHED_PLAYOFFS',
        badgeLabel: 'Clinched Semis · Win for #1',
        detail: `Already locked into the Semifinals. Beat ${oppName} to clinch ${team.pool} #1.`,
      };
    }
    return {
      teamId,
      status: 'CLINCHED_PLAYOFFS',
      badgeLabel: 'Clinched Semifinals',
      detail: `Guaranteed a top-2 finish in ${team.pool} and a Semifinal berth.`,
    };
  }

  // 3. Mathematically eliminated from Top 2
  if (minRank > 2) {
    return {
      teamId,
      status: 'ELIMINATED',
      badgeLabel: 'Eliminated from Semis',
      detail: `Cannot mathematically finish in the top 2 of ${team.pool}.`,
    };
  }

  // 4. In Contention — build actionable badge
  if (teamNextGame) {
    const oppId =
      teamNextGame.homeTeamId === teamId
        ? teamNextGame.awayTeamId
        : teamNextGame.homeTeamId;
    const oppName = teams.find((t) => t.id === oppId)?.shortName ?? 'next opponent';

    if (maxRankIfWinNext <= 2 && maxRankIfTieNext <= 2) {
      return {
        teamId,
        status: 'IN_CONTENTION',
        badgeLabel: 'Win or tie next game to clinch Semis',
        detail: `A win or tie against ${oppName} guarantees a top-2 finish in ${team.pool}.`,
      };
    }

    if (maxRankIfWinNext <= 2) {
      return {
        teamId,
        status: 'IN_CONTENTION',
        badgeLabel: 'Win next game to clinch Semis',
        detail: `Beat ${oppName} in your next game to lock up a Semifinal spot.`,
      };
    }

    // Needs win + help from another pool game
    if (minRankIfWinNext <= 2 && otherGameIndices.length > 0) {
      const otherGame = remainingPoolGames[otherGameIndices[0]];
      const rivalHome = standings[team.pool].find((r) => r.teamId === otherGame.homeTeamId);
      const rivalAway = standings[team.pool].find((r) => r.teamId === otherGame.awayTeamId);
      const higherRivalId =
        (rivalHome?.pts ?? 0) >= (rivalAway?.pts ?? 0)
          ? otherGame.homeTeamId
          : otherGame.awayTeamId;
      const rivalName = teams.find((t) => t.id === higherRivalId)?.shortName ?? 'rival';
      return {
        teamId,
        status: 'IN_CONTENTION',
        badgeLabel: `Needs win + ${rivalName} loss`,
        detail: `Must beat ${oppName} and get help in ${team.pool} (plus tie-breakers) to reach top 2.`,
      };
    }
  }

  return {
    teamId,
    status: 'IN_CONTENTION',
    badgeLabel: 'In Contention',
    detail: `Still alive for a top-2 finish in ${team.pool} depending on remaining games.`,
  };
}
