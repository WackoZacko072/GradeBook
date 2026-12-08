import { CMHA_DEFAULT_RULES, MOCK_SCOUTING_REPORTS } from '../data/mockTournament';
import { Game, ScoutingReport, TournamentRules } from '../types/tournament';

const KEYS = {
  selectedTeamId: 'cmha_hub_selected_team_id_v1',
  rules: 'cmha_hub_rules_v1',
  games: 'cmha_hub_games_v1',
  scouting: 'cmha_hub_scouting_v1',
};

export interface TournamentStorageAdapter {
  getSelectedTeamId(): string | null;
  setSelectedTeamId(teamId: string): void;
  getRules(): TournamentRules;
  saveRules(rules: TournamentRules): void;
  getGames(): Game[] | null;
  saveGames(games: Game[]): void;
  getScoutingReports(): Record<string, ScoutingReport>;
  saveScoutingReport(report: ScoutingReport): void;
  resetDemoData(): void;
}

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const localTournamentStorage: TournamentStorageAdapter = {
  getSelectedTeamId() {
    try {
      return localStorage.getItem(KEYS.selectedTeamId);
    } catch {
      return null;
    }
  },

  setSelectedTeamId(teamId: string) {
    try {
      localStorage.setItem(KEYS.selectedTeamId, teamId);
    } catch {
      // ignore quota/private mode errors
    }
  },

  getRules(): TournamentRules {
    return safeReadJson<TournamentRules>(KEYS.rules) ?? structuredClone(CMHA_DEFAULT_RULES);
  },

  saveRules(rules: TournamentRules) {
    try {
      localStorage.setItem(KEYS.rules, JSON.stringify(rules));
    } catch {
      // ignore
    }
  },

  getGames(): Game[] | null {
    return safeReadJson<Game[]>(KEYS.games);
  },

  saveGames(games: Game[]) {
    try {
      localStorage.setItem(KEYS.games, JSON.stringify(games));
    } catch {
      // ignore
    }
  },

  getScoutingReports(): Record<string, ScoutingReport> {
    const stored = safeReadJson<Record<string, ScoutingReport>>(KEYS.scouting);
    return {
      ...structuredClone(MOCK_SCOUTING_REPORTS),
      ...(stored ?? {}),
    };
  },

  saveScoutingReport(report: ScoutingReport) {
    try {
      const current = this.getScoutingReports();
      current[report.teamId] = report;
      localStorage.setItem(KEYS.scouting, JSON.stringify(current));
    } catch {
      // ignore
    }
  },

  resetDemoData() {
    try {
      localStorage.removeItem(KEYS.games);
      localStorage.removeItem(KEYS.rules);
      localStorage.removeItem(KEYS.scouting);
    } catch {
      // ignore
    }
  },
};
