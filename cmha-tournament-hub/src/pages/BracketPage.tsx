import { Award, CheckCircle2, Clock, Medal, Play, Trophy } from 'lucide-react';
import { TeamBadge } from '../components/TeamBadge';
import { BracketMatchup, Team } from '../types/tournament';

interface BracketPageProps {
  bracket: BracketMatchup[];
  teams: Team[];
  selectedTeamId: string;
  onSimulatePlayoffMatchup?: (matchup: BracketMatchup) => void;
}

function MatchupCard({
  matchup,
  teamById,
  selectedTeamId,
  accent,
  onSimulate,
}: {
  matchup: BracketMatchup;
  teamById: Map<string, Team>;
  selectedTeamId: string;
  accent: 'slate' | 'gold' | 'bronze';
  onSimulate?: (matchup: BracketMatchup) => void;
}) {
  const homeTeam = matchup.homeTeamId ? teamById.get(matchup.homeTeamId) : undefined;
  const awayTeam = matchup.awayTeamId ? teamById.get(matchup.awayTeamId) : undefined;
  const involvesMyTeam =
    matchup.homeTeamId === selectedTeamId || matchup.awayTeamId === selectedTeamId;

  const statusBadge = {
    PROJECTED: {
      label: 'Projected',
      cls: 'bg-amber-100 text-amber-800',
    },
    CONFIRMED: {
      label: 'Confirmed',
      cls: 'bg-emerald-100 text-emerald-800',
    },
    LIVE: {
      label: 'Live',
      cls: 'bg-rose-100 text-rose-800 animate-pulse',
    },
    FINAL: {
      label: 'Final',
      cls: 'bg-slate-900 text-white',
    },
  }[matchup.status];

  const headerTone =
    accent === 'gold'
      ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950'
      : accent === 'bronze'
        ? 'bg-gradient-to-r from-orange-700 to-amber-700 text-white'
        : 'bg-slate-900 text-white';

  const canSimulate =
    matchup.status === 'CONFIRMED' &&
    Boolean(matchup.homeTeamId) &&
    Boolean(matchup.awayTeamId) &&
    Boolean(onSimulate);

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        involvesMyTeam
          ? 'border-sky-500 ring-2 ring-sky-500/20'
          : 'border-slate-200'
      }`}
    >
      <div className={`flex items-center justify-between px-4 py-2.5 ${headerTone}`}>
        <div className="flex items-center gap-2">
          {accent === 'gold' ? (
            <Trophy className="h-4 w-4" />
          ) : accent === 'bronze' ? (
            <Medal className="h-4 w-4" />
          ) : (
            <Award className="h-4 w-4 text-sky-400" />
          )}
          <span className="text-xs font-extrabold uppercase tracking-wider">
            {matchup.label}
          </span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge.cls}`}
        >
          {statusBadge.label}
        </span>
      </div>

      <div className="divide-y divide-slate-100">
        {/* Home Seed Row */}
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 ${
            matchup.homeTeamId === selectedTeamId ? 'bg-sky-50/80' : ''
          } ${
            matchup.winnerTeamId && matchup.winnerTeamId === matchup.homeTeamId
              ? 'font-bold'
              : ''
          }`}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {matchup.homeSeedLabel}
            </div>
            <TeamBadge team={homeTeam} size="sm" className="mt-0.5" />
          </div>
          <div className="flex items-center gap-2">
            {matchup.winnerTeamId && matchup.winnerTeamId === matchup.homeTeamId && (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            <span className="tabular-nums text-lg font-black text-slate-900">
              {matchup.homeScore !== undefined ? matchup.homeScore : '–'}
            </span>
          </div>
        </div>

        {/* Away Seed Row */}
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 ${
            matchup.awayTeamId === selectedTeamId ? 'bg-sky-50/80' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {matchup.awaySeedLabel}
            </div>
            <TeamBadge team={awayTeam} size="sm" className="mt-0.5" />
          </div>
          <div className="flex items-center gap-2">
            {matchup.winnerTeamId && matchup.winnerTeamId === matchup.awayTeamId && (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            <span className="tabular-nums text-lg font-black text-slate-900">
              {matchup.awayScore !== undefined ? matchup.awayScore : '–'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1 truncate">
          <Clock className="h-3 w-3 shrink-0" />
          {matchup.rink}
        </span>
        {canSimulate && (
          <button
            type="button"
            onClick={() => onSimulate?.(matchup)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-sky-700"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            Sim Game
          </button>
        )}
      </div>
    </div>
  );
}

export function BracketPage({
  bracket,
  teams,
  selectedTeamId,
  onSimulatePlayoffMatchup,
}: BracketPageProps) {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const semis = bracket.filter((m) => m.stage === 'SEMI');
  const gold = bracket.find((m) => m.stage === 'GOLD');
  const bronze = bracket.find((m) => m.stage === 'BRONZE');

  const champion = gold?.winnerTeamId ? teamById.get(gold.winnerTeamId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Playoff Bracket
          </h2>
          <p className="text-xs text-slate-500">
            Auto-populated from live pool standings. Matchups switch from Projected to Confirmed once all Round-Robin games finish.
          </p>
        </div>
        {champion && (
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs font-extrabold text-amber-900 ring-1 ring-amber-300">
            <Trophy className="h-4 w-4 text-amber-600" />
            Tournament Champion: {champion.name}
          </div>
        )}
      </div>

      {/* Responsive Bracket Grid: Semifinals -> Medal Round */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-center">
        {/* Column 1: Semifinals */}
        <div className="space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Semifinals
          </div>
          {semis.map((sf) => (
            <MatchupCard
              key={sf.id}
              matchup={sf}
              teamById={teamById}
              selectedTeamId={selectedTeamId}
              accent="slate"
              onSimulate={onSimulatePlayoffMatchup}
            />
          ))}
        </div>

        {/* Column 2: Medal Games */}
        <div className="space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Medal Round
          </div>
          {gold && (
            <MatchupCard
              matchup={gold}
              teamById={teamById}
              selectedTeamId={selectedTeamId}
              accent="gold"
              onSimulate={onSimulatePlayoffMatchup}
            />
          )}
          {bronze && (
            <MatchupCard
              matchup={bronze}
              teamById={teamById}
              selectedTeamId={selectedTeamId}
              accent="bronze"
              onSimulate={onSimulatePlayoffMatchup}
            />
          )}
        </div>
      </div>
    </div>
  );
}
