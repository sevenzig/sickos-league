import React, { useState, useEffect, useCallback } from 'react';
import { MultiLeagueApi, FantasyTeam, FantasyLineup, LeagueRosterEntry, LeagueMatchup } from '../../utils/multiLeagueApi';
import TeamLogo from '../TeamLogo';
import { Panel, Button, Badge, Select, Alert } from '@/components/ui';
import { getTeamAbbr } from '../../utils/teamLogos';

interface CommissionerLineupsProps {
  leagueId: string;
  startersPerWeek: number;
  maxWeek?: number;
}

const CommissionerLineups: React.FC<CommissionerLineupsProps> = ({ leagueId, startersPerWeek, maxWeek = 14 }) => {
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [schedule, setSchedule] = useState<LeagueMatchup[]>([]);
  const [teams, setTeams] = useState<FantasyTeam[]>([]);
  const [rostersByTeam, setRostersByTeam] = useState<Record<string, LeagueRosterEntry[]>>({});
  const [lineupsByTeam, setLineupsByTeam] = useState<Record<string, FantasyLineup>>({});
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [weekLocked, setWeekLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingTeamId, setSavingTeamId] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [opponentMeta, setOpponentMeta] = useState<
    Record<string, { opponentName: string; isHome: boolean }>
  >({});
  const [byeTeams, setByeTeams] = useState<Set<string>>(() => new Set());

  const loadWeek = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const teamStatusPromise = MultiLeagueApi.getNflWeekTeamStatus(selectedWeek).catch(() => []);

      const [fantasyTeams, leagueRosters, lineups, status, leagueSchedule] = await Promise.all([
        MultiLeagueApi.getLeagueFantasyTeams(leagueId),
        MultiLeagueApi.getLeagueRosters(leagueId),
        MultiLeagueApi.getFantasyLineups(leagueId, selectedWeek),
        MultiLeagueApi.getWeekStatus(leagueId, selectedWeek),
        MultiLeagueApi.getLeagueSchedule(leagueId).catch(() => [] as LeagueMatchup[]),
      ]);

      const teamStatus = await teamStatusPromise;
      const oppMap: Record<string, { opponentName: string; isHome: boolean }> = {};
      const byes = new Set<string>();
      teamStatus.forEach(row => {
        if (row.status === 'bye') {
          byes.add(row.nfl_team_id);
        } else if (row.opponent_name) {
          oppMap[row.nfl_team_id] = {
            opponentName: row.opponent_name,
            isHome: row.is_home === true,
          };
        }
      });
      setOpponentMeta(oppMap);
      setByeTeams(byes);

      setTeams(fantasyTeams);
      setSchedule(leagueSchedule);
      setWeekLocked(status?.is_locked ?? false);

      const rosters: Record<string, LeagueRosterEntry[]> = {};
      leagueRosters.forEach(entry => {
        (rosters[entry.fantasy_team_id] ||= []).push(entry);
      });
      setRostersByTeam(rosters);

      const byTeam: Record<string, FantasyLineup> = {};
      const initial: Record<string, string[]> = {};
      lineups.forEach(lineup => {
        byTeam[lineup.fantasy_team_id] = lineup;
        initial[lineup.fantasy_team_id] = lineup.active_nfl_teams;
      });
      setLineupsByTeam(byTeam);
      setSelections(initial);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lineups');
    } finally {
      setLoading(false);
    }
  }, [leagueId, selectedWeek]);

  useEffect(() => {
    setStatusMessage(null);
    loadWeek();
  }, [loadWeek]);

  const toggleTeamSelection = (fantasyTeamId: string, nflTeamId: string) => {
    setSelections(prev => {
      const current = prev[fantasyTeamId] || [];
      const next = current.includes(nflTeamId)
        ? current.filter(id => id !== nflTeamId)
        : current.length < startersPerWeek
        ? [...current, nflTeamId]
        : current;
      return { ...prev, [fantasyTeamId]: next };
    });
  };

  const saveOverride = async (fantasyTeamId: string) => {
    const selection = selections[fantasyTeamId] || [];
    if (selection.length !== startersPerWeek) return;
    try {
      setSavingTeamId(fantasyTeamId);
      setError(null);
      await MultiLeagueApi.setFantasyLineup(fantasyTeamId, selectedWeek, selection);
      setStatusMessage('Lineup saved');
      await loadWeek();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lineup');
    } finally {
      setSavingTeamId(null);
    }
  };

  const finalizeWeek = async () => {
    const missing = teams.filter(t => {
      const lineup = lineupsByTeam[t.id];
      return !lineup || lineup.active_nfl_teams.length !== startersPerWeek;
    }).length;
    const warning = missing > 0
      ? `${missing} team(s) have no saved lineup and will auto-start their lowest draft picks. `
      : '';
    if (!window.confirm(`${warning}Finalize Week ${selectedWeek}? All lineups and the week will be locked.`)) return;

    try {
      setFinalizing(true);
      setError(null);
      const autoFilled = await MultiLeagueApi.finalizeWeekLineups(leagueId, selectedWeek);
      setStatusMessage(
        autoFilled > 0
          ? `Week ${selectedWeek} finalized — ${autoFilled} lineup(s) auto-filled`
          : `Week ${selectedWeek} finalized`
      );
      await loadWeek();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to finalize week');
    } finally {
      setFinalizing(false);
    }
  };

  const lineupStatus = (teamId: string): { label: string; variant: 'success' | 'primary' | 'warning' } => {
    const lineup = lineupsByTeam[teamId];
    if (lineup?.is_locked) return { label: 'Locked', variant: 'success' };
    if (lineup && lineup.active_nfl_teams.length === startersPerWeek) return { label: 'Complete', variant: 'primary' };
    return { label: 'Missing', variant: 'warning' };
  };

  return (
    <Panel>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-heading text-slate-50">Weekly Lineups</h2>
          <p className="text-label text-slate-400 mt-1">
            Lineup status for every team; finalize locks all lineups and the week.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select
            value={selectedWeek}
            onChange={(e) => setSelectedWeek(Number(e.target.value))}
            className="w-32"
          >
            {Array.from({ length: maxWeek }, (_, i) => i + 1).map(week => (
              <option key={week} value={week}>Week {week}</option>
            ))}
          </Select>
          {weekLocked ? (
            <Badge variant="success">Week Finalized</Badge>
          ) : (
            <Button onClick={finalizeWeek} disabled={finalizing || loading}>
              {finalizing ? 'Finalizing...' : 'Finalize Week'}
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {statusMessage && <Alert variant="success" className="mb-4">{statusMessage}</Alert>}

      {loading ? (
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
        </div>
      ) : schedule.length > 0 && !schedule.some(m => m.week === selectedWeek) ? (
        <p className="text-label text-slate-400 text-center py-6">
          No matchups this week. Teams without a game do not set a lineup.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(schedule.some(m => m.week === selectedWeek)
            ? teams.filter(team => schedule.some(
                m => m.week === selectedWeek &&
                  (m.fantasy_team1_id === team.id || m.fantasy_team2_id === team.id)
              ))
            : teams
          ).map(team => {
            const roster = rostersByTeam[team.id] || [];
            const selection = selections[team.id] || [];
            const status = lineupStatus(team.id);
            const isSaving = savingTeamId === team.id;
            const dirty =
              selection.length === startersPerWeek &&
              JSON.stringify([...selection].sort()) !==
                JSON.stringify([...(lineupsByTeam[team.id]?.active_nfl_teams || [])].sort());

            return (
              <div key={team.id} className="bg-slate-900/60 rounded-md border border-slate-700/50 flex flex-col">
                <div className="flex items-center justify-between p-3 border-b border-slate-700/30">
                  <span className="text-label font-semibold text-slate-200 truncate" title={team.team_name}>
                    {team.team_name}
                  </span>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>

                {roster.length === 0 ? (
                  <p className="text-caption text-slate-500 text-center p-4">No roster yet</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 p-3 flex-1">
                    {roster.map(entry => {
                      const isSelected = selection.includes(entry.nfl_team_id);
                      const onBye = byeTeams.has(entry.nfl_team_id);
                      const opp = opponentMeta[entry.nfl_team_id];
                      return (
                        <button
                          key={entry.nfl_team_id}
                          type="button"
                          onClick={() => toggleTeamSelection(team.id, entry.nfl_team_id)}
                          className={`
                            flex flex-col items-center justify-center rounded-md p-2 border transition-all duration-150 min-h-[5.5rem]
                            ${isSelected
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                              : 'bg-slate-800/50 text-slate-300 border-slate-600/40 hover:bg-slate-700/60'
                            }
                          `}
                        >
                          <TeamLogo teamName={entry.nfl_team_name} className="w-8 h-8" />
                          <span className="text-caption font-medium text-center leading-tight truncate w-full mt-1">
                            {entry.nfl_team_name}
                          </span>
                          {onBye && (
                            <span className="mt-1 text-caption font-medium text-slate-400 leading-none">
                              (bye week)
                            </span>
                          )}
                          {!onBye && opp && (
                            <span className="mt-1 text-caption font-semibold text-center leading-none">
                              {opp.isHome ? (
                                <>
                                  <span className="text-violet-300">vs</span>{' '}
                                  <span className="text-slate-300">{getTeamAbbr(opp.opponentName)}</span>
                                </>
                              ) : (
                                <>
                                  <span className="text-sky-300">@</span>{' '}
                                  <span className="text-slate-300">{getTeamAbbr(opp.opponentName)}</span>
                                </>
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {dirty && (
                  <div className="p-3 pt-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() => saveOverride(team.id)}
                      disabled={isSaving}
                    >
                      {isSaving ? 'Saving...' : 'Save (override)'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
};

export default CommissionerLineups;
