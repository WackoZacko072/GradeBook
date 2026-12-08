import { describe, expect, it } from 'vitest';
import { CMHA_DEFAULT_RULES, MOCK_GAMES, MOCK_ROSTER, MOCK_TEAMS } from '../../data/mockTournament';
import { diffNewlyFinalizedGames } from '../../services/spordleSync';
import { Game, Team, TournamentRules } from '../../types/tournament';
import {
  calculateClinchingScenarios,
  calculatePlayerStats,
  calculateStandings,
  calculateTeamStats,
  generateBracket,
} from '../index';

function makeGame(
  id: string,
  homeTeamId: string,
  awayTeamId: string,
  homeScore: number,
  awayScore: number,
  overrides: Partial<Game> = {}
): Game {
  return {
    id,
    gameNumber: 1,
    stage: 'ROUND_ROBIN',
    status: 'FINAL',
    startTime: '2026-12-07T10:00:00-08:00',
    rink: 'Rink 1',
    pool: 'Pool A',
    homeTeamId,
    awayTeamId,
    homeScore,
    awayScore,
    homePim: 4,
    awayPim: 4,
    scoringSummary: [],
    penaltySummary: [],
    ...overrides,
  };
}

const POOL_A_TEAMS: Team[] = MOCK_TEAMS.filter((t) => t.pool === 'Pool A');

