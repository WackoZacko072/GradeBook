import { GoogleGenAI, Type } from '@google/genai';
import { CMHA_DEFAULT_RULES } from '../data/mockTournament';
import { TiebreakerKey, TournamentRules } from '../types/tournament';

export interface CompileRulesResult {
  rules: TournamentRules;
  mode: 'gemini' | 'fallback';
  message: string;
}

const VALID_TIEBREAKERS: TiebreakerKey[] = [
  'head_to_head',
  'wins',
  'goal_diff',
  'gfa_percentage',
  'goals_against',
  'least_pim',
  'coin_toss',
];

const RULES_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tournamentName: { type: Type.STRING },
    division: { type: Type.STRING },
    points: {
      type: Type.OBJECT,
      properties: {
        win: { type: Type.NUMBER },
        tie: { type: Type.NUMBER },
        loss: { type: Type.NUMBER },
        otLoss: { type: Type.NUMBER },
      },
      required: ['win', 'tie', 'loss'],
    },
    maxGoalDiffPerGame: { type: Type.NUMBER },
    tiebreakers: {
      type: Type.OBJECT,
      properties: {
        twoTeam: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: VALID_TIEBREAKERS },
        },
        threePlusTeam: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: VALID_TIEBREAKERS },
        },
        revertToTwoTeamAfterTopSeed: { type: Type.BOOLEAN },
      },
      required: ['twoTeam', 'threePlusTeam', 'revertToTwoTeamAfterTopSeed'],
    },
    playoffFormat: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          stage: { type: Type.STRING, enum: ['SEMI', 'BRONZE', 'GOLD'] },
          homeSeed: { type: Type.STRING },
          awaySeed: { type: Type.STRING },
          rink: { type: Type.STRING },
          startTime: { type: Type.STRING },
        },
        required: ['id', 'label', 'stage', 'homeSeed', 'awaySeed'],
      },
    },
    coachQuickFacts: {
      type: Type.OBJECT,
      properties: {
        timeouts: { type: Type.STRING },
        mercyRule: { type: Type.STRING },
        playoffOT: { type: Type.STRING },
        periodLengths: { type: Type.STRING },
        otherNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['timeouts', 'mercyRule', 'playoffOT', 'periodLengths', 'otherNotes'],
    },
  },
  required: [
    'tournamentName',
    'division',
    'points',
    'maxGoalDiffPerGame',
    'tiebreakers',
    'playoffFormat',
    'coachQuickFacts',
  ],
};

function sanitizeTiebreakers(list: unknown, fallback: TiebreakerKey[]): TiebreakerKey[] {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  const filtered = list.filter((k): k is TiebreakerKey =>
    VALID_TIEBREAKERS.includes(k as TiebreakerKey)
  );
  return filtered.length > 0 ? filtered : fallback;
}

/**
 * Deterministic local parser used when VITE_GEMINI_API_KEY is not configured.
 */
function fallbackCompileRules(rawText: string): TournamentRules {
  const base = structuredClone(CMHA_DEFAULT_RULES);
  const lower = rawText.toLowerCase();

  // Goal differential cap detection (e.g. "capped at 7", "max +/- 7", "maximum differential of 5")
  const diffMatch = rawText.match(
    /(?:cap(?:ped)?\s*at|max(?:imum)?\s*(?:goal\s*)?diff(?:erential)?\s*(?:of|is|:)?|(?:\+\/-))\s*(\d+)/i
  );
  if (diffMatch) {
    const parsedCap = Number(diffMatch[1]);
    if (parsedCap >= 1 && parsedCap <= 15) {
      base.maxGoalDiffPerGame = parsedCap;
    }
  }

  // Points detection (e.g. "3 points for a win")
  const winPtsMatch = rawText.match(/(\d+)\s*(?:pts|points?)\s*(?:for\s*a\s*)?win/i);
  if (winPtsMatch) base.points.win = Number(winPtsMatch[1]);

  const tiePtsMatch = rawText.match(/(\d+)\s*(?:pts|points?)\s*(?:for\s*a\s*)?(?:tie|draw)/i);
  if (tiePtsMatch) base.points.tie = Number(tiePtsMatch[1]);

  // Detect if GFA% is prioritized before goal_diff
  if (lower.includes('gf/(gf+ga)') || lower.includes('gfa%') || lower.includes('goals for percentage')) {
    base.tiebreakers.twoTeam = [
      'head_to_head',
      'wins',
      'gfa_percentage',
      'goal_diff',
      'goals_against',
      'least_pim',
      'coin_toss',
    ];
    base.tiebreakers.threePlusTeam = [
      'wins',
      'gfa_percentage',
      'goal_diff',
      'goals_against',
      'least_pim',
      'coin_toss',
    ];
  }

  // Extract mercy rule sentence if present
  const mercyLine = rawText
    .split(/\r?\n/)
    .find((line) => /mercy|running time/i.test(line));
  if (mercyLine) base.coachQuickFacts.mercyRule = mercyLine.trim();

  const timeoutLine = rawText
    .split(/\r?\n/)
    .find((line) => /timeout/i.test(line));
  if (timeoutLine) base.coachQuickFacts.timeouts = timeoutLine.trim();

  const otLine = rawText
    .split(/\r?\n/)
    .find((line) => /overtime|shootout|3-on-3/i.test(line));
  if (otLine) base.coachQuickFacts.playoffOT = otLine.trim();

  return base;
}

