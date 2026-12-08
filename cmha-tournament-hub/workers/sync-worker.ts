/**
 * Cloudflare Worker: 5-Minute Spordle Sync & Event-Driven Gemini AI Scouting
 *
 * Architecture:
 * 1. Cron trigger (`*\/5 * * * *`) polls the configured Spordle tournament JSON endpoint.
 * 2. Diffs incoming game statuses against the previous snapshot cached in Cloudflare KV.
 * 3. ONLY when a game transitions from SCHEDULED/LIVE -> FINAL does it call Gemini API
 *    to regenerate scouting cards for the two participating teams, saving them to KV.
 * 4. Serves `GET /api/tournament` and `GET /api/scouting` with fast edge caching to the
 *    Cloudflare Pages frontend.
 */

export interface Env {
  TOURNAMENT_KV: KVNamespace;
  SPORDLE_SCHEDULE_URL: string;
  GEMINI_API_KEY: string;
  ALLOWED_ORIGIN?: string;
}

interface KVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}

interface WorkerGame {
  id: string;
  gameNumber: number;
  stage: 'ROUND_ROBIN' | 'SEMI' | 'BRONZE' | 'GOLD';
  status: 'SCHEDULED' | 'LIVE' | 'FINAL';
  startTime: string;
  rink: string;
  pool?: 'Pool A' | 'Pool B';
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  homePim: number;
  awayPim: number;
  scoringSummary: unknown[];
  penaltySummary: unknown[];
}

interface WorkerSnapshot {
  teams: Array<{ id: string; name: string; division: string; pool: string }>;
  games: WorkerGame[];
  lastSyncedAt: string;
}

const SNAPSHOT_KEY = 'tournament:snapshot:v1';
const SCOUTING_PREFIX = 'tournament:scouting:v1:';

function corsHeaders(origin = '*'): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json',
  };
}

/**
 * Adapter function: map your tournament's raw Spordle JSON payload into the
 * app's normalized `WorkerSnapshot` shape. Customize field names here after
 * inspecting Spordle's Network tab (see README.md).
 */
function normalizeSpordlePayload(raw: Record<string, unknown>): WorkerSnapshot {
  // If already normalized (e.g., via custom bridge), pass through
  if (Array.isArray(raw.teams) && Array.isArray(raw.games)) {
    return {
      teams: raw.teams as WorkerSnapshot['teams'],
      games: raw.games as WorkerGame[],
      lastSyncedAt: new Date().toISOString(),
    };
  }

  // Example mapping for Spordle Play / Spordle Page JSON schedules
  const rawGames = (raw.schedule ?? raw.data ?? []) as Array<Record<string, unknown>>;
  const teamsMap = new Map<string, { id: string; name: string; division: string; pool: string }>();

  const games: WorkerGame[] = rawGames.map((g, idx) => {
    const homeId = String(g.home_team_id ?? g.homeTeamId ?? `home-${idx}`);
    const awayId = String(g.away_team_id ?? g.awayTeamId ?? `away-${idx}`);
    const homeName = String(g.home_team_name ?? g.homeTeamName ?? homeId);
    const awayName = String(g.away_team_name ?? g.awayTeamName ?? awayId);
    const pool = String(g.pool_name ?? g.pool ?? 'Pool A');

    if (!teamsMap.has(homeId)) {
      teamsMap.set(homeId, { id: homeId, name: homeName, division: 'U13 C', pool });
    }
    if (!teamsMap.has(awayId)) {
      teamsMap.set(awayId, { id: awayId, name: awayName, division: 'U13 C', pool });
    }

    const rawStatus = String(g.status ?? 'SCHEDULED').toUpperCase();
    const status: WorkerGame['status'] =
      rawStatus.includes('FINAL') || rawStatus === 'COMPLETE'
        ? 'FINAL'
        : rawStatus.includes('LIVE') || rawStatus.includes('PROGRESS')
          ? 'LIVE'
          : 'SCHEDULED';

    return {
      id: String(g.id ?? g.game_id ?? `spordle-${idx}`),
      gameNumber: Number(g.game_number ?? g.number ?? idx + 1),
      stage: 'ROUND_ROBIN',
      status,
      startTime: String(g.start_time ?? g.date ?? new Date().toISOString()),
      rink: String(g.location_name ?? g.rink ?? 'TBD Rink'),
      pool: pool === 'Pool B' ? 'Pool B' : 'Pool A',
      homeTeamId: homeId,
      awayTeamId: awayId,
      homeScore: Number(g.home_score ?? 0),
      awayScore: Number(g.away_score ?? 0),
      homePim: Number(g.home_pim ?? 0),
      awayPim: Number(g.away_pim ?? 0),
      scoringSummary: Array.isArray(g.goals) ? g.goals : [],
      penaltySummary: Array.isArray(g.penalties) ? g.penalties : [],
    };
  });

  return {
    teams: [...teamsMap.values()],
    games,
    lastSyncedAt: new Date().toISOString(),
  };
}

