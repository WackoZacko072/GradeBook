import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Home,
  ListOrdered,
  Play,
  Settings,
  Shield,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { TeamPickerModal } from './components/TeamPickerModal';
import {
  calculateClinchingScenarios,
  calculatePlayerStats,
  calculateStandings,
  calculateTeamStats,
  generateBracket,
} from './engine';
import { AdminSetup } from './pages/AdminSetup';
import { BracketPage } from './pages/BracketPage';
import { MyTeamDashboard } from './pages/MyTeamDashboard';
import { StandingsPage } from './pages/StandingsPage';
import { StatsPage } from './pages/StatsPage';
import { generateTeamScoutingReport } from './services/aiScouting';
import {
  buildSimulatedFinalGame,
  diffNewlyFinalizedGames,
  MockSpordleSource,
} from './services/spordleSync';
import { localTournamentStorage } from './services/storage';
import {
  BracketMatchup,
  Game,
  PlayerRosterEntry,
  ScoutingReport,
  Team,
  TournamentRules,
} from './types/tournament';

type NavTab = 'home' | 'standings' | 'bracket' | 'stats' | 'admin';

const mockSource = new MockSpordleSource();

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [teams, setTeams] = useState<Team[]>([]);
  const [roster, setRoster] = useState<PlayerRosterEntry[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [rules, setRules] = useState<TournamentRules>(() =>
    localTournamentStorage.getRules()
  );
  const [scoutingReports, setScoutingReports] = useState<
    Record<string, ScoutingReport>
  >(() => localTournamentStorage.getScoutingReports());

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(() =>
    localTournamentStorage.getSelectedTeamId()
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isGeneratingScouting, setIsGeneratingScouting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Initial load from MockSpordleSource + localStorage persisted overrides
  useEffect(() => {
    let mounted = true;
    mockSource.fetchSnapshot().then((snapshot) => {
      if (!mounted) return;
      setTeams(snapshot.teams);
      setRoster(snapshot.roster);
      const savedGames = localTournamentStorage.getGames();
      setGames(savedGames ?? snapshot.games);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Online/Offline listener for rinkside PWA banner
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  // Deterministic Math Engine derivations
  const standings = useMemo(
    () => calculateStandings(teams, games, rules),
    [teams, games, rules]
  );

  const bracket = useMemo(
    () => generateBracket(standings, games, rules),
    [standings, games, rules]
  );

  const playerStats = useMemo(
    () => calculatePlayerStats(roster, games),
    [roster, games]
  );

  const teamStats = useMemo(
    () => calculateTeamStats(teams, games),
    [teams, games]
  );

  const activeTeamId = selectedTeamId ?? teams[0]?.id ?? 'cmha-c4';
  const selectedTeam = teams.find((t) => t.id === activeTeamId);

  const selectedStandingRow = selectedTeam
    ? standings[selectedTeam.pool]?.find((r) => r.teamId === selectedTeam.id)
    : undefined;

  const clinching = useMemo(
    () =>
      calculateClinchingScenarios(
        activeTeamId,
        teams,
        games,
        rules,
        standings
      ),
    [activeTeamId, teams, games, rules, standings]
  );

  const nextScheduledGame = useMemo(
    () =>
      games
        .filter((g) => g.stage === 'ROUND_ROBIN' && g.status !== 'FINAL')
        .sort((a, b) => a.startTime.localeCompare(b.startTime))[0],
    [games]
  );

  const handleSelectTeam = (teamId: string) => {
    setSelectedTeamId(teamId);
    localTournamentStorage.setSelectedTeamId(teamId);
    setPickerOpen(false);
  };

  const handleLockRules = (nextRules: TournamentRules) => {
    setRules(nextRules);
    localTournamentStorage.saveRules(nextRules);
    showToast('Tournament rules locked and standings recalculated.');
  };

  const triggerPostGameScouting = async (
    newlyFinalGames: Game[],
    updatedAllGames: Game[]
  ) => {
    if (newlyFinalGames.length === 0) return;
    const affectedTeamIds = new Set<string>();
    for (const g of newlyFinalGames) {
      affectedTeamIds.add(g.homeTeamId);
      affectedTeamIds.add(g.awayTeamId);
    }

    for (const tid of affectedTeamIds) {
      const team = teams.find((t) => t.id === tid);
      if (!team) continue;
      try {
        const report = await generateTeamScoutingReport(team, updatedAllGames);
        localTournamentStorage.saveScoutingReport(report);
        setScoutingReports((prev) => ({ ...prev, [tid]: report }));
      } catch {
        // Non-blocking: keep cached scouting report if AI call fails
      }
    }
  };

  const handleRefreshScouting = async (opponentTeamId: string) => {
    const opp = teams.find((t) => t.id === opponentTeamId);
    if (!opp) return;
    setIsGeneratingScouting(true);
    try {
      const report = await generateTeamScoutingReport(opp, games);
      localTournamentStorage.saveScoutingReport(report);
      setScoutingReports((prev) => ({ ...prev, [opponentTeamId]: report }));
      showToast(`Updated scouting report for ${opp.shortName}.`);
    } catch {
      showToast('Could not refresh scouting report. Showing cached brief.');
    } finally {
      setIsGeneratingScouting(false);
    }
  };

  const handleSimulateNextGame = (customScore?: {
    homeScore: number;
    awayScore: number;
  }) => {
    if (!nextScheduledGame) {
      showToast('All Round-Robin games are FINAL. Simulate playoffs in the Bracket tab!');
      return;
    }

    const simulated = buildSimulatedFinalGame(
      nextScheduledGame,
      roster,
      customScore
    );
    const nextGames = games.map((g) => (g.id === simulated.id ? simulated : g));
    const newlyFinal = diffNewlyFinalizedGames(games, nextGames);

    setGames(nextGames);
    localTournamentStorage.saveGames(nextGames);

    const homeName =
      teams.find((t) => t.id === simulated.homeTeamId)?.shortName ?? 'Home';
    const awayName =
      teams.find((t) => t.id === simulated.awayTeamId)?.shortName ?? 'Away';
    showToast(
      `FINAL: ${awayName} ${simulated.awayScore} – ${simulated.homeScore} ${homeName}. Standings & scouting updated!`
    );

    void triggerPostGameScouting(newlyFinal, nextGames);
  };

  const handleSimulatePlayoffMatchup = (matchup: BracketMatchup) => {
    if (!matchup.homeTeamId || !matchup.awayTeamId) return;
    const newGameTemplate: Game = {
      id: `playoff-${matchup.id}`,
      gameNumber: 300 + bracket.findIndex((b) => b.id === matchup.id) + 1,
      stage: matchup.stage,
      status: 'SCHEDULED',
      startTime: matchup.startTime || new Date().toISOString(),
      rink: matchup.rink,
      bracketSlotId: matchup.id,
      homeTeamId: matchup.homeTeamId,
      awayTeamId: matchup.awayTeamId,
      homeScore: 0,
      awayScore: 0,
      homePim: 0,
      awayPim: 0,
      scoringSummary: [],
      penaltySummary: [],
    };

    const simulated = buildSimulatedFinalGame(newGameTemplate, roster);
    const nextGames = [
      ...games.filter((g) => g.bracketSlotId !== matchup.id),
      simulated,
    ];
    setGames(nextGames);
    localTournamentStorage.saveGames(nextGames);

    const homeName =
      teams.find((t) => t.id === simulated.homeTeamId)?.shortName ?? 'Home';
    const awayName =
      teams.find((t) => t.id === simulated.awayTeamId)?.shortName ?? 'Away';
    showToast(
      `${matchup.label} FINAL: ${awayName} ${simulated.awayScore} – ${simulated.homeScore} ${homeName}`
    );
    void triggerPostGameScouting([simulated], nextGames);
  };

  const handleResetDemo = async () => {
    localTournamentStorage.resetDemoData();
    const fresh = await mockSource.fetchSnapshot();
    setTeams(fresh.teams);
    setRoster(fresh.roster);
    setGames(fresh.games);
    setRules(localTournamentStorage.getRules());
    setScoutingReports(localTournamentStorage.getScoutingReports());
    showToast('Reset tournament to initial demo state.');
  };

  const navItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'My Team', icon: Home },
    { id: 'standings', label: 'Standings', icon: ListOrdered },
    { id: 'bracket', label: 'Bracket', icon: Trophy },
    { id: 'stats', label: 'Stats', icon: BarChart3 },
    { id: 'admin', label: 'Admin', icon: Settings },
  ];

  const isFirstVisit = teams.length > 0 && selectedTeamId === null;

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-10">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white shadow-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 ring-1 ring-sky-400/30">
              <Shield className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black tracking-tight sm:text-base">
                {rules.tournamentName}
              </h1>
              <p className="truncate text-[11px] font-medium text-slate-400">
                {rules.division} · Team-First Hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Subtle Dev Simulation Pill */}
            {nextScheduledGame && (
              <button
                type="button"
                onClick={() => handleSimulateNextGame()}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-300 ring-1 ring-sky-400/30 transition hover:bg-sky-500/25"
                title="Dev Mode: Flip next scheduled game to FINAL and watch live updates"
              >
                <Play className="h-3 w-3 fill-current" />
                Sim Next Game
              </button>
            )}

            {/* Team Switcher Button */}
            {selectedTeam && (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-slate-700 transition hover:bg-slate-700"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white/50"
                  style={{ backgroundColor: selectedTeam.logoColor }}
                />
                <span className="max-w-[100px] truncate sm:max-w-[160px]">
                  {selectedTeam.shortName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Top Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden border-t border-slate-800/80 bg-slate-900/90 md:block"
        >
          <div className="mx-auto flex max-w-5xl items-center gap-1 px-4">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
                    active
                      ? 'border-sky-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* OFFLINE BANNER */}
      {isOffline && (
        <div className="bg-amber-500 px-4 py-2 text-center text-xs font-bold text-slate-950">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5" />
            Offline Arena Mode — Showing cached schedule, standings, and scouting data.
          </span>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-40 w-[92%] max-w-md -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-center text-xs font-semibold text-white shadow-xl ring-1 ring-slate-700 md:bottom-6">
          {toast}
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-5xl px-4 py-5">
        {activeTab === 'home' && selectedTeam && (
          <MyTeamDashboard
            selectedTeam={selectedTeam}
            teams={teams}
            games={games}
            standingRow={selectedStandingRow}
            clinching={clinching}
            bracket={bracket}
            scoutingReports={scoutingReports}
            rules={rules}
            isGeneratingScouting={isGeneratingScouting}
            onRefreshScouting={handleRefreshScouting}
          />
        )}

        {activeTab === 'standings' && (
          <StandingsPage
            standings={standings}
            teams={teams}
            selectedTeamId={activeTeamId}
            rules={rules}
          />
        )}

        {activeTab === 'bracket' && (
          <BracketPage
            bracket={bracket}
            teams={teams}
            selectedTeamId={activeTeamId}
            onSimulatePlayoffMatchup={handleSimulatePlayoffMatchup}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPage
            playerStats={playerStats}
            teamStats={teamStats}
            teams={teams}
            selectedTeamId={activeTeamId}
          />
        )}

        {activeTab === 'admin' && (
          <AdminSetup
            currentRules={rules}
            nextScheduledGame={nextScheduledGame}
            teams={teams}
            onLockRules={handleLockRules}
            onSimulateNextGame={handleSimulateNextGame}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {/* MOBILE BOTTOM TAB BAR */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-bold transition ${
                  active ? 'text-sky-600' : 'text-slate-500'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* FIRST-VISIT OR SWITCHER TEAM PICKER MODAL */}
      {(isFirstVisit || pickerOpen) && teams.length > 0 && (
        <TeamPickerModal
          teams={teams}
          selectedTeamId={selectedTeamId}
          isFirstVisit={isFirstVisit}
          onSelect={handleSelectTeam}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