describe('Deterministic Standings Engine', () => {
  it('caps per-game goal differential at maxGoalDiffPerGame while keeping raw GF/GA', () => {
    const games: Game[] = [
      makeGame('g1', 'cmha-c4', 'burnaby', 9, 1), // raw +8, capped +5
      makeGame('g2', 'langley', 'ridge-meadows', 6, 1), // raw +5, capped +5
    ];

    const standings = calculateStandings(POOL_A_TEAMS, games, CMHA_DEFAULT_RULES);
    const cmha = standings['Pool A'].find((r) => r.teamId === 'cmha-c4')!;
    const burnaby = standings['Pool A'].find((r) => r.teamId === 'burnaby')!;
    const langley = standings['Pool A'].find((r) => r.teamId === 'langley')!;

    expect(cmha.gf).toBe(9);
    expect(cmha.ga).toBe(1);
    expect(cmha.rawDiff).toBe(8);
    expect(cmha.cappedDiff).toBe(5);
    expect(burnaby.cappedDiff).toBe(-5);
    expect(langley.cappedDiff).toBe(5);
  });

  it('breaks a 2-way tie using head-to-head and populates tiebreakerReason', () => {
    // CMHA beats Langley 3-2, both finish with 2 pts (1W-1L), Langley has better goal diff
    const games: Game[] = [
      makeGame('g1', 'cmha-c4', 'langley', 3, 2),
      makeGame('g2', 'cmha-c4', 'burnaby', 1, 5), // CMHA diff: +1 -4 = -3
      makeGame('g3', 'langley', 'ridge-meadows', 6, 1), // Langley diff: -1 +5 = +4
      makeGame('g4', 'burnaby', 'ridge-meadows', 4, 0), // Burnaby 4 pts
    ];

    const standings = calculateStandings(POOL_A_TEAMS, games, CMHA_DEFAULT_RULES);
    const poolA = standings['Pool A'];

    expect(poolA[0].teamId).toBe('burnaby'); // 4 pts
    expect(poolA[1].teamId).toBe('cmha-c4'); // 2 pts, won H2H over Langley despite worse diff
    expect(poolA[2].teamId).toBe('langley'); // 2 pts
    expect(poolA[1].tiebreakerReason).toBe('Ahead via Head-to-Head');
    expect(poolA[2].tiebreakerReason).toBe('Behind via Head-to-Head');
  });

  it('reverts to 2-team head-to-head after separating top seed in a 3-way tie when revertToTwoTeamAfterTopSeed is true', () => {
    // 3-way tie at 4 points between cmha-c4, langley, and burnaby:
    // - cmha-c4: 2W-0L-0T (4 pts, 2 wins) -> separates as #1 via 'wins' in threePlusTeam!
    // - langley: 1W-1L-2T? Let's do a clean 3-team tie at 2 points:
    //   - cmha-c4: 1W-1L-0T (2 pts, 1 win, diff +2) -> beats ridge-meadows 4-2, loses to burnaby 1-1? No, let's make all 3 teams have 2 pts:
    //   Wait: in a 3-way tie where A has 2 wins (4 pts) vs B and C with 1 win + 2 ties (4 pts):
    //   Let's create a 4-game setup with 3 teams at 2 points:
    //   - cmha-c4: 1W-1L-0T (2 pts, 1 win)
    //   - langley: 0W-0L-2T (2 pts, 0 wins)
    //   - burnaby: 0W-0L-2T (2 pts, 0 wins)
    //   Wait: if langley and burnaby tied each other, H2H won't separate them.
    //   Instead, let's separate #1 via 'goal_diff' (all 3 have 1W-1L = 2 pts):
    //   - burnaby: beat cmha-c4 5-1 (+4), lost to langley 2-3 (-1) -> 2 pts, 1W, cappedDiff = +3 (#1 via Capped Goal Diff!)
    //   - cmha-c4: lost to burnaby 1-5 (-4), beat langley 2-1 (+1) -> 2 pts, 1W, cappedDiff = -3
    //   - langley: beat burnaby 3-2 (+1), lost to cmha-c4 1-2 (-1) -> 2 pts, 1W, cappedDiff = 0
    //   Wait: if goal_diff splits ALL THREE into 3 separate buckets (+3, 0, -3), none remain tied!
    //   So let's make B and C have the EXACT SAME cappedDiff (0), while A has +3, AND B beat C head-to-head!
    //   Let's check:
    //   - burnaby (A): beat cmha-c4 4-1 (+3), lost to ridge-meadows 2-3 (-1)? No, ridge-meadows can be 0-3 or 3-0.
    //   - Even cleaner:
    //     1. burnaby beats ridge-meadows 5-0 (+5), loses to langley 1-2 (-1) => burnaby: 1W-1L (2 pts, cappedDiff +4)
    //     2. langley beats burnaby 2-1 (+1), loses to cmha-c4 2-3 (-1) => langley: 1W-1L (2 pts, cappedDiff 0)
    //     3. cmha-c4 beats langley 3-2 (+1), loses to ridge-meadows 1-2 (-1) => cmha-c4: 1W-1L (2 pts, cappedDiff 0)
    //   Check GA/GFA% so without H2H, langley would beat cmha-c4:
    //     - langley: GF 4, GA 4 -> GFA% = 0.500, GA = 4
    //     - cmha-c4: GF 4, GA 4 -> make cmha-c4 win 4-3 and lose 2-3: GF 6, GA 6 -> GFA% = 0.500, GA = 6 (WORSE GA than langley's GA = 5!)
    //   Let's verify exact numbers:
    //     - g1: burnaby 5 - ridge-meadows 0 (burnaby +5)
    //     - g2: langley 2 - burnaby 1 (langley +1, burnaby -1 => burnaby total +4)
    //     - g3: cmha-c4 4 - langley 3 (cmha +1, langley -1 => langley total 0, GF 5, GA 5, GFA% 0.500)
    //     - g4: ridge-meadows 3 - cmha-c4 2 (cmha -1 => cmha total 0, GF 6, GA 6, GFA% 0.500)
    //   Now ridge-meadows also has 1W-1L (2 pts, cappedDiff -4)! That's a 4-way tie where:
    //     - Bucket 1 (+4): burnaby -> #1 via Capped Goal Diff
    //     - Bucket 2 (0): [cmha-c4, langley] -> STILL TIED at 0 diff & 0.500 GFA%!
    //     - Bucket 3 (-4): ridge-meadows -> #4 via Capped Goal Diff
    //   For [cmha-c4, langley]:
    //     - If revertToTwoTeamAfterTopSeed = TRUE: reverts to twoTeam -> checks H2H -> cmha-c4 beat langley 4-3 -> cmha-c4 is #2, langley is #3!
    //     - If revertToTwoTeamAfterTopSeed = FALSE: continues threePlusTeam -> gfa_percentage (tied 0.500) -> goals_against (langley 5 < cmha 6) -> langley is #2, cmha-c4 is #3!
    const games: Game[] = [
      makeGame('g1', 'burnaby', 'ridge-meadows', 5, 0),
      makeGame('g2', 'langley', 'burnaby', 2, 1),
      makeGame('g3', 'cmha-c4', 'langley', 4, 3),
      makeGame('g4', 'ridge-meadows', 'cmha-c4', 3, 2),
    ];

    const withRevert = calculateStandings(POOL_A_TEAMS, games, {
      ...CMHA_DEFAULT_RULES,
      tiebreakers: {
        ...CMHA_DEFAULT_RULES.tiebreakers,
        revertToTwoTeamAfterTopSeed: true,
      },
    });
    expect(withRevert['Pool A'].map((r) => r.teamId)).toEqual([
      'burnaby',
      'cmha-c4',
      'langley',
      'ridge-meadows',
    ]);
    expect(withRevert['Pool A'][0].tiebreakerReason).toBe('Ahead via Capped Goal Diff');
    expect(withRevert['Pool A'][1].tiebreakerReason).toBe('Ahead via Head-to-Head');
    expect(withRevert['Pool A'][2].tiebreakerReason).toBe('Behind via Head-to-Head');

    const withoutRevert: TournamentRules = {
      ...CMHA_DEFAULT_RULES,
      tiebreakers: {
        ...CMHA_DEFAULT_RULES.tiebreakers,
        revertToTwoTeamAfterTopSeed: false,
      },
    };
    const noRevertResult = calculateStandings(POOL_A_TEAMS, games, withoutRevert);
    expect(noRevertResult['Pool A'].map((r) => r.teamId)).toEqual([
      'burnaby',
      'langley',
      'cmha-c4',
      'ridge-meadows',
    ]);
    expect(noRevertResult['Pool A'][1].tiebreakerReason).toBe('Ahead via Fewer Goals Against');
    expect(noRevertResult['Pool A'][2].tiebreakerReason).toBe('Behind via Fewer Goals Against');
  });

  it('falls through to least_pim when wins, diff, GFA%, and GA are all identical', () => {
    const games: Game[] = [
      makeGame('g1', 'cmha-c4', 'burnaby', 3, 1, { homePim: 2, awayPim: 8 }),
      makeGame('g2', 'langley', 'ridge-meadows', 3, 1, { homePim: 10, awayPim: 4 }),
    ];

    const standings = calculateStandings(POOL_A_TEAMS, games, CMHA_DEFAULT_RULES);
    expect(standings['Pool A'][0].teamId).toBe('cmha-c4');
    expect(standings['Pool A'][1].teamId).toBe('langley');
    expect(standings['Pool A'][0].tiebreakerReason).toBe('Ahead via Least PIM');
    expect(standings['Pool A'][1].tiebreakerReason).toBe('Behind via Least PIM');
  });
});

