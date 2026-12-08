import { GoogleGenAI, Type } from '@google/genai';
import { Game, ScoutingReport, Team } from '../types/tournament';

const SCOUTING_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    playersToWatch: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          jerseyNumber: { type: Type.NUMBER },
          name: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ['name', 'note'],
      },
    },
    disciplineNotes: { type: Type.STRING },
    specialTeamsNotes: { type: Type.STRING },
    keysToBeatThem: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'summary',
    'playersToWatch',
    'disciplineNotes',
    'specialTeamsNotes',
    'keysToBeatThem',
  ],
};

/**
 * Data-driven local fallback generator used when VITE_GEMINI_API_KEY is not set.
 * Summarizes actual scoringSummary and penaltySummary from completed games.
 */
function buildDeterministicScoutingFallback(
  team: Team,
  completedGames: Game[]
): ScoutingReport {
  const gp = completedGames.length;
  if (gp === 0) {
    return {
      teamId: team.id,
      updatedAt: new Date().toISOString(),
      summary: `${team.name} has not completed any tournament games yet. Check back after their first final buzzer.`,
      playersToWatch: [],
      disciplineNotes: 'No penalty data recorded yet.',
      specialTeamsNotes: 'No special teams data recorded yet.',
      keysToBeatThem: [
        'Establish a fast forecheck in the opening 5 minutes.',
        'Stay disciplined and protect the defensive slot.',
      ],
      source: 'mock',
    };
  }

  let gf = 0;
  let ga = 0;
  let totalPim = 0;
  let ppGoals = 0;
  let shGoals = 0;
  const scorerMap = new Map<
    string,
    { name: string; num: number; g: number; a: number; pim: number }
  >();

  for (const g of completedGames) {
    const isHome = g.homeTeamId === team.id;
    gf += isHome ? g.homeScore : g.awayScore;
    ga += isHome ? g.awayScore : g.homeScore;
    totalPim += isHome ? g.homePim : g.awayPim;

    for (const ev of g.scoringSummary) {
      if (ev.teamId !== team.id) continue;
      if (ev.strength === 'PP') ppGoals += 1;
      if (ev.strength === 'SH') shGoals += 1;

      const s = scorerMap.get(ev.scorerId) ?? {
        name: ev.scorerName,
        num: ev.scorerNumber,
        g: 0,
        a: 0,
        pim: 0,
      };
      s.g += 1;
      scorerMap.set(ev.scorerId, s);

      if (ev.assist1Id && ev.assist1Name) {
        const a1 = scorerMap.get(ev.assist1Id) ?? {
          name: ev.assist1Name,
          num: 0,
          g: 0,
          a: 0,
          pim: 0,
        };
        a1.a += 1;
        scorerMap.set(ev.assist1Id, a1);
      }
    }

    for (const pen of g.penaltySummary) {
      if (pen.teamId !== team.id) continue;
      const p = scorerMap.get(pen.playerId) ?? {
        name: pen.playerName,
        num: pen.playerNumber,
        g: 0,
        a: 0,
        pim: 0,
      };
      p.pim += pen.minutes;
      scorerMap.set(pen.playerId, p);
    }
  }

  const topPlayers = [...scorerMap.values()]
    .sort((a, b) => b.g + b.a - (a.g + a.a) || b.g - a.g)
    .slice(0, 3);

  const gpg = (gf / gp).toFixed(1);
  const gapg = (ga / gp).toFixed(1);
  const pimPg = (totalPim / gp).toFixed(1);

  return {
    teamId: team.id,
    updatedAt: new Date().toISOString(),
    summary: `Across ${gp} completed game${gp > 1 ? 's' : ''}, ${team.name} averages ${gpg} GF/game and ${gapg} GA/game. Updated automatically from the latest game sheets.`,
    playersToWatch: topPlayers.map((p) => ({
      jerseyNumber: p.num || undefined,
      name: p.name,
      note: `${p.g}G, ${p.a}A (${p.g + p.a} pts)${p.pim > 0 ? `, ${p.pim} PIM` : ''} across ${gp} GP.`,
    })),
    disciplineNotes: `Averaging ${pimPg} PIM/game (${totalPim} total minutes). ${
      Number(pimPg) >= 8
        ? 'High penalty rate — draw minors by driving wide and winning puck battles.'
        : 'Disciplined group — avoid handing them unnecessary power plays.'
    }`,
    specialTeamsNotes: `Recorded ${ppGoals} power-play goal${ppGoals === 1 ? '' : 's'} and ${shGoals} shorthanded goal${shGoals === 1 ? '' : 's'} so far.`,
    keysToBeatThem: [
      topPlayers[0]
        ? `Tighten gap control on ${topPlayers[0].num ? `#${topPlayers[0].num} ` : ''}${topPlayers[0].name} through the neutral zone.`
        : 'Control neutral-zone transitions.',
      Number(pimPg) >= 8
        ? 'Stay composed after the whistle and capitalize on power-play opportunities.'
        : 'Limit defensive-zone turnovers and get traffic to the net.',
      'Win 50/50 board battles in the 3rd period to protect the lead.',
    ],
    source: 'mock',
  };
}

