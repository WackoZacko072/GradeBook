import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileUp,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { getTiebreakerLabel } from '../engine';
import { compileTournamentRules } from '../services/aiRulesCompiler';
import { Game, Team, TiebreakerKey, TournamentRules } from '../types/tournament';

interface AdminSetupProps {
  currentRules: TournamentRules;
  nextScheduledGame?: Game;
  teams: Team[];
  onLockRules: (rules: TournamentRules) => void;
  onSimulateNextGame: (customScore?: { homeScore: number; awayScore: number }) => void;
  onResetDemo: () => void;
}

const SAMPLE_RULES_TEXT = `CMHA WINTER CLASSIC U13 C TOURNAMENT RULES
1. Points: 2 points for a win, 1 point for a tie, 0 points for a loss. No overtime in round-robin play.
2. Goal Differential Cap: Maximum goal differential counted per game is capped at +/- 5 goals.
3. Mercy Rule: Running time begins in the 3rd period if the goal spread reaches 5 or more goals; reverts to stop time if reduced to 3.
4. Timeouts: No timeouts in Round Robin. One (1) 30-second timeout per team in Semifinals and Medal games.
5. Period Lengths: 3-minute warm-up followed by three 15-minute stop-time periods.
6. Tie-Breakers (2 Teams): Head-to-Head, Most Wins, Capped Goal Differential, GF/(GF+GA) Percentage, Fewest Goals Against, Least PIM, Coin Toss.
7. Tie-Breakers (3+ Teams): Most Wins, Capped Goal Differential, GF/(GF+GA) Percentage, Fewest Goals Against, Least PIM, Coin Toss. Once top seed is separated and 2 teams remain, revert to 2-team Head-to-Head.
8. Playoff Overtime: 5-minute 3-on-3 sudden death stop time, followed by 3-player shootout.`;

