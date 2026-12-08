import { useMemo, useState } from 'react';
import { BarChart3, Filter, Users } from 'lucide-react';
import { TeamBadge } from '../components/TeamBadge';
import { PlayerStat, Team, TeamStatsSummary } from '../types/tournament';

interface StatsPageProps {
  playerStats: PlayerStat[];
  teamStats: TeamStatsSummary[];
  teams: Team[];
  selectedTeamId: string;
}

type SortKey = 'points' | 'goals' | 'assists' | 'pim' | 'ppGoals';

export function StatsPage({
  playerStats,
  teamStats,
  teams,
  selectedTeamId,
}: StatsPageProps) {
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('points');
  const [activeSubTab, setActiveSubTab] = useState<'players' | 'teams'>('players');

  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const filteredPlayers = useMemo(() => {
    const skaters = playerStats.filter((p) => p.position !== 'G');
    const scoped =
      teamFilter === 'ALL'
        ? skaters
        : skaters.filter((p) => p.teamId === teamFilter);
    return [...scoped].sort((a, b) => {
      const diff = b[sortBy] - a[sortBy];
      if (diff !== 0) return diff;
      return b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name);
    });
  }, [playerStats, teamFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('players')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              activeSubTab === 'players'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Player Leaders
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('teams')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              activeSubTab === 'teams'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Team Comparison
          </button>
        </div>

        {activeSubTab === 'players' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                aria-label="Filter players by team"
              >
                <option value="ALL">All Teams (Tournament)</option>
                <option value={selectedTeamId}>
                  My Team ({teamById.get(selectedTeamId)?.shortName})
                </option>
                <optgroup label="By Team">
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>
        )}
      </div>

      {activeSubTab === 'players' ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-4 pr-2 w-10">#</th>
                  <th className="py-3 px-2">Player</th>
                  <th className="py-3 px-2">Team</th>
                  <th className="py-3 px-2 text-center">GP</th>
                  {(
                    [
                      ['goals', 'G'],
                      ['assists', 'A'],
                      ['points', 'PTS'],
                      ['ppGoals', 'PPG'],
                      ['pim', 'PIM'],
                    ] as [SortKey, string][]
                  ).map(([key, label]) => (
                    <th key={key} className="py-3 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => setSortBy(key)}
                        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition ${
                          sortBy === key
                            ? 'bg-slate-900 text-white'
                            : 'hover:bg-slate-200/70'
                        }`}
                      >
                        {label}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredPlayers.slice(0, 25).map((player, idx) => {
                  const team = teamById.get(player.teamId);
                  const isMyTeam = player.teamId === selectedTeamId;
                  return (
                    <tr
                      key={player.playerId}
                      className={
                        isMyTeam ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-4 pr-2 text-xs font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-extrabold text-slate-700">
                            #{player.jerseyNumber}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {player.name}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {player.position}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <TeamBadge team={team} showShortName size="sm" />
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-500">
                        {player.gp}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-slate-800">
                        {player.goals}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-700">
                        {player.assists}
                      </td>
                      <td className="py-2.5 px-2 text-center font-black text-slate-900">
                        {player.points}
                      </td>
                      <td className="py-2.5 px-2 text-center text-sky-700 font-semibold">
                        {player.ppGoals}
                      </td>
                      <td className="py-2.5 px-2 text-center text-amber-700 font-semibold">
                        {player.pim}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-4 pr-2">Team</th>
                  <th className="py-3 px-2 text-center">GP</th>
                  <th className="py-3 px-2 text-center">GF/G</th>
                  <th className="py-3 px-2 text-center">GA/G</th>
                  <th className="py-3 px-2 text-center">PPG</th>
                  <th className="py-3 px-2 text-center">SHG</th>
                  <th className="py-3 px-2 text-center">Total PIM</th>
                  <th className="py-3 pl-2 pr-4 text-center">PIM/G</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {teamStats.map((ts) => {
                  const team = teamById.get(ts.teamId);
                  const isMyTeam = ts.teamId === selectedTeamId;
                  return (
                    <tr
                      key={ts.teamId}
                      className={
                        isMyTeam ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-3 pl-4 pr-2">
                        <TeamBadge team={team} size="sm" />
                      </td>
                      <td className="py-3 px-2 text-center text-slate-600">{ts.gp}</td>
                      <td className="py-3 px-2 text-center font-bold text-emerald-700">
                        {ts.goalsPerGame.toFixed(2)}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-slate-700">
                        {ts.goalsAgainstPerGame.toFixed(2)}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-sky-700">
                        {ts.ppGoals}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-indigo-700">
                        {ts.shGoals}
                      </td>
                      <td className="py-3 px-2 text-center text-slate-700">{ts.pim}</td>
                      <td className="py-3 pl-2 pr-4 text-center font-bold text-amber-700">
                        {ts.pimPerGame.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
