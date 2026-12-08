import { Info, Shield } from 'lucide-react';
import { TeamBadge } from '../components/TeamBadge';
import { getTiebreakerLabel } from '../engine';
import { PoolName, StandingRow, Team, TournamentRules } from '../types/tournament';

interface StandingsPageProps {
  standings: Record<PoolName, StandingRow[]>;
  teams: Team[];
  selectedTeamId: string;
  rules: TournamentRules;
}

export function StandingsPage({
  standings,
  teams,
  selectedTeamId,
  rules,
}: StandingsPageProps) {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const pools: PoolName[] = ['Pool A', 'Pool B'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Live Pool Standings
          </h2>
          <p className="text-xs text-slate-500">
            Top 2 in each pool advance to Semifinals · Per-game goal differential capped at +/-{' '}
            {rules.maxGoalDiffPerGame}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
            Top 2 = Semifinals
          </span>
        </div>
      </div>

      {pools.map((pool) => {
        const rows = standings[pool] ?? [];
        return (
          <section
            key={pool}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-5 py-3 text-white">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold tracking-wide">{pool}</h3>
              </div>
              <span className="text-[11px] font-medium text-slate-300">
                W={rules.points.win} · T={rules.points.tie} · L={rules.points.loss}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2">Team</th>
                    <th className="py-2.5 px-2 text-center">GP</th>
                    <th className="py-2.5 px-2 text-center">W</th>
                    <th className="py-2.5 px-2 text-center">L</th>
                    <th className="py-2.5 px-2 text-center">T</th>
                    <th className="py-2.5 px-2 text-center text-slate-900">PTS</th>
                    <th className="py-2.5 px-2 text-center">GF</th>
                    <th className="py-2.5 px-2 text-center">GA</th>
                    <th
                      className="py-2.5 px-2 text-center"
                      title={`Capped at +/- ${rules.maxGoalDiffPerGame} per game`}
                    >
                      +/-*
                    </th>
                    <th className="py-2.5 px-2 text-center">GFA%</th>
                    <th className="py-2.5 pl-2 pr-4 text-center">PIM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {rows.map((row) => {
                    const team = teamById.get(row.teamId);
                    const isMyTeam = row.teamId === selectedTeamId;
                    const inPlayoffSpot = row.rank <= 2;
                    const diffWasCapped = row.rawDiff !== row.cappedDiff;

                    return (
                      <tr
                        key={row.teamId}
                        className={`transition ${
                          isMyTeam
                            ? 'bg-sky-50/90 hover:bg-sky-50'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-extrabold ${
                              inPlayoffSpot
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <TeamBadge team={team} size="sm" />
                              {isMyTeam && (
                                <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                  My Team
                                </span>
                              )}
                            </div>
                            {row.tiebreakerReason && (
                              <span
                                className="inline-flex w-fit items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/80"
                                title={`Active tie-breaker rule: ${row.tiebreakerReason}`}
                              >
                                <Info className="h-3 w-3 shrink-0" />
                                {row.tiebreakerReason}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-center text-slate-600">{row.gp}</td>
                        <td className="py-3 px-2 text-center font-semibold text-slate-800">
                          {row.w}
                        </td>
                        <td className="py-3 px-2 text-center text-slate-600">{row.l}</td>
                        <td className="py-3 px-2 text-center text-slate-600">{row.t}</td>
                        <td className="py-3 px-2 text-center text-base font-black text-slate-900">
                          {row.pts}
                        </td>
                        <td className="py-3 px-2 text-center text-slate-600">{row.gf}</td>
                        <td className="py-3 px-2 text-center text-slate-600">{row.ga}</td>
                        <td
                          className={`py-3 px-2 text-center font-bold ${
                            row.cappedDiff > 0
                              ? 'text-emerald-700'
                              : row.cappedDiff < 0
                                ? 'text-rose-600'
                                : 'text-slate-600'
                          }`}
                          title={
                            diffWasCapped
                              ? `Capped at ${row.cappedDiff >= 0 ? '+' : ''}${row.cappedDiff} (Raw diff: ${row.rawDiff >= 0 ? '+' : ''}${row.rawDiff})`
                              : undefined
                          }
                        >
                          {row.cappedDiff > 0 ? `+${row.cappedDiff}` : row.cappedDiff}
                          {diffWasCapped && (
                            <span
                              className="ml-0.5 text-[10px] text-amber-600"
                              title="Goal differential cap applied"
                            >
                              *
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center text-xs font-medium text-slate-600">
                          {(row.gfaPct * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pl-2 pr-4 text-center text-slate-600">
                          {row.pim}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {/* Tie-breaker Legend */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
        <div className="font-bold text-slate-900 mb-1.5">
          Active Tournament Tie-Breaker Rules (Locked)
        </div>
        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-800">2-Team Tie:</span>{' '}
            {rules.tiebreakers.twoTeam.map(getTiebreakerLabel).join(' → ')}
          </p>
          <p>
            <span className="font-semibold text-slate-800">3+ Team Tie:</span>{' '}
            {rules.tiebreakers.threePlusTeam.map(getTiebreakerLabel).join(' → ')}
            {rules.tiebreakers.revertToTwoTeamAfterTopSeed && (
              <span className="text-slate-500">
                {' '}
                (reverts to 2-team chain once 2 teams remain)
              </span>
            )}
          </p>
          <p className="text-slate-500">
            * Goal differential is capped at +/- {rules.maxGoalDiffPerGame} per game. Hover any starred value to see raw differential.
          </p>
        </div>
      </div>
    </div>
  );
}
