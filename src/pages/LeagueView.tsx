import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MultiLeagueApi, FantasyTeam, LeagueMatchup } from '../utils/multiLeagueApi';
import { db } from '../utils/db';
import { getWeeklyQBPerformancesFromDb } from '../services/database';
import { getLeagueUrl, getMatchupUrl } from '../utils/urlUtils';
import { matchupScoreKey, useMatchupScores } from '../hooks/useMatchupScores';
import WeekNavigation from '../components/navigation/WeekNavigation';
import LeagueHeader from '../components/league/LeagueHeader';
import MatchupCard from '../components/matchup-cards/2-team/MatchupCard';
import MatchupModal from '../components/matchup-modals/2-team/MatchupModal';
import StandingsTable from '../components/league/StandingsTable';
import SeasonWLTChart from '../components/tables/SeasonWLTChart';
import { Panel } from '@/components/ui';
import { REGULAR_SEASON_WEEKS, seasonMaxWeek } from '../utils/season';
import { CURRENT_SEASON } from '../utils/currentSeason';

interface LineupRow {
  fantasy_team_id: string;
  week: number;
  active_nfl_teams: string[];
  is_locked: boolean;
}

const LeagueView: React.FC = () => {
  const { leagueId, week: weekParam, team1: team1Param, team2: team2Param } = useParams<{
    leagueId: string;
    week?: string;
    team1?: string;
    team2?: string;
  }>();
  const navigate = useNavigate();
  const matchupWeek = weekParam ? Number(weekParam) : null;
  const isMatchupRoute = Boolean(matchupWeek && team1Param && team2Param);

  const [selectedWeek, setSelectedWeek] = useState(matchupWeek ?? 1);
  const [hasManuallyNavigated, setHasManuallyNavigated] = useState(isMatchupRoute);

  const [fantasyTeams, setFantasyTeams] = useState<FantasyTeam[]>([]);
  const [schedule, setSchedule] = useState<LeagueMatchup[]>([]);
  const [lineups, setLineups] = useState<LineupRow[]>([]);
  const [nflTeamNames, setNflTeamNames] = useState<Record<string, string>>({});
  const [weekStats, setWeekStats] = useState<any[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playoffTeams, setPlayoffTeams] = useState<number>(4);
  const [regularSeasonWeeks, setRegularSeasonWeeks] = useState(REGULAR_SEASON_WEEKS);
  const [leagueSeason, setLeagueSeason] = useState<number>(CURRENT_SEASON);
  const [rosterByFantasyTeamId, setRosterByFantasyTeamId] = useState<Record<string, string[]>>({});

  // A week is locked when its weeks row is locked (surfaced per matchup by get_league_schedule)
  const isWeekLocked = useCallback(
    (week: number) => schedule.some(m => m.week === week && m.week_locked),
    [schedule]
  );

  // Current week = first week after the latest finalized one
  const maxWeek = seasonMaxWeek(regularSeasonWeeks, playoffTeams, schedule.some(m => m.is_playoff));

  const currentWeek = useMemo(() => {
    const completedWeeks = schedule.filter(m => m.is_complete).map(m => m.week);
    return completedWeeks.length > 0 ? Math.min(maxWeek, Math.max(...completedWeeks) + 1) : 1;
  }, [schedule, maxWeek]);

  // Deep-link: keep selected week in sync with the matchup URL
  useEffect(() => {
    if (matchupWeek && matchupWeek >= 1 && matchupWeek <= maxWeek) {
      setSelectedWeek(matchupWeek);
      setHasManuallyNavigated(true);
    }
  }, [matchupWeek, maxWeek]);

  // Update selected week when data loads (only on initial load, not on manual navigation)
  useEffect(() => {
    if (isDataLoaded && !hasManuallyNavigated) {
      setSelectedWeek(currentWeek);
    }
  }, [isDataLoaded, currentWeek, hasManuallyNavigated]);

  // Load league data
  useEffect(() => {
    const loadLeagueData = async () => {
      if (!leagueId) return;

      try {
        setLoading(true);
        setError(null);

        const fullLeagueId = await MultiLeagueApi.resolveLeagueId(leagueId);

        const [teams, leagueSchedule, nflTeamsResult, details, leagueRosters] = await Promise.all([
          MultiLeagueApi.getLeagueFantasyTeams(fullLeagueId),
          MultiLeagueApi.getLeagueSchedule(fullLeagueId).catch(err => {
            console.error('Error loading schedule (might not be generated yet):', err);
            return [] as LeagueMatchup[];
          }),
          db.from('teams').select('uuid_id, name'),
          MultiLeagueApi.getLeagueDetails(fullLeagueId).catch(() => null),
          MultiLeagueApi.getLeagueRosters(fullLeagueId).catch(err => {
            console.error('Error loading league rosters:', err);
            return [];
          }),
        ]);
        if (details?.playoff_teams) setPlayoffTeams(details.playoff_teams);
        if (details?.regular_season_weeks) setRegularSeasonWeeks(details.regular_season_weeks);
        if (details?.season) setLeagueSeason(details.season);

        if (nflTeamsResult.error) throw new Error(nflTeamsResult.error.message);
        const nameByUuid: Record<string, string> = {};
        (nflTeamsResult.data || []).forEach((t: any) => {
          nameByUuid[t.uuid_id] = t.name;
        });

        // All lineups for the league's fantasy teams (RLS: members only)
        let lineupRows: LineupRow[] = [];
        if (teams.length > 0) {
          const { data, error: lineupError } = await db
            .from('fantasy_lineups')
            .select('fantasy_team_id, week, active_nfl_teams, is_locked')
            .in('fantasy_team_id', teams.map(t => t.id));
          if (lineupError) {
            console.error('Error loading lineups:', lineupError);
          } else {
            lineupRows = data || [];
          }
        }

        const rosterMap: Record<string, string[]> = {};
        leagueRosters.forEach(entry => {
          (rosterMap[entry.fantasy_team_id] ||= []).push(entry.nfl_team_name);
        });

        setFantasyTeams(teams);
        setSchedule(leagueSchedule);
        setLineups(lineupRows);
        setNflTeamNames(nameByUuid);
        setRosterByFantasyTeamId(rosterMap);
        setIsDataLoaded(true);
      } catch (err) {
        console.error('Error loading league data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load league data');
      } finally {
        setLoading(false);
      }
    };

    loadLeagueData();
  }, [leagueId]);

  // Load game stats for the selected week (cached in services/database)
  useEffect(() => {
    if (!isDataLoaded) return;
    let cancelled = false;
    getWeeklyQBPerformancesFromDb(selectedWeek, leagueSeason).then(stats => {
      if (!cancelled) setWeekStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, [isDataLoaded, selectedWeek, leagueSeason]);

  const teams = useMemo(() => fantasyTeams.map(t => t.team_name), [fantasyTeams]);

  const teamIdByName = useMemo(() => {
    const map: Record<string, string> = {};
    fantasyTeams.forEach(t => {
      map[t.team_name] = t.id;
    });
    return map;
  }, [fantasyTeams]);

  // Lineup NFL team names for a fantasy team + week
  const lineupNamesFor = useCallback(
    (fantasyTeamId: string, week: number): string[] => {
      const lineup = lineups.find(l => l.fantasy_team_id === fantasyTeamId && l.week === week);
      if (!lineup) return [];
      return lineup.active_nfl_teams.map(id => nflTeamNames[id]).filter(Boolean);
    },
    [lineups, nflTeamNames]
  );

  const rosterNamesFor = useCallback(
    (fantasyTeamId: string): string[] => rosterByFantasyTeamId[fantasyTeamId] ?? [],
    [rosterByFantasyTeamId]
  );

  // Matchups for the selected week, in the shape the cards expect
  const weekMatchups = useMemo(() => {
    return schedule
      .filter(m => m.week === selectedWeek)
      .map(m => ({
        team1: m.fantasy_team1_name,
        team2: m.fantasy_team2_name,
        week: m.week,
      }));
  }, [schedule, selectedWeek]);

  const matchupScores = useMatchupScores(schedule, selectedWeek, weekStats, lineupNamesFor, rosterNamesFor);

  // Season records + W/L/T chart data from finalized matchups
  const { teamRecords, teamWeekResults, teamWeekMatchupDetails } = useMemo(() => {
    const tallies: Record<string, { wins: number; losses: number; ties: number }> = {};
    const results: Record<string, string> = {};
    const details: Record<string, any> = {};

    teams.forEach(team => {
      tallies[team] = { wins: 0, losses: 0, ties: 0 };
    });

    schedule.forEach(m => {
      if (m.is_playoff || !m.is_complete || m.team1_score == null || m.team2_score == null) return;
      const s1 = Number(m.team1_score);
      const s2 = Number(m.team2_score);
      const team1QBs = lineupNamesFor(m.fantasy_team1_id, m.week);
      const team2QBs = lineupNamesFor(m.fantasy_team2_id, m.week);

      const sides = [
        {
          name: m.fantasy_team1_name,
          score: s1,
          oppName: m.fantasy_team2_name,
          oppScore: s2,
          qbs: team1QBs,
          oppQBs: team2QBs,
          fantasyTeamId: m.fantasy_team1_id,
          opponentFantasyTeamId: m.fantasy_team2_id,
        },
        {
          name: m.fantasy_team2_name,
          score: s2,
          oppName: m.fantasy_team1_name,
          oppScore: s1,
          qbs: team2QBs,
          oppQBs: team1QBs,
          fantasyTeamId: m.fantasy_team2_id,
          opponentFantasyTeamId: m.fantasy_team1_id,
        },
      ];

      sides.forEach(side => {
        const result = side.score === side.oppScore ? 'T' : side.score > side.oppScore ? 'W' : 'L';
        if (!tallies[side.name]) tallies[side.name] = { wins: 0, losses: 0, ties: 0 };
        if (result === 'W') tallies[side.name].wins++;
        else if (result === 'L') tallies[side.name].losses++;
        else tallies[side.name].ties++;

        const key = `${side.name}-${m.week}`;
        results[key] = result;
        details[key] = {
          opponent: side.oppName,
          teamScore: side.score,
          opponentScore: side.oppScore,
          teamQBs: side.qbs,
          opponentQBs: side.oppQBs,
          result,
          fantasyTeamId: side.fantasyTeamId,
          opponentFantasyTeamId: side.opponentFantasyTeamId,
        };
      });
    });

    const records: Record<string, string> = {};
    Object.entries(tallies).forEach(([team, t]) => {
      records[team] = `${t.wins}-${t.losses}${t.ties > 0 ? `-${t.ties}` : ''}`;
    });

    return { teamRecords: records, teamWeekResults: results, teamWeekMatchupDetails: details };
  }, [schedule, teams, lineupNamesFor]);

  const weeks = useMemo(() => Array.from({ length: regularSeasonWeeks }, (_, i) => i + 1), [regularSeasonWeeks]);

  // Modal data from URL params (works for click-through and cold deep-links)
  const selectedMatchup = useMemo(() => {
    if (!isMatchupRoute || !team1Param || !team2Param || !matchupWeek) return null;
    const team1 = decodeURIComponent(team1Param);
    const team2 = decodeURIComponent(team2Param);
    const key = matchupScoreKey(team1, team2, matchupWeek);
    const matchupData = matchupScores[key];
    if (!matchupData) return null;
    return {
      week: matchupWeek,
      team1,
      team2,
      team1Score: matchupData.team1Score,
      team2Score: matchupData.team2Score,
      team1Breakdown: matchupData.team1Breakdown,
      team2Breakdown: matchupData.team2Breakdown,
    };
  }, [isMatchupRoute, team1Param, team2Param, matchupWeek, matchupScores]);

  const openMatchupModal = useCallback((matchup: { team1: string; team2: string }, week: number) => {
    if (!leagueId) return;
    navigate(getMatchupUrl(leagueId, week, matchup.team1, matchup.team2));
  }, [leagueId, navigate]);

  const closeModal = useCallback(() => {
    if (!leagueId) return;
    navigate(getLeagueUrl(leagueId), { replace: true });
  }, [leagueId, navigate]);

  // Clicking a W/L/T cell jumps to that week's matchups
  const openWLTModal = useCallback((_teamName: string, week: number) => {
    setSelectedWeek(week);
    setHasManuallyNavigated(true);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">Loading league data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="bg-red-900/20 border border-red-700 rounded-lg p-6 max-w-md">
            <h3 className="text-red-400 font-medium mb-2">Error Loading League</h3>
            <p className="text-slate-300">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const handleWeekChange = (week: number) => {
    setSelectedWeek(week);
    setHasManuallyNavigated(true);
  };

  const handleGoToCurrentWeek = () => {
    setSelectedWeek(currentWeek);
    setHasManuallyNavigated(false);
  };

  return (
    <div className="space-y-8">
      {/* League header: name, tabs, draft callout (Phase 5.3) */}
      <LeagueHeader leagueId={leagueId!} active="home" />

      {/* Week Navigation */}
      <WeekNavigation
        selectedWeek={selectedWeek}
        currentWeek={currentWeek}
        onWeekChange={handleWeekChange}
        onGoToCurrentWeek={handleGoToCurrentWeek}
        maxWeek={maxWeek}
      />

      {/* Show loading state while data loads */}
      {!isDataLoaded && (
        <Panel className="text-center" size="md">
          <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
            <p className="text-slate-400">Loading league data...</p>
          </div>
        </Panel>
      )}

      {/* Matchups - Top row with 4 columns */}
      {isDataLoaded && (
        <div className="space-y-8">
        {weekMatchups.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
            {weekMatchups.map((matchup) => {
              const key = matchupScoreKey(matchup.team1, matchup.team2, matchup.week);
              const matchupData = matchupScores[key];

              return (
                <MatchupCard
                  key={key}
                  matchup={matchup}
                  matchupData={matchupData}
                  selectedWeek={selectedWeek}
                  leagueData={{ teams, matchups: weekMatchups, lineups, currentWeek }}
                  isWeekLocked={isWeekLocked}
                  openMatchupModal={openMatchupModal}
                />
              );
            })}
          </div>
        ) : (
          <Panel className="text-center text-slate-400" size="md">
                {schedule.length === 0
                  ? 'No schedule yet. The commissioner can generate it from League Admin once all 8 teams have joined, or it will be created when the draft starts.'
                  : selectedWeek > regularSeasonWeeks
                    ? 'No playoff games this week. Byes and teams that missed the playoffs have no matchup.'
                    : `No matchups scheduled for Week ${selectedWeek}`}
              </Panel>
        )}
        </div>
      )}

      {/* Bottom row - League Standings and W/L/T Chart side by side */}
      {isDataLoaded && (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-2">
        {/* League Standings - Left side (1/3 width) */}
        <StandingsTable leagueId={leagueId!} />

        {/* Season W/L/T Chart - Right side (2/3 width) */}
        <SeasonWLTChart
          leagueId={leagueId!}
          teams={teams}
          weeks={weeks}
          teamWeekResults={teamWeekResults}
          teamRecords={teamRecords}
          teamWeekMatchupDetails={teamWeekMatchupDetails}
          openWLTModal={openWLTModal}
          teamIdByName={teamIdByName}
        />
      </div>
      )}

      {/* Matchup Modal — driven by /week/:week/:team1/:team2 */}
      <MatchupModal
        isOpen={Boolean(selectedMatchup)}
        onClose={closeModal}
        matchupData={selectedMatchup}
      />
    </div>
  );
};

export default LeagueView;