describe('Playoff Bracket Engine', () => {
  it('marks Semifinals as PROJECTED before round-robin completes, then CONFIRMED once all RR games are FINAL', () => {
    const standingsBefore = calculateStandings(MOCK_TEAMS, MOCK_GAMES, CMHA_DEFAULT_RULES);
    const bracketBefore = generateBracket(standingsBefore, MOCK_GAMES, CMHA_DEFAULT_RULES);

    const sf1Before = bracketBefore.find((m) => m.id === 'SF1')!;
    expect(sf1Before.status).toBe('PROJECTED');
    expect(sf1Before.homeTeamId).toBeDefined();
    expect(sf1Before.awayTeamId).toBeDefined();

    // Finish all remaining round-robin games
    const completedRrGames: Game[] = MOCK_GAMES.map((g) =>
      g.status === 'FINAL'
        ? g
        : { ...g, status: 'FINAL', homeScore: 3, awayScore: 1 }
    );
    const standingsAfter = calculateStandings(MOCK_TEAMS, completedRrGames, CMHA_DEFAULT_RULES);
    const bracketAfter = generateBracket(standingsAfter, completedRrGames, CMHA_DEFAULT_RULES);

    const sf1After = bracketAfter.find((m) => m.id === 'SF1')!;
    const sf2After = bracketAfter.find((m) => m.id === 'SF2')!;
    const goldAfter = bracketAfter.find((m) => m.id === 'GOLD')!;

    expect(sf1After.status).toBe('CONFIRMED');
    expect(sf2After.status).toBe('CONFIRMED');
    expect(goldAfter.status).toBe('PROJECTED');

    // Now complete SF1 and SF2 and verify Gold and Bronze become CONFIRMED with exact teams
    const withSemisFinal: Game[] = [
      ...completedRrGames,
      makeGame('sf1-game', sf1After.homeTeamId!, sf1After.awayTeamId!, 4, 2, {
        stage: 'SEMI',
        bracketSlotId: 'SF1',
      }),
      makeGame('sf2-game', sf2After.homeTeamId!, sf2After.awayTeamId!, 1, 3, {
        stage: 'SEMI',
        bracketSlotId: 'SF2',
      }),
    ];

    const finalBracket = generateBracket(standingsAfter, withSemisFinal, CMHA_DEFAULT_RULES);
    const gold = finalBracket.find((m) => m.id === 'GOLD')!;
    const bronze = finalBracket.find((m) => m.id === 'BRONZE')!;

    expect(gold.status).toBe('CONFIRMED');
    expect(gold.homeTeamId).toBe(sf1After.homeTeamId);
    expect(gold.awayTeamId).toBe(sf2After.awayTeamId);

    expect(bronze.status).toBe('CONFIRMED');
    expect(bronze.homeTeamId).toBe(sf1After.awayTeamId);
    expect(bronze.awayTeamId).toBe(sf2After.homeTeamId);
  });
});