export async function compileTournamentRules(input: {
  rawText?: string;
  pdfBase64?: string;
  fileName?: string;
}): Promise<CompileRulesResult> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();

  if (!apiKey) {
    const compiled = fallbackCompileRules(input.rawText ?? '');
    return {
      rules: compiled,
      mode: 'fallback',
      message:
        'Compiled using local fallback parser (set VITE_GEMINI_API_KEY in .env to enable live Gemini structured extraction).',
    };
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are a minor hockey tournament rules compiler for Coquitlam Minor Hockey Association (CMHA).
Extract the tournament rules into strict JSON matching the provided schema.
Rules guidelines:
- Map tie-breaker descriptions strictly to these keys: head_to_head, wins, goal_diff, gfa_percentage, goals_against, least_pim, coin_toss.
- If a 3+-team tie-breaker reverts to 2-team rules once one team is separated, set revertToTwoTeamAfterTopSeed to true.
- Extract concise, coach-friendly Rinkside Quick Facts (timeouts, mercyRule, playoffOT, periodLengths, otherNotes).
- If playoff format isn't fully specified, default to 4-team crossover: SF1 (Pool A #1 vs Pool B #2), SF2 (Pool B #1 vs Pool A #2), BRONZE (Loser SF1 vs Loser SF2), GOLD (Winner SF1 vs Winner SF2).`;

  const contents: Array<
    string | { inlineData: { mimeType: string; data: string } }
  > = [prompt];

  if (input.pdfBase64) {
    contents.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: input.pdfBase64,
      },
    });
  }
  if (input.rawText?.trim()) {
    contents.push(`Tournament Rules Text:\n\n${input.rawText.trim()}`);
  }

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema: RULES_RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini returned an empty response while compiling rules.');
  }

  const parsed = JSON.parse(text) as Partial<TournamentRules>;
  const merged: TournamentRules = {
    tournamentName: parsed.tournamentName || CMHA_DEFAULT_RULES.tournamentName,
    division: parsed.division || CMHA_DEFAULT_RULES.division,
    points: {
      win: parsed.points?.win ?? CMHA_DEFAULT_RULES.points.win,
      tie: parsed.points?.tie ?? CMHA_DEFAULT_RULES.points.tie,
      loss: parsed.points?.loss ?? CMHA_DEFAULT_RULES.points.loss,
      ...(parsed.points?.otLoss !== undefined ? { otLoss: parsed.points.otLoss } : {}),
    },
    maxGoalDiffPerGame:
      parsed.maxGoalDiffPerGame ?? CMHA_DEFAULT_RULES.maxGoalDiffPerGame,
    tiebreakers: {
      twoTeam: sanitizeTiebreakers(
        parsed.tiebreakers?.twoTeam,
        CMHA_DEFAULT_RULES.tiebreakers.twoTeam
      ),
      threePlusTeam: sanitizeTiebreakers(
        parsed.tiebreakers?.threePlusTeam,
        CMHA_DEFAULT_RULES.tiebreakers.threePlusTeam
      ),
      revertToTwoTeamAfterTopSeed:
        parsed.tiebreakers?.revertToTwoTeamAfterTopSeed ?? true,
    },
    playoffFormat:
      parsed.playoffFormat && parsed.playoffFormat.length > 0
        ? parsed.playoffFormat
        : CMHA_DEFAULT_RULES.playoffFormat,
    coachQuickFacts: {
      timeouts:
        parsed.coachQuickFacts?.timeouts || CMHA_DEFAULT_RULES.coachQuickFacts.timeouts,
      mercyRule:
        parsed.coachQuickFacts?.mercyRule || CMHA_DEFAULT_RULES.coachQuickFacts.mercyRule,
      playoffOT:
        parsed.coachQuickFacts?.playoffOT || CMHA_DEFAULT_RULES.coachQuickFacts.playoffOT,
      periodLengths:
        parsed.coachQuickFacts?.periodLengths ||
        CMHA_DEFAULT_RULES.coachQuickFacts.periodLengths,
      otherNotes:
        parsed.coachQuickFacts?.otherNotes?.length
          ? parsed.coachQuickFacts.otherNotes
          : CMHA_DEFAULT_RULES.coachQuickFacts.otherNotes,
    },
  };

  return {
    rules: merged,
    mode: 'gemini',
    message: `Successfully compiled rules via Gemini API${input.fileName ? ` from ${input.fileName}` : ''}. Review and lock below.`,
  };
}
