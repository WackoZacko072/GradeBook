# CMHA Minor Hockey Tournament Hub

A fast, mobile-first, PWA-ready, **team-first** web application built for Coquitlam Minor Hockey Association (CMHA) tournaments.

Instead of forcing parents, players, and coaches to hunt through generic Spordle tables on spotty arena Wi-Fi, users pick **their team** once (saved in `localStorage`) and immediately get a personalized dashboard: next matchup, clinching status, AI scouting report on their next opponent, live standings with tie-breaker explanations, visual playoff brackets, tournament stats, and a collapsible Rinkside Rules card.

---

## Hybrid AI + Deterministic Architecture

1. **AI Rules Compiler (Setup Phase):** Admins paste tournament rules text or upload a `.txt`/`.pdf` rules file in the **Admin** tab. Gemini (`@google/genai` Structured Outputs) compiles the rules into a strict `TournamentRules` (`rules.json`) configuration. Admins verify, reorder tie-breakers, and click **Lock Tournament Rules**.
2. **Deterministic Math Engine (Live Phase):** Pure TypeScript modules in `src/engine/` read locked `rules.json` + game sheets to compute:
   - Pool standings with per-game **Capped Goal Differential** (`+/- 5` or configurable cap).
   - 2-way and 3+-way tie-breakers with `revertToTwoTeamAfterTopSeed` support and human-readable `tiebreakerReason` badges.
   - Exact **Clinching Scenarios** (e.g., *Clinched Semis · Win for #1*, *Win next game to clinch Semis*, *Eliminated*).
   - Auto-populated Semifinals → Bronze & Gold **Playoff Brackets** (`PROJECTED` → `CONFIRMED` → `FINAL`).
3. **AI Scouting Engine (Post-Game):** Whenever a game transitions to `FINAL`, Gemini analyzes the parsed game sheet (`scoringSummary` & `penaltySummary`) to generate concise, rink-friendly scouting cards cached in storage / KV.

---

## Quick Start (Local Development)

```bash
cd cmha-tournament-hub
npm install
cp .env.example .env
npm run dev
```

### Environment Variables (`.env`)
- `VITE_GEMINI_API_KEY` *(optional)* — Google Gemini API key for live AI Rules Compilation and AI Scouting Cards. If omitted, the app runs seamlessly in graceful fallback mode with pre-built mock scouting reports and a deterministic local rules parser.
- `VITE_SPORDLE_ENDPOINT` *(optional)* — URL of your Cloudflare Worker `/api/tournament` endpoint.

### Run Unit Tests & Production Build
```bash
npm test       # Runs Vitest suite for standings, 2-way/3-way tie-breakers, caps, brackets & clinching
npm run build  # Type-checks with tsc -b and builds the PWA bundle (dist/sw.js + manifest)
```

---

## Connecting a Live Spordle Tournament (Network Tab Guide)

Spordle tournament pages render schedules and game sheets via public JSON API calls in the browser. To plug a live CMHA tournament into `workers/sync-worker.ts`:

1. Open your tournament's public **Spordle** schedule/standings page in Chrome or Edge.
2. Open **DevTools** (`F12` or `Ctrl+Shift+I`) → click the **Network** tab → filter by **Fetch/XHR**.
3. Reload the page (`Ctrl+R`) and look for JSON requests such as:
   - `games` / `schedule` (contains game numbers, rink names, start times, home/away IDs, scores, and `FINAL` status)
   - `gamesheet` / `boxscore` (when clicking into a completed game — contains goals, assists, and penalties)
4. Right-click the schedule JSON request → **Copy** → **Copy URL**.
5. Open the copied URL in a new tab to inspect its JSON field names (`home_team_id`, `home_score`, `status`, etc.), and adjust `normalizeSpordlePayload()` in `workers/sync-worker.ts` if any field names differ.
6. Deploy the 5-minute sync worker on Cloudflare:

```bash
cd workers
npx wrangler kv namespace create TOURNAMENT_KV
# Paste the returned KV ID into workers/wrangler.toml
npx wrangler secret put SPORDLE_SCHEDULE_URL
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

7. Point your Cloudflare Pages frontend environment variable `VITE_SPORDLE_ENDPOINT` to `https://<your-worker>.workers.dev/api/tournament`.

---

## Project Structure

```text
cmha-tournament-hub/
├── src/
│   ├── types/tournament.ts        # Strict domain interfaces
│   ├── data/mockTournament.ts     # 8-team CMHA U13 C mock dataset & pre-built scouting reports
│   ├── engine/
│   │   ├── standings.ts           # Deterministic standings, goal-diff cap, 2-way/3-way tie-breakers
│   │   ├── bracket.ts             # Projected -> Confirmed -> Final playoff bracket engine
│   │   ├── clinching.ts           # Exact pool outcome enumerator for clinching badges
│   │   ├── stats.ts               # Player leaders & team special teams / PIM stats
│   │   └── __tests__/engine.test.ts
│   ├── services/
│   │   ├── spordleSync.ts         # TournamentDataSource (MockSpordleSource & SpordleJsonSource)
│   │   ├── aiRulesCompiler.ts     # Gemini Structured Output rules compiler (+ local fallback)
│   │   ├── aiScouting.ts          # Gemini post-game scouting card generator (+ local fallback)
│   │   └── storage.ts             # localStorage persistence adapter
│   ├── components/                # TeamPickerModal, RinksideRulesCard, TeamBadge
│   └── pages/                     # MyTeamDashboard, StandingsPage, BracketPage, StatsPage, AdminSetup
└── workers/
    ├── sync-worker.ts             # Cloudflare Worker 5-minute cron poller & KV cache
    └── wrangler.toml
```
