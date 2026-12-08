import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { RinksideRulesCard } from '../components/RinksideRulesCard';
import { TeamBadge } from '../components/TeamBadge';
import {
  BracketMatchup,
  ClinchingScenario,
  Game,
  ScoutingReport,
  StandingRow,
  Team,
  TournamentRules,
} from '../types/tournament';

interface MyTeamDashboardProps {
  selectedTeam: Team;
  teams: Team[];
  games: Game[];
  standingRow?: StandingRow;
  clinching: ClinchingScenario;
  bracket: BracketMatchup[];
  scoutingReports: Record<string, ScoutingReport>;
  rules: TournamentRules;
  isGeneratingScouting: boolean;
  onRefreshScouting: (opponentTeamId: string) => void;
}

function formatGameTime(iso: string): { day: string; time: string } {
  if (!iso) return { day: 'TBD', time: 'TBD' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { day: 'TBD', time: iso };
  return {
    day: date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }),
    time: date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }),
  };
}

export function MyTeamDashboard({
  selectedTeam,
  teams,
  games,
  standingRow,
  clinching,
  bracket,
  scoutingReports,
  rules,
  isGeneratingScouting,
  onRefreshScouting,
}: MyTeamDashboardProps) {
  const [expandedGameId, setExpandedGameId] = useState<string | null>(null);
  const teamById = new Map(teams.map((t) => [t.id, t]));

  const teamGames = games
    .filter(
      (g) => g.homeTeamId === selectedTeam.id || g.awayTeamId === selectedTeam.id
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const nextScheduledGame = teamGames.find((g) => g.status !== 'FINAL');
  const completedGames = teamGames.filter((g) => g.status === 'FINAL').reverse();

  // If round-robin is done and no scheduled game exists yet, check projected/confirmed playoff matchup
  const nextPlayoffSlot = !nextScheduledGame
    ? bracket.find(
        (m) =>
          m.status !== 'FINAL' &&
          (m.homeTeamId === selectedTeam.id || m.awayTeamId === selectedTeam.id)
      )
    : undefined;

  const nextOpponentId = nextScheduledGame
    ? nextScheduledGame.homeTeamId === selectedTeam.id
      ? nextScheduledGame.awayTeamId
      : nextScheduledGame.homeTeamId
    : nextPlayoffSlot
      ? nextPlayoffSlot.homeTeamId === selectedTeam.id
        ? nextPlayoffSlot.awayTeamId
        : nextPlayoffSlot.homeTeamId
      : undefined;

  const nextOpponent = nextOpponentId ? teamById.get(nextOpponentId) : undefined;
  const opponentReport = nextOpponentId ? scoutingReports[nextOpponentId] : undefined;

  const nextIsHome = nextScheduledGame
    ? nextScheduledGame.homeTeamId === selectedTeam.id
    : nextPlayoffSlot
      ? nextPlayoffSlot.homeTeamId === selectedTeam.id
      : true;

  const nextStartIso = nextScheduledGame?.startTime ?? nextPlayoffSlot?.startTime ?? '';
  const nextRink = nextScheduledGame?.rink ?? nextPlayoffSlot?.rink ?? 'TBD Rink';
  const nextLabel = nextScheduledGame
    ? nextScheduledGame.stage === 'ROUND_ROBIN'
      ? `Game #${nextScheduledGame.gameNumber} · ${selectedTeam.pool}`
      : nextScheduledGame.stage
    : nextPlayoffSlot
      ? `${nextPlayoffSlot.label} (${nextPlayoffSlot.status})`
      : null;

  const formattedTime = formatGameTime(nextStartIso);

  const clinchingStyles: Record<ClinchingScenario['status'], string> = {
    CLINCHED_FIRST: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30',
    CLINCHED_PLAYOFFS: 'bg-sky-500/15 text-sky-300 ring-sky-400/30',
    IN_CONTENTION: 'bg-amber-500/15 text-amber-300 ring-amber-400/30',
    ELIMINATED: 'bg-slate-700/80 text-slate-300 ring-slate-600',
  };

  return (
    <div className="space-y-5">
      {/* HERO: Team Summary + Next Matchup Card */}
      <section className="overflow-hidden rounded-2xl bg-slate-900 text-white shadow-lg ring-1 ring-slate-800">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-black text-white shadow-inner ring-2 ring-white/20"
                style={{ backgroundColor: selectedTeam.logoColor }}
              >
                {selectedTeam.shortName.slice(0, 3).toUpperCase()}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold tracking-tight">
                    {selectedTeam.name}
                  </h2>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                    {selectedTeam.pool}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {standingRow
                    ? `Rank #${standingRow.rank} · ${standingRow.w}-${standingRow.l}-${standingRow.t} (${standingRow.pts} pts) · Capped Diff ${standingRow.cappedDiff >= 0 ? '+' : ''}${standingRow.cappedDiff}`
                    : `${selectedTeam.division} · ${selectedTeam.association}`}
                </p>
              </div>
            </div>

            {/* Clinching Badge */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${clinchingStyles[clinching.status]}`}
              title={clinching.detail}
            >
              {clinching.status === 'CLINCHED_FIRST' ||
              clinching.status === 'CLINCHED_PLAYOFFS' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Trophy className="h-3.5 w-3.5" />
              )}
              <span>{clinching.badgeLabel}</span>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-slate-400">{clinching.detail}</p>
        </div>

        {/* Next Matchup Panel */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 px-5 py-5">
          {nextOpponent ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Next Matchup · {nextLabel}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-400">
                    {nextIsHome ? 'vs' : '@'}
                  </span>
                  <span
                    className="h-3.5 w-3.5 rounded-full ring-2 ring-white/40"
                    style={{ backgroundColor: nextOpponent.logoColor }}
                  />
                  <span className="text-xl font-black tracking-tight text-white sm:text-2xl">
                    {nextOpponent.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-sky-400" />
                    {nextRink}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-medium text-slate-200">
                    {nextIsHome ? 'Home · Dark Jerseys' : 'Away · Light Jerseys'}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-xl bg-slate-800/90 px-4 py-3 ring-1 ring-slate-700/80 sm:flex-col sm:items-end sm:gap-0.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {formattedTime.day}
                </span>
                <span className="tabular-nums text-2xl font-black text-white">
                  {formattedTime.time}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 py-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Tournament Schedule
                </div>
                <p className="mt-1 text-base font-bold text-white">
                  All scheduled games completed for {selectedTeam.shortName}.
                </p>
              </div>
              <Trophy className="h-8 w-8 text-amber-400" />
            </div>
          )}
        </div>
      </section>

      {/* AI SCOUTING CARD FOR NEXT OPPONENT */}
      {nextOpponent && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  AI Scouting Report: {nextOpponent.shortName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {opponentReport?.source === 'ai'
                    ? 'Generated by Gemini AI from parsed game sheets'
                    : 'Pre-game scouting brief from completed game sheets'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isGeneratingScouting}
              onClick={() => onRefreshScouting(nextOpponent.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isGeneratingScouting ? 'animate-spin text-indigo-600' : ''}`}
              />
              {isGeneratingScouting ? 'Analyzing...' : 'Refresh AI Report'}
            </button>
          </div>

          {opponentReport ? (
            <div className="space-y-4 p-5">
              <p className="text-sm leading-relaxed text-slate-700">
                {opponentReport.summary}
              </p>

              {/* Players to Watch */}
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Target className="h-3.5 w-3.5 text-rose-500" />
                  Players to Watch
                </h4>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {opponentReport.playersToWatch.map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center gap-2">
                        {p.jerseyNumber !== undefined && (
                          <span className="tabular-nums rounded bg-slate-900 px-1.5 py-0.5 text-xs font-extrabold text-white">
                            #{p.jerseyNumber}
                          </span>
                        )}
                        <span className="text-sm font-bold text-slate-900">
                          {p.name}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {p.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Discipline & Special Teams */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 p-3.5">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Discipline & Penalty Trends
                  </div>
                  <p className="text-xs leading-relaxed text-amber-950/90">
                    {opponentReport.disciplineNotes}
                  </p>
                </div>

                <div className="rounded-xl border border-sky-200/70 bg-sky-50/50 p-3.5">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-800">
                    <Zap className="h-3.5 w-3.5" />
                    Special Teams
                  </div>
                  <p className="text-xs leading-relaxed text-sky-950/90">
                    {opponentReport.specialTeamsNotes}
                  </p>
                </div>
              </div>

              {/* Keys to Beat Them */}
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                  <ShieldCheck className="h-4 w-4" />
                  Keys to Beat {nextOpponent.shortName}
                </h4>
                <ul className="space-y-1.5">
                  {opponentReport.keysToBeatThem.map((key, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs font-medium text-emerald-950"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>{key}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="p-5 text-sm text-slate-500">
              No scouting report cached yet for {nextOpponent.name}. Click Refresh AI Report to generate one from completed game sheets.
            </div>
          )}
        </section>
      )}

      {/* COLLAPSIBLE RINKSIDE RULES CARD */}
      <RinksideRulesCard rules={rules} />

      {/* COMPLETED GAMES & BOX SCORES */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Recent Results ({completedGames.length})
          </h3>
        </div>
        {completedGames.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">
            No completed games yet for {selectedTeam.shortName}.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {completedGames.map((game) => {
              const home = teamById.get(game.homeTeamId);
              const away = teamById.get(game.awayTeamId);
              const isHome = game.homeTeamId === selectedTeam.id;
              const myScore = isHome ? game.homeScore : game.awayScore;
              const oppScore = isHome ? game.awayScore : game.homeScore;
              const resultLetter =
                myScore > oppScore ? 'W' : myScore < oppScore ? 'L' : 'T';
              const resultColor =
                resultLetter === 'W'
                  ? 'bg-emerald-100 text-emerald-800'
                  : resultLetter === 'L'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-slate-200 text-slate-700';
              const isExpanded = expandedGameId === game.id;

              return (
                <div key={game.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGameId(isExpanded ? null : game.id)
                    }
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${resultColor}`}
                      >
                        {resultLetter}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <TeamBadge team={away} showShortName size="sm" />
                          <span className="tabular-nums font-black text-slate-900">
                            {game.awayScore} – {game.homeScore}
                          </span>
                          <TeamBadge team={home} showShortName size="sm" />
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Game #{game.gameNumber} · {game.rink}
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400">
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 text-xs">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <div className="mb-1.5 font-bold uppercase tracking-wider text-slate-500">
                            Scoring Summary
                          </div>
                          {game.scoringSummary.length === 0 ? (
                            <p className="text-slate-400">No goals recorded.</p>
                          ) : (
                            <ul className="space-y-1">
                              {game.scoringSummary.map((ev, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 ring-1 ring-slate-200/70"
                                >
                                  <span className="truncate">
                                    <span className="font-bold text-slate-700">
                                      P{ev.period} {ev.time}
                                    </span>{' '}
                                    · #{ev.scorerNumber} {ev.scorerName}
                                    {ev.assist1Name ? ` (${ev.assist1Name})` : ''}
                                  </span>
                                  {ev.strength !== 'EV' && (
                                    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                                      {ev.strength}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div>
                          <div className="mb-1.5 font-bold uppercase tracking-wider text-slate-500">
                            Penalties ({away?.shortName}: {game.awayPim}m ·{' '}
                            {home?.shortName}: {game.homePim}m)
                          </div>
                          {game.penaltySummary.length === 0 ? (
                            <p className="text-slate-400">No penalties recorded.</p>
                          ) : (
                            <ul className="space-y-1">
                              {game.penaltySummary.map((pen, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 ring-1 ring-slate-200/70"
                                >
                                  <span className="truncate">
                                    <span className="font-bold text-slate-700">
                                      P{pen.period}
                                    </span>{' '}
                                    · #{pen.playerNumber} {pen.playerName} —{' '}
                                    {pen.infraction}
                                  </span>
                                  <span className="tabular-nums font-bold text-amber-700">
                                    {pen.minutes}m
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