function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export function AdminSetup({
  currentRules,
  nextScheduledGame,
  teams,
  onLockRules,
  onSimulateNextGame,
  onResetDemo,
}: AdminSetupProps) {
  const [rawText, setRawText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | undefined>(undefined);
  const [isCompiling, setIsCompiling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const [draft, setDraft] = useState<TournamentRules>(() =>
    structuredClone(currentRules)
  );
  const [customHomeScore, setCustomHomeScore] = useState<string>('');
  const [customAwayScore, setCustomAwayScore] = useState<string>('');

  const teamById = new Map(teams.map((t) => [t.id, t]));
  const hasGeminiKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY?.trim());

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        setPdfBase64(base64);
        setStatusMsg({
          type: 'info',
          text: `Loaded PDF "${file.name}". Click "Compile Rules with AI" to extract structured JSON.`,
        });
      };
      reader.readAsDataURL(file);
    } else {
      const text = await file.text();
      setRawText(text);
      setPdfBase64(undefined);
      setStatusMsg({
        type: 'info',
        text: `Loaded text file "${file.name}". Click "Compile Rules with AI" to extract structured JSON.`,
      });
    }
  };

  const handleCompile = async () => {
    if (!rawText.trim() && !pdfBase64) {
      setStatusMsg({
        type: 'error',
        text: 'Paste tournament rules text or upload a .txt / .pdf file first.',
      });
      return;
    }

    setIsCompiling(true);
    setStatusMsg(null);
    try {
      const res = await compileTournamentRules({
        rawText,
        pdfBase64,
        fileName: uploadedFileName ?? undefined,
      });
      setDraft(res.rules);
      setStatusMsg({
        type: res.mode === 'gemini' ? 'success' : 'info',
        text: res.message,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to compile tournament rules.',
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleLock = () => {
    const locked: TournamentRules = {
      ...draft,
      lockedAt: new Date().toISOString(),
    };
    onLockRules(locked);
    setStatusMsg({
      type: 'success',
      text: 'Tournament rules locked! Standings, tie-breakers, clinching badges, and brackets recalculated immediately.',
    });
  };

  const handleSimWithOptionalScore = () => {
    const hasCustom = customHomeScore.trim() !== '' && customAwayScore.trim() !== '';
    if (hasCustom) {
      onSimulateNextGame({
        homeScore: Math.max(0, Number(customHomeScore) || 0),
        awayScore: Math.max(0, Number(customAwayScore) || 0),
      });
      setCustomHomeScore('');
      setCustomAwayScore('');
    } else {
      onSimulateNextGame();
    }
  };

  const renderTiebreakerEditor = (
    title: string,
    listKey: 'twoTeam' | 'threePlusTeam'
  ) => {
    const list: TiebreakerKey[] = draft.tiebreakers[listKey];
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          {title}
        </div>
        <ol className="space-y-1.5">
          {list.map((key, idx) => (
            <li
              key={`${listKey}-${key}`}
              className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs ring-1 ring-slate-200/80"
            >
              <span>
                <span className="mr-2 font-black text-slate-400">{idx + 1}.</span>
                {getTiebreakerLabel(key)}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      tiebreakers: {
                        ...prev.tiebreakers,
                        [listKey]: moveItem(prev.tiebreakers[listKey], idx, idx - 1),
                      },
                    }))
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                  aria-label={`Move ${key} up`}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === list.length - 1}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      tiebreakers: {
                        ...prev.tiebreakers,
                        [listKey]: moveItem(prev.tiebreakers[listKey], idx, idx + 1),
                      },
                    }))
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                  aria-label={`Move ${key} down`}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* LIVE SIMULATION CONTROL PANEL */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold">Live Tournament Simulator (Dev Control)</h2>
          </div>
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </button>
        </div>

        <div className="p-5">
          {nextScheduledGame ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Next Scheduled Game (#{nextScheduledGame.gameNumber} ·{' '}
                  {nextScheduledGame.pool ?? nextScheduledGame.stage})
                </div>
                <div className="mt-1 text-sm font-extrabold text-slate-900">
                  {teamById.get(nextScheduledGame.awayTeamId)?.name ??
                    nextScheduledGame.awayTeamId}{' '}
                  @{' '}
                  {teamById.get(nextScheduledGame.homeTeamId)?.name ??
                    nextScheduledGame.homeTeamId}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Leave scores blank for a realistic random game sheet, or enter custom scores to test specific tie-breakers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={20}
                  placeholder="Away"
                  value={customAwayScore}
                  onChange={(e) => setCustomAwayScore(e.target.value)}
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-center text-xs font-bold text-slate-900"
                  aria-label="Custom away score"
                />
                <span className="text-xs font-bold text-slate-400">–</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  placeholder="Home"
                  value={customHomeScore}
                  onChange={(e) => setCustomHomeScore(e.target.value)}
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-center text-xs font-bold text-slate-900"
                  aria-label="Custom home score"
                />
                <button
                  type="button"
                  onClick={handleSimWithOptionalScore}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Simulate Next Game
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              All round-robin games are FINAL! Head to the <strong>Bracket</strong> tab to simulate Semifinals, Bronze, and Gold medal games, or click <strong>Reset Demo Data</strong> above.
            </p>
          )}
        </div>
      </section>

      {/* AI RULES COMPILER */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                AI Rules Compiler (Setup Phase)
              </h2>
              <p className="text-xs text-slate-500">
                Paste rules text or upload a `.txt` / `.pdf` file to compile into deterministic `rules.json`
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              hasGeminiKey
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
            }`}
          >
            {hasGeminiKey ? 'Gemini API Connected' : 'Fallback Parser Mode (No API Key)'}
          </span>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50">
              <FileUp className="h-3.5 w-3.5 text-sky-600" />
              Upload .txt / .pdf Rules
              <input
                type="file"
                accept=".txt,.pdf,text/plain,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setRawText(SAMPLE_RULES_TEXT);
                setPdfBase64(undefined);
                setUploadedFileName(null);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Load Sample CMHA Rules Text
            </button>

            {uploadedFileName && (
              <span className="text-xs font-medium text-sky-700">
                Attached: {uploadedFileName}
              </span>
            )}
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste raw tournament rules text here (points, goal differential cap, 2-team & 3-team tie-breakers, mercy rule, overtime format)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/40 p-3.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={isCompiling}
              onClick={handleCompile}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {isCompiling ? 'Compiling with AI...' : 'Compile Rules into JSON'}
            </button>
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : statusMsg.type === 'error'
                    ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
                    : 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}
        </div>
      </section>

      {/* VERIFICATION & LOCK FORM */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Verify & Lock Tournament Rules (`rules.json`)
            </h3>
            <p className="text-xs text-slate-500">
              Review the compiled rules below. Locking immediately recalculates all live standings and brackets.
            </p>
          </div>
          {currentRules.lockedAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Locked
            </span>
          )}
        </div>

        <div className="space-y-5 p-5">
          {/* Core Numeric Settings */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Win Points</span>
              <input
                type="number"
                value={draft.points.win}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    points: { ...d.points, win: Number(e.target.value) || 0 },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Tie Points</span>
              <input
                type="number"
                value={draft.points.tie}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    points: { ...d.points, tie: Number(e.target.value) || 0 },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Loss Points</span>
              <input
                type="number"
                value={draft.points.loss}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    points: { ...d.points, loss: Number(e.target.value) || 0 },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">
                Max Goal Diff Cap / Game
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={draft.maxGoalDiffPerGame}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    maxGoalDiffPerGame: Math.max(1, Number(e.target.value) || 5),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            </label>
          </div>

          {/* Reorderable Tie-Breakers */}
          <div className="grid gap-4 md:grid-cols-2">
            {renderTiebreakerEditor('2-Team Tie-Breaker Order', 'twoTeam')}
            {renderTiebreakerEditor('3+ Team Tie-Breaker Order', 'threePlusTeam')}
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={draft.tiebreakers.revertToTwoTeamAfterTopSeed}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  tiebreakers: {
                    ...d.tiebreakers,
                    revertToTwoTeamAfterTopSeed: e.target.checked,
                  },
                }))
              }
              className="h-4 w-4 rounded border-slate-300 text-sky-600"
            />
            Revert to 2-team tie-breaker chain once a 3+-team tie drops to 2 remaining teams
          </label>

          {/* Coach Quick Facts */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Timeouts</span>
              <textarea
                rows={2}
                value={draft.coachQuickFacts.timeouts}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    coachQuickFacts: { ...d.coachQuickFacts, timeouts: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Mercy Rule</span>
              <textarea
                rows={2}
                value={draft.coachQuickFacts.mercyRule}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    coachQuickFacts: { ...d.coachQuickFacts, mercyRule: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Playoff Overtime</span>
              <textarea
                rows={2}
                value={draft.coachQuickFacts.playoffOT}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    coachQuickFacts: { ...d.coachQuickFacts, playoffOT: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">Period Lengths</span>
              <textarea
                rows={2}
                value={draft.coachQuickFacts.periodLengths}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    coachQuickFacts: {
                      ...d.coachQuickFacts,
                      periodLengths: e.target.value,
                    },
                  }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
              />
            </label>
          </div>

          <div className="flex items-center justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Lock className="h-4 w-4" />
              Lock Tournament Rules
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