async function generateScoutingViaGemini(
  env: Env,
  teamName: string,
  teamId: string,
  teamGames: WorkerGame[]
): Promise<Record<string, unknown> | null> {
  if (!env.GEMINI_API_KEY) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const prompt = `Analyze these completed minor hockey game sheets for ${teamName} and return strict JSON with keys: summary (string), playersToWatch (array of {jerseyNumber, name, note}), disciplineNotes (string), specialTeamsNotes (string), keysToBeatThem (array of 3 strings).\n\n${JSON.stringify(teamGames)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    }),
  });

  if (!res.ok) return null;
  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;

  return {
    ...(JSON.parse(text) as Record<string, unknown>),
    teamId,
    updatedAt: new Date().toISOString(),
    source: 'ai',
  };
}

async function runSyncCycle(env: Env): Promise<{ newlyFinalized: number }> {
  const res = await fetch(env.SPORDLE_SCHEDULE_URL, {
    headers: { Accept: 'application/json', 'User-Agent': 'CMHA-Tournament-Hub/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Spordle fetch failed with status ${res.status}`);
  }

  const raw = (await res.json()) as Record<string, unknown>;
  const nextSnapshot = normalizeSpordlePayload(raw);

  const prevSnapshot = (await env.TOURNAMENT_KV.get(
    SNAPSHOT_KEY,
    'json'
  )) as WorkerSnapshot | null;
  const prevStatusById = new Map(
    (prevSnapshot?.games ?? []).map((g) => [g.id, g.status])
  );

  // Detect ONLY games that newly transitioned to FINAL
  const newlyFinalGames = nextSnapshot.games.filter(
    (g) => g.status === 'FINAL' && prevStatusById.get(g.id) !== 'FINAL'
  );

  // Persist latest snapshot immediately
  await env.TOURNAMENT_KV.put(SNAPSHOT_KEY, JSON.stringify(nextSnapshot));

  if (newlyFinalGames.length > 0) {
    const affectedTeamIds = new Set<string>();
    for (const g of newlyFinalGames) {
      affectedTeamIds.add(g.homeTeamId);
      affectedTeamIds.add(g.awayTeamId);
    }

    for (const teamId of affectedTeamIds) {
      const team = nextSnapshot.teams.find((t) => t.id === teamId);
      const teamFinalGames = nextSnapshot.games.filter(
        (g) =>
          g.status === 'FINAL' &&
          (g.homeTeamId === teamId || g.awayTeamId === teamId)
      );
      const report = await generateScoutingViaGemini(
        env,
        team?.name ?? teamId,
        teamId,
        teamFinalGames
      );
      if (report) {
        await env.TOURNAMENT_KV.put(
          `${SCOUTING_PREFIX}${teamId}`,
          JSON.stringify(report)
        );
      }
    }
  }

  return { newlyFinalized: newlyFinalGames.length };
}

export default {
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await runSyncCycle(env);
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = corsHeaders(env.ALLOWED_ORIGIN ?? '*');
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);

    if (url.pathname === '/api/tournament') {
      const snapshot = await env.TOURNAMENT_KV.get(SNAPSHOT_KEY, 'text');
      if (!snapshot) {
        return new Response(JSON.stringify({ error: 'No snapshot cached yet' }), {
          status: 404,
          headers,
        });
      }
      return new Response(String(snapshot), { status: 200, headers });
    }

    if (url.pathname.startsWith('/api/scouting/')) {
      const teamId = url.pathname.replace('/api/scouting/', '').trim();
      const report = await env.TOURNAMENT_KV.get(
        `${SCOUTING_PREFIX}${teamId}`,
        'text'
      );
      if (!report) {
        return new Response(JSON.stringify({ error: 'Report not found' }), {
          status: 404,
          headers,
        });
      }
      return new Response(String(report), { status: 200, headers });
    }

    return new Response(
      JSON.stringify({
        service: 'cmha-tournament-sync-worker',
        endpoints: ['/api/tournament', '/api/scouting/:teamId'],
      }),
      { status: 200, headers }
    );
  },
};
