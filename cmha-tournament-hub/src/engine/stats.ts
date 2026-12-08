import {
  Game,
  PlayerRosterEntry,
  PlayerStat,
  Team,
  TeamStatsSummary,
} from '../types/tournament';

/**
 * Aggregates player statistics across all FINAL tournament games.
 */
export function calculatePlayerStats(
  roster: PlayerRosterEntry[],
  games: Game[]
): PlayerStat[] {
  const finalGames = games.filter((g) => g.status === 'FINAL');
  const map = new Map<string, PlayerStat>();

  // Count games played per team
  const teamGp = new Map<string, number>();
  for (const g of finalGames) {
    teamGp.set(g.homeTeamId, (teamGp.get(g.homeTeamId) ?? 0) + 1);
    teamGp.set(g.awayTeamId, (teamGp.get(g.awayTeamId) ?? 0) + 1);
  }

  for (const p of roster) {
    map.set(p.playerId, {
      playerId: p.playerId,
      teamId: p.teamId,
      jerseyNumber: p.jerseyNumber,
      name: p.name,
      position: p.position,
      gp: teamGp.get(p.teamId) ?? 0,
      goals: 0,
      assists: 0,
      points: 0,
      pim: 0,
      ppGoals: 0,
      shGoals: 0,
    });
  }

  const ensurePlayer = (
    playerId: string,
    teamId: string,
    name: string,
    jerseyNumber: number
  ): PlayerStat => {
    let stat = map.get(playerId);
    if (!stat) {
      stat = {
        playerId,
        teamId,
        jerseyNumber,
        name,
        position: 'F',
        gp: teamGp.get(teamId) ?? 0,
        goals: 0,
        assists: 0,
        points: 0,
        pim: 0,
        ppGoals: 0,
        shGoals: 0,
      };
      map.set(playerId, stat);
    }
    return stat;
  };

  for (const g of finalGames) {
    for (const ev of g.scoringSummary) {
      const scorer = ensurePlayer(
        ev.scorerId,
        ev.teamId,
        ev.scorerName,
        ev.scorerNumber
      );
      scorer.goals += 1;
      scorer.points += 1;
      if (ev.strength === 'PP') scorer.ppGoals += 1;
      if (ev.strength === 'SH') scorer.shGoals += 1;

      if (ev.assist1Id && ev.assist1Name) {
        const a1 = ensurePlayer(ev.assist1Id, ev.teamId, ev.assist1Name, 0);
        a1.assists += 1;
        a1.points += 1;
      }
      if (ev.assist2Id && ev.assist2Name) {
        const a2 = ensurePlayer(ev.assist2Id, ev.teamId, ev.assist2Name, 0);
        a2.assists += 1;
        a2.points += 1;
      }
    }

    for (const pen of g.penaltySummary) {
      const player = ensurePlayer(
        pen.playerId,
        pen.teamId,
        pen.playerName,
        pen.playerNumber
      );
      player.pim += pen.minutes;
    }
  }

  return [...map.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.goals - a.goals ||
      a.pim - b.pim ||
      a.name.localeCompare(b.name)
  );
}

/**
 * Aggregates team-level scoring, special teams, and discipline statistics.
 */
export function calculateTeamStats(teams: Team[], games: Game[]): TeamStatsSummary[] {
  const finalGames = games.filter((g) => g.status === 'FINAL');
  const map = new Map<string, TeamStatsSummary>();

  for (const t of teams) {
    map.set(t.id, {
      teamId: t.id,
      gp: 0,
      gf: 0,
      ga: 0,
      ppGoals: 0,
      shGoals: 0,
      pim: 0,
      pimPerGame: 0,
      goalsPerGame: 0,
      goalsAgainstPerGame: 0,
    });
  }

  for (const g of finalGames) {
    const home = map.get(g.homeTeamId);
    const away = map.get(g.awayTeamId);
    if (home) {
      home.gp += 1;
      home.gf += g.homeScore;
      home.ga += g.awayScore;
      home.pim += g.homePim;
    }
    if (away) {
      away.gp += 1;
      away.gf += g.awayScore;
      away.ga += g.homeScore;
      away.pim += g.awayPim;
    }

    for (const ev of g.scoringSummary) {
      const teamStat = map.get(ev.teamId);
      if (!teamStat) continue;
      if (ev.strength === 'PP') teamStat.ppGoals += 1;
      if (ev.strength === 'SH') teamStat.shGoals += 1;
    }
  }

  return [...map.values()]
    .map((s) => ({
      ...s,
      pimPerGame: s.gp ? Number((s.pim / s.gp).toFixed(1)) : 0,
      goalsPerGame: s.gp ? Number((s.gf / s.gp).toFixed(2)) : 0,
      goalsAgainstPerGame: s.gp ? Number((s.ga / s.gp).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.goalsPerGame - a.goalsPerGame || a.goalsAgainstPerGame - b.goalsAgainstPerGame);
}