/**
 * Generates a structured ScoutingReport for a team from its completed games.
 * Uses Gemini API when VITE_GEMINI_API_KEY is configured; falls back gracefully otherwise.
 */
export async function generateTeamScoutingReport(
  team: Team,
  allGames: Game[]
): Promise<ScoutingReport> {
  const completedGames = allGames.filter(
    (g) =>
      g.status === 'FINAL' &&
      (g.homeTeamId === team.id || g.awayTeamId === team.id)
  );

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || completedGames.length === 0) {
    return buildDeterministicScoutingFallback(team, completedGames);
  }

  const ai = new GoogleGenAI({ apiKey });

  const compactSheets = completedGames.map((g) => ({
    gameNumber: g.gameNumber,
    stage: g.stage,
    wasHome: g.homeTeamId === team.id,
    teamScore: g.homeTeamId === team.id ? g.homeScore : g.awayScore,
    oppScore: g.homeTeamId === team.id ? g.awayScore : g.homeScore,
    teamPim: g.homeTeamId === team.id ? g.homePim : g.awayPim,
    teamGoals: g.scoringSummary
      .filter((e) => e.teamId === team.id)
      .map((e) => ({
        p: e.period,
        num: e.scorerNumber,
        scorer: e.scorerName,
        a1: e.assist1Name,
        str: e.strength,
      })),
    teamPenalties: g.penaltySummary
      .filter((p) => p.teamId === team.id)
      .map((p) => ({
        p: p.period,
        num: p.playerNumber,
        player: p.playerName,
        infraction: p.infraction,
        min: p.minutes,
      })),
  }));

  const prompt = `You are a supportive, tactical minor hockey assistant coach preparing a concise rinkside scouting card for ${team.name} (${team.division}).
Analyze these completed tournament game sheets and output JSON matching the schema. Keep tone constructive, age-appropriate for minor hockey, and focused on actionable hockey tactics (hot scorers, penalty trends, special teams, 3 concise keys to beat them).

Game Sheets:
${JSON.stringify(compactSheets, null, 2)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: SCOUTING_RESPONSE_SCHEMA,
      temperature: 0.3,
    },
  });

  const text = response.text;
  if (!text) {
    return buildDeterministicScoutingFallback(team, completedGames);
  }

  const parsed = JSON.parse(text) as Omit<ScoutingReport, 'teamId' | 'updatedAt' | 'source'>;
  return {
    teamId: team.id,
    updatedAt: new Date().toISOString(),
    summary: parsed.summary,
    playersToWatch: parsed.playersToWatch ?? [],
    disciplineNotes: parsed.disciplineNotes,
    specialTeamsNotes: parsed.specialTeamsNotes,
    keysToBeatThem: parsed.keysToBeatThem ?? [],
    source: 'ai',
  };
}