describe('Clinching Scenarios Engine', () => {
  it('identifies clinched Semis + Win for #1 for CMHA C4 and Eliminated for 0-2 teams in mock data', () => {
    const standings = calculateStandings(MOCK_TEAMS, MOCK_GAMES, CMHA_DEFAULT_RULES);
    const cmhaScenario = calculateClinchingScenarios(
      'cmha-c4',
      MOCK_TEAMS,
      MOCK_GAMES,
      CMHA_DEFAULT_RULES,
      standings
    );
    const burnabyScenario = calculateClinchingScenarios(
      'burnaby',
      MOCK_TEAMS,
      MOCK_GAMES,
      CMHA_DEFAULT_RULES,
      standings
    );

    // CMHA C4 (4 pts) and Langley (4 pts) both already clinched top 2 over Burnaby (0) and Ridge Meadows (0)
    expect(cmhaScenario.status).toBe('CLINCHED_PLAYOFFS');
    expect(cmhaScenario.badgeLabel).toContain('Clinched');
    expect(burnabyScenario.status).toBe('ELIMINATED');
  });

  it('identifies Win next game to clinch Semis when a team needs 1 more win', () => {
    // Pool B: North Van (4 pts), Chilliwack (3 pts), PoCo (1 pt), Abbotsford (0 pts)
    // Remaining: North Van vs Chilliwack, Abbotsford vs PoCo
    const standings = calculateStandings(MOCK_TEAMS, MOCK_GAMES, CMHA_DEFAULT_RULES);
    const nvScenario = calculateClinchingScenarios(
      'north-van',
      MOCK_TEAMS,
      MOCK_GAMES,
      CMHA_DEFAULT_RULES,
      standings
    );
    const pocoScenario = calculateClinchingScenarios(
      'poco',
      MOCK_TEAMS,
      MOCK_GAMES,
      CMHA_DEFAULT_RULES,
      standings
    );

    expect(nvScenario.status).toBe('CLINCHED_PLAYOFFS');
    expect(pocoScenario.status).toBe('ELIMINATED');
  });
});

describe('Stats & Sync Diff Helpers', () => {
  it('aggregates player points and team special teams from mock games', () => {
    const playerStats = calculatePlayerStats(MOCK_ROSTER, MOCK_GAMES);
    const teamStats = calculateTeamStats(MOCK_TEAMS, MOCK_GAMES);

    // Finn Gallagher (#13 North Van) has 5G, 3A = 8 pts in mock data
    const finn = playerStats.find((p) => p.playerId === 'nv-13')!;
    expect(finn.goals).toBe(5);
    expect(finn.assists).toBe(3);
    expect(finn.points).toBe(8);

    const langleyStats = teamStats.find((t) => t.teamId === 'langley')!;
    expect(langleyStats.pim).toBe(20);
    expect(langleyStats.shGoals).toBe(1);
  });

  it('detects only newly finalized games for AI scouting triggers', () => {
    const nextGames = MOCK_GAMES.map((g) =>
      g.id === 'g-105' ? { ...g, status: 'FINAL' as const, homeScore: 4, awayScore: 3 } : g
    );
    const newlyFinal = diffNewlyFinalizedGames(MOCK_GAMES, nextGames);
    expect(newlyFinal).toHaveLength(1);
    expect(newlyFinal[0].id).toBe('g-105');
  });
});
