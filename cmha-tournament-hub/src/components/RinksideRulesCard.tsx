import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Clock, Flame, ShieldAlert, Timer } from 'lucide-react';
import { getTiebreakerLabel } from '../engine';
import { TournamentRules } from '../types/tournament';

interface RinksideRulesCardProps {
  rules: TournamentRules;
  defaultOpen?: boolean;
}

export function RinksideRulesCard({ rules, defaultOpen = false }: RinksideRulesCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-slate-50"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rinkside Rules Quick-Reference</h3>
            <p className="text-xs text-slate-500">
              Mercy rule, timeouts, playoff OT, and +/- {rules.maxGoalDiffPerGame} diff cap
            </p>
          </div>
        </div>
        <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Clock className="h-3.5 w-3.5 text-sky-600" />
                Period Lengths
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {rules.coachQuickFacts.periodLengths}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Timer className="h-3.5 w-3.5 text-amber-600" />
                Timeouts
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {rules.coachQuickFacts.timeouts}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                Mercy Rule
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {rules.coachQuickFacts.mercyRule}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Flame className="h-3.5 w-3.5 text-indigo-600" />
                Playoff Overtime
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {rules.coachQuickFacts.playoffOT}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Tie-Breaker Order (Cap: +/- {rules.maxGoalDiffPerGame} per game)
            </div>
            <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
              <div>
                <span className="font-semibold text-slate-900">2-Team Tie: </span>
                {rules.tiebreakers.twoTeam.map(getTiebreakerLabel).join(' → ')}
              </div>
              <div>
                <span className="font-semibold text-slate-900">3+ Team Tie: </span>
                {rules.tiebreakers.threePlusTeam.map(getTiebreakerLabel).join(' → ')}
              </div>
            </div>
          </div>

          {rules.coachQuickFacts.otherNotes.length > 0 && (
            <ul className="space-y-1.5 text-xs text-slate-600">
              {rules.coachQuickFacts.otherNotes.map((note, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
