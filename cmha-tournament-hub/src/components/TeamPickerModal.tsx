import { Check, Shield, X } from 'lucide-react';
import { PoolName, Team } from '../types/tournament';

interface TeamPickerModalProps {
  teams: Team[];
  selectedTeamId: string | null;
  isFirstVisit: boolean;
  onSelect: (teamId: string) => void;
  onClose?: () => void;
}

export function TeamPickerModal({
  teams,
  selectedTeamId,
  isFirstVisit,
  onSelect,
  onClose,
}: TeamPickerModalProps) {
  const pools: PoolName[] = ['Pool A', 'Pool B'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-picker-title"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-start justify-between bg-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 ring-1 ring-sky-400/30">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 id="team-picker-title" className="text-lg font-bold tracking-tight">
                {isFirstVisit ? 'Pick Your Team' : 'Switch Active Team'}
              </h2>
              <p className="text-xs text-slate-300">
                Personalizes your schedule, opponent scouting cards, standings highlight, and playoff path.
              </p>
            </div>
          </div>
          {!isFirstVisit && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              aria-label="Close team picker"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {pools.map((pool) => (
              <div key={pool}>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {pool}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {teams.filter((t) => t.pool === pool).length} Teams
                  </span>
                </div>
                <div className="space-y-2">
                  {teams
                    .filter((t) => t.pool === pool)
                    .map((team) => {
                      const isSelected = team.id === selectedTeamId;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          onClick={() => onSelect(team.id)}
                          className={`group flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                            isSelected
                              ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white shadow-sm"
                              style={{ backgroundColor: team.logoColor }}
                            >
                              {team.shortName.slice(0, 3).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-slate-900">
                                {team.name}
                              </div>
                              <div className="truncate text-xs text-slate-500">
                                {team.association}
                              </div>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="ml-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
