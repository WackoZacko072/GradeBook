import { Team } from '../types/tournament';

interface TeamBadgeProps {
  team?: Team;
  size?: 'sm' | 'md' | 'lg';
  showShortName?: boolean;
  className?: string;
}

export function TeamBadge({
  team,
  size = 'md',
  showShortName = false,
  className = '',
}: TeamBadgeProps) {
  if (!team) {
    return (
      <span className={`inline-flex items-center gap-2 text-slate-400 ${className}`}>
        <span className="h-3 w-3 rounded-full bg-slate-300" />
        <span className="font-medium">TBD</span>
      </span>
    );
  }

  const dotSize =
    size === 'sm' ? 'h-2.5 w-2.5' : size === 'lg' ? 'h-4 w-4' : 'h-3 w-3';

  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      <span
        className={`${dotSize} shrink-0 rounded-full ring-2 ring-white shadow-sm`}
        style={{ backgroundColor: team.logoColor }}
        aria-hidden="true"
      />
      <span className="truncate font-semibold text-slate-900">
        {showShortName ? team.shortName : team.name}
      </span>
    </span>
  );
}
