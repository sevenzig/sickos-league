import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MultiLeagueApi, FantasyTeam, RosterEntry, FantasyLineup, LeagueMatchup } from '../utils/multiLeagueApi';
import WeekNavigation from '../components/navigation/WeekNavigation';
import TeamLogo from '../components/TeamLogo';
import TeamIdentityEditor from '../components/league/TeamIdentityEditor';
import LeagueHeader from '../components/league/LeagueHeader';
import { Panel, Button } from '@/components/ui';
import { seasonMaxWeek } from '../utils/season';
import { getTeamAbbr } from '../utils/teamLogos';
import { isArchivedSeason } from '../utils/isArchivedSeason';
import ArchivedSeasonBanner from '../components/league/ArchivedSeasonBanner';
import { MIN_STARTS_PER_TEAM } from '../utils/minStarts';
import { DEFAULT_TIMEZONE, formatKickoff } from '../utils/formatKickoff';
import { getWeeklyQBPerformancesFromDb } from '../services/database';
import { computeBqblScore } from '../utils/scoring';

interface LeagueInfo {
  id: string;
  name: string;
  season: number;
  teams_started_per_week: number;
  playoff_teams?: number;
  regular_season_weeks?: number;
}

// Self-serve weekly lineup page (Phase 3.1): the caller's own rostered NFL
// teams, pick teams_started_per_week (or fewer when byes leave short eligible),
// save. Edits freeze at kickoff and week finalize. Opponent starters show once
// they have saved a lineup.
const LeagueLineups: React.FC = () => {
  const { leagueId } = useParams<{ leagueId: string }>();
  const { user } = useAuth();

  const [league, setLeague] = useState<LeagueInfo | null>(null);
  const [myTeam, setMyTeam] = useState<FantasyTeam | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [startCounts, setStartCounts] = useState<Record<string, number>>({});
  const [schedule, setSchedule] = useState<LeagueMatchup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedWeek, setSelectedWeek] = useState(1);
  const [currentWeek, setCurrentWeek] = useState(1);

  // Per-week state
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [weekLocked, setWeekLocked] = useState(false);
  const [opponentLineup, setOpponentLineup] = useState<FantasyLineup | null>(null);
  const [opponentName, setOpponentName] = useState<string | null>(null);
  // kickoffTimes: nfl_team_id -> ISO kickoff (playing only); byeTeams when week seeded
  const [kickoffTimes, setKickoffTimes] = useState<Record<string, string>>({});
  const [byeTeams, setByeTeams] = useState<Set<string>>(new Set());
  // True when get_nfl_week_team_status returned rows (week has seeded kickoffs)
  const [weekSeeded, setWeekSeeded] = useState(false);
  // opponentMeta: playing teams only — Option 5 @ / vs under the name
  const [opponentMeta, setOpponentMeta] = useState<
    Record<string, { opponentName: string; isHome: boolean }>
  >({});
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [groupmeLink, setGroupmeLink] = useState<{
    code: string
    hint: string
    expires_at: string
  } | null>(null);
  const [groupmeLinkLoading, setGroupmeLinkLoading] = useState(false);
  const [groupmeLinkError, setGroupmeLinkError] = useState<string | null>(null);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [weekStats, setWeekStats] = useState<any[]>([]);

  // Load profile timezone for kickoff labels (default America/New_York)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    MultiLeagueApi.getUserProfile()
      .then((profile) => {
        if (!cancelled && profile?.timezone) setTimezone(profile.timezone);
      })
      .catch(() => {
        /* keep default */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Initial load: league, my team, my roster, full schedule
  useEffect(() => {
    const load = async () => {
      if (!leagueId || !user) return;
      try {
        setLoading(true);
        setError(null);

        const details = await MultiLeagueApi.getLeagueDetails(leagueId);
        if (!details) throw new Error('League not found');
        setLeague(details);

        const teams = await MultiLeagueApi.getLeagueFantasyTeams(details.id);
        const mine = teams.find(t => t.manager_user_id === user.id) || null;
        setMyTeam(mine);

        if (mine) {
          const [rosterEntries, counts] = await Promise.all([
            MultiLeagueApi.getTeamRoster(mine.id),
            MultiLeagueApi.getFantasyTeamStartCounts(mine.id),
          ]);
          setRoster(rosterEntries);
          const map: Record<string, number> = {};
          counts.forEach(row => {
            map[row.nfl_team_id] = row.starts;
          });
          setStartCounts(map);
        }

        let leagueSchedule: LeagueMatchup[] = [];
        try {
          leagueSchedule = await MultiLeagueApi.getLeagueSchedule(details.id);
        } catch {
          // Schedule may not be generated yet; page still works for lineups
        }
        setSchedule(leagueSchedule);

        // Current week = earliest unlocked week in the schedule (fallback 1)
        const unlockedWeeks = leagueSchedule
          .filter(m => !m.week_locked)
          .map(m => m.week);
        const week = unlockedWeeks.length > 0 ? Math.min(...unlockedWeeks) : 1;
        setCurrentWeek(week);
        setSelectedWeek(week);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load league data');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [leagueId, user]);

  // Per-week load: my saved lineup, week lock, opponent, kickoff/bye status.
  // NFL status is independent so a fantasy-lineups RPC failure still paints @/vs.
  const loadWeek = useCallback(async (week: number) => {
    if (!league || !myTeam) return;
    setStatusMessage(null);

    const teamStatusPromise = MultiLeagueApi.getNflWeekTeamStatus(week).catch(() => []);

    let lineups: FantasyLineup[] = [];
    let weekStatusError: string | null = null;
    try {
      const [status, fantasyLineups] = await Promise.all([
        MultiLeagueApi.getWeekStatus(league.id, week),
        MultiLeagueApi.getFantasyLineups(league.id, week),
      ]);
      setWeekLocked(status?.is_locked ?? false);
      lineups = fantasyLineups;
      setError(null);
    } catch (err) {
      weekStatusError = err instanceof Error ? err.message : 'Failed to load week data';
      setError(weekStatusError);
    }

    const teamStatus = await teamStatusPromise;
    const koMap: Record<string, string> = {};
    const byes = new Set<string>();
    const oppMap: Record<string, { opponentName: string; isHome: boolean }> = {};
    teamStatus.forEach(row => {
      if (row.status === 'bye') {
        byes.add(row.nfl_team_id);
      } else if (row.game_time) {
        koMap[row.nfl_team_id] = row.game_time;
        if (row.opponent_name) {
          oppMap[row.nfl_team_id] = {
            opponentName: row.opponent_name,
            isHome: row.is_home === true,
          };
        }
      }
    });
    setKickoffTimes(koMap);
    setByeTeams(byes);
    setWeekSeeded(teamStatus.length > 0);
    setOpponentMeta(oppMap);

    if (weekStatusError) {
      setSelectedTeams([]);
      setOpponentName(null);
      setOpponentLineup(null);
      return;
    }

    const mine = lineups.find(l => l.fantasy_team_id === myTeam.id) || null;
    const saved = mine?.active_nfl_teams ?? [];
    // A stale bye in a saved lineup must not occupy the only starter slot.
    setSelectedTeams(teamStatus.length > 0 ? saved.filter(id => !byes.has(id)) : saved);

    const matchup = schedule.find(
      m => m.week === week &&
        (m.fantasy_team1_id === myTeam.id || m.fantasy_team2_id === myTeam.id)
    );
    if (matchup) {
      const oppId = matchup.fantasy_team1_id === myTeam.id
        ? matchup.fantasy_team2_id : matchup.fantasy_team1_id;
      const oppName = matchup.fantasy_team1_id === myTeam.id
        ? matchup.fantasy_team2_name : matchup.fantasy_team1_name;
      setOpponentName(oppName);
      setOpponentLineup(lineups.find(l => l.fantasy_team_id === oppId) || null);
    } else {
      setOpponentName(null);
      setOpponentLineup(null);
    }
  }, [league, myTeam, schedule]);

  useEffect(() => {
    loadWeek(selectedWeek);
  }, [selectedWeek, loadWeek]);

  useEffect(() => {
    if (!league) return;
    let cancelled = false;
    getWeeklyQBPerformancesFromDb(selectedWeek, league.season).then(stats => {
      if (!cancelled) setWeekStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, [league, selectedWeek]);

  const perfByTeamName = useMemo(() => {
    const map: Record<string, any> = {};
    weekStats.forEach(p => {
      map[p.team] = p;
    });
    return map;
  }, [weekStats]);

  const showRosterRoleLabels = weekSeeded || weekStats.length > 0;

  const weekScoreForTeam = (teamName: string): number | null => {
    const perf = perfByTeamName[teamName];
    if (!perf) return null;
    return computeBqblScore(perf).total;
  };

  const leagueStarters = league?.teams_started_per_week ?? 1;
  // When seeded, require only eligible (non-bye) roster teams up to the league default.
  const eligibleCount = weekSeeded
    ? roster.filter(r => !byeTeams.has(r.nfl_team_id)).length
    : roster.length;
  const startersNeeded = weekSeeded
    ? Math.min(leagueStarters, eligibleCount)
    : leagueStarters;
  const archivedSeason = league ? isArchivedSeason(league.season) : false;
  const rsWeeks = league?.regular_season_weeks ?? 14;
  const lockedRsWeekCount = new Set(
    schedule.filter(m => m.week >= 1 && m.week <= rsWeeks && m.week_locked).map(m => m.week)
  ).size;
  const remainingRsWeeks = Math.max(0, rsWeeks - lockedRsWeekCount);
  const hasGameThisWeek = schedule.length === 0 || !myTeam || schedule.some(
    m => m.week === selectedWeek && (m.fantasy_team1_id === myTeam.id || m.fantasy_team2_id === myTeam.id)
  );
  const canEdit = hasGameThisWeek && !weekLocked && !archivedSeason;
  const activeSelected = weekSeeded
    ? selectedTeams.filter(id => !byeTeams.has(id))
    : selectedTeams;
  const isComplete = activeSelected.length === startersNeeded;
  const byeReliefCopy =
    weekSeeded && startersNeeded < leagueStarters
      ? startersNeeded === 0
        ? 'All roster teams on bye — save an empty lineup'
        : `Only ${startersNeeded} team${startersNeeded === 1 ? '' : 's'} play this week — start all eligible`
      : null;

  const isBye = useCallback(
    (nflTeamId: string) => byeTeams.has(nflTeamId),
    [byeTeams]
  );

  // Returns true if this NFL team's game has already kicked off.
  const hasKickedOff = useCallback(
    (nflTeamId: string) => {
      const ko = kickoffTimes[nflTeamId];
      return ko ? new Date(ko) <= new Date() : false;
    },
    [kickoffTimes]
  );

  // Absolute kickoff in the user's profile timezone, e.g. "1 pm Sunday, Sept. 28".
  const kickoffLabel = useCallback(
    (nflTeamId: string): string | null => {
      const ko = kickoffTimes[nflTeamId];
      if (!ko) return null;
      return formatKickoff(ko, timezone);
    },
    [kickoffTimes, timezone]
  );

  const toggleTeam = (nflTeamId: string) => {
    if (!canEdit) return;
    if (hasKickedOff(nflTeamId)) return;
    setSelectedTeams(prev => {
      const base = weekSeeded ? prev.filter(id => !byeTeams.has(id)) : prev;
      if (base.includes(nflTeamId)) {
        return base.filter(id => id !== nflTeamId);
      }
      if (isBye(nflTeamId)) return base;
      if (base.length >= startersNeeded) return base;
      return [...base, nflTeamId];
    });
  };

  const saveLineup = async () => {
    if (!myTeam || !isComplete) return;
    try {
      setSaving(true);
      setError(null);
      const lineup = weekSeeded
        ? selectedTeams.filter(id => !byeTeams.has(id))
        : selectedTeams;
      await MultiLeagueApi.setFantasyLineup(myTeam.id, selectedWeek, lineup);
      setStatusMessage('Lineup saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lineup');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-slate-400">Loading lineups...</p>
        </div>
      </div>
    );
  }

  if (error && !league) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-6 max-w-md text-center">
          <h3 className="text-red-400 font-medium mb-2">Error Loading Lineups</h3>
          <p className="text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  if (!myTeam) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 max-w-md text-center">
          <h3 className="text-white font-medium mb-2">No Team Found</h3>
          <p className="text-slate-400">You don't manage a fantasy team in this league.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <LeagueHeader leagueId={leagueId!} active="lineups" />

      {archivedSeason && <ArchivedSeasonBanner />}

      <WeekNavigation
        selectedWeek={selectedWeek}
        currentWeek={currentWeek}
        onWeekChange={setSelectedWeek}
        onGoToCurrentWeek={() => setSelectedWeek(currentWeek)}
        maxWeek={seasonMaxWeek(league?.regular_season_weeks, league?.playoff_teams, schedule.some(m => m.is_playoff))}
      />

      {error && (
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-4">
          <p className="text-red-400">{error}</p>
        </div>
      )}

      {statusMessage && (
        <div className="bg-green-900/20 border border-green-700 rounded-lg p-4">
          <p className="text-green-400 font-medium">{statusMessage}</p>
        </div>
      )}

      {myTeam && !archivedSeason && (
        <Panel className="p-4 sm:p-5 border border-slate-700/40">
          <h2 className="text-heading text-slate-100 mb-1">GroupMe bot</h2>
          <p className="text-sm text-slate-400 mb-3">
            Link your chat account to ask for roster, matchup, and lineup updates by @mentioning the league bot.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={groupmeLinkLoading}
              onClick={async () => {
                if (!leagueId) return;
                try {
                  setGroupmeLinkLoading(true);
                  setGroupmeLinkError(null);
                  const res = await MultiLeagueApi.createGroupMeLinkCode(leagueId);
                  setGroupmeLink(res);
                } catch (err) {
                  setGroupmeLinkError(err instanceof Error ? err.message : 'Could not create link code');
                  setGroupmeLink(null);
                } finally {
                  setGroupmeLinkLoading(false);
                }
              }}
            >
              {groupmeLinkLoading ? 'Generating…' : 'Get link code'}
            </Button>
            {groupmeLink && (
              <p className="text-sm text-slate-200 font-mono">{groupmeLink.hint}</p>
            )}
          </div>
          {groupmeLinkError && <p className="text-sm text-red-400 mt-2">{groupmeLinkError}</p>}
        </Panel>
      )}

      {!hasGameThisWeek && (
        <Panel padding="md" className="text-center text-slate-400">
          No game this week. Only playoff teams with a matchup set a lineup.
        </Panel>
      )}

      {hasGameThisWeek && (
      <Panel padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <TeamIdentityEditor
              team={myTeam}
              onUpdated={changes => setMyTeam(prev => (prev ? { ...prev, ...changes } : prev))}
            />
            <p className="text-sm text-slate-400 mt-1">
              {startersNeeded === 0
                ? 'No eligible starters this week'
                : `Pick ${startersNeeded} of your ${roster.length} rostered teams to start`}
            </p>
            {byeReliefCopy && (
              <p className="text-sm text-amber-400/90 mt-1">{byeReliefCopy}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {weekLocked ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-success/15 text-success rounded-md border border-success/25 text-caption font-semibold">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
                  <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                </svg>
                Week locked
              </span>
            ) : (
              <span className={`text-caption px-2 py-1 rounded-md font-semibold tabular-nums border ${
                isComplete ? 'bg-success/15 text-success border-success/25' : 'bg-slate-500/15 text-slate-400 border-slate-600/40'
              }`}>
                {activeSelected.length}/{startersNeeded}
              </span>
            )}
            {canEdit && (
              <Button
                variant="primary"
                size="sm"
                onClick={saveLineup}
                disabled={!isComplete || saving || archivedSeason}
              >
                {saving ? 'Saving...' : 'Save Lineup'}
              </Button>
            )}
          </div>
        </div>

        {roster.length === 0 ? (
          <p className="text-slate-400 text-center py-8">
            Your roster is empty — teams are assigned during the draft.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {roster.map(entry => {
              const isSelected = selectedTeams.includes(entry.nfl_team_id);
              const kicked = hasKickedOff(entry.nfl_team_id);
              const onBye = isBye(entry.nfl_team_id);
              const startedSelected = isSelected && kicked;
              const label = onBye ? null : kickoffLabel(entry.nfl_team_id);
              const opp = opponentMeta[entry.nfl_team_id];
              const starts = startCounts[entry.nfl_team_id] ?? 0;
              const atRisk =
                starts < MIN_STARTS_PER_TEAM &&
                MIN_STARTS_PER_TEAM - starts > remainingRsWeeks;
              const weekPoints = weekScoreForTeam(entry.nfl_team_name);
              const weekScoreLabel = weekPoints != null ? `${weekPoints} pts` : '—';
              const canSelect =
                !isSelected &&
                activeSelected.length < startersNeeded &&
                !kicked &&
                !onBye;
              // Kicked: fully locked. Bye unselected: cannot select. Bye selected (stale): allow deselect.
              const isDisabled =
                !canEdit ||
                kicked ||
                (!isSelected && !canSelect);

              return (
                <button
                  key={entry.nfl_team_id}
                  onClick={() => toggleTeam(entry.nfl_team_id)}
                  disabled={isDisabled}
                  title={
                    kicked
                      ? 'Game has already kicked off — lineup locked for this team'
                      : onBye
                      ? 'Bye week — cannot start'
                      : undefined
                  }
                  className={`
                    relative aspect-square rounded-xl transition-all duration-200
                    flex flex-col items-center justify-center
                    p-2 sm:p-3 border
                    ${startedSelected
                      ? 'bg-blue-500/20 text-blue-400 border-blue-500/40 cursor-not-allowed'
                      : kicked
                      ? 'bg-slate-800/20 text-slate-500 border-slate-700/20 cursor-not-allowed opacity-60'
                      : onBye && isSelected
                      ? 'bg-orange-900/20 text-orange-400 border-orange-700/40 hover:bg-orange-900/30'
                      : onBye
                      ? 'bg-slate-800/30 text-slate-500 border-slate-700/30 cursor-not-allowed opacity-60'
                      : isSelected
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
                      : canEdit && canSelect
                      ? 'bg-slate-800/50 text-slate-200 border-slate-600/40 hover:bg-slate-700/60 hover:border-slate-500/50'
                      : 'bg-slate-800/20 text-slate-500 border-slate-700/20 cursor-not-allowed opacity-60'
                    }
                  `}
                >
                  <div className="flex-shrink-0 mb-1">
                    <TeamLogo teamName={entry.nfl_team_name} className="w-10 h-10 sm:w-12 sm:h-12" />
                  </div>
                  <div className="h-6 sm:h-7 flex items-center justify-center overflow-hidden">
                    <span className="text-xs sm:text-sm font-semibold text-center leading-tight truncate px-1">
                      {entry.nfl_team_name}
                    </span>
                  </div>
                  {onBye && (
                    <div className="mt-1 text-caption font-medium text-slate-400 text-center leading-none">
                      (bye week)
                    </div>
                  )}
                  {!onBye && opp && (
                    <div className="mt-1 text-caption font-semibold text-center leading-none">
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
                    </div>
                  )}
                  {label && (
                    <div className="mt-1 text-caption font-medium text-center leading-tight text-amber-400 px-0.5">
                      {label}
                    </div>
                  )}
                  <div
                    className={`mt-1 text-caption tabular-nums font-semibold text-center leading-none ${
                      atRisk ? 'text-amber-400' : 'text-slate-500'
                    }`}
                  >
                    {starts}/{MIN_STARTS_PER_TEAM}
                  </div>
                  {showRosterRoleLabels && !onBye && (
                    <div
                      className={`mt-1 text-caption font-semibold uppercase tracking-wide text-center leading-none ${
                        isSelected ? 'text-emerald-400/90' : 'text-slate-500'
                      }`}
                    >
                      {isSelected ? 'Started' : 'Benched'}
                    </div>
                  )}
                  <div
                    className={`mt-1 text-xs sm:text-sm tabular-nums font-bold text-center leading-none ${
                      weekPoints != null ? 'text-slate-100' : 'text-slate-600'
                    }`}
                  >
                    {weekScoreLabel}
                  </div>
                  {isSelected && !kicked && !onBye && (
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2">
                      <div className="bg-emerald-500 rounded-full p-0.5 sm:p-1">
                        <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  )}
                  {startedSelected && (
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2">
                      <div className="bg-blue-600 rounded-full p-0.5 sm:p-1">
                        <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  )}
                  {kicked && !isSelected && (
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2">
                      <div className="bg-slate-600 rounded-full p-0.5 sm:p-1 shadow-lg">
                        <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  )}
                  {onBye && isSelected && (
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2">
                      <div className="bg-orange-600/80 rounded-full p-0.5 sm:p-1 shadow-lg">
                        <svg className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Panel>
      )}

      {/* Opponent card */}
      {opponentName && (
        <Panel className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-50">
              Week {selectedWeek} Opponent: <span className="text-blue-400">{opponentName}</span>
            </h3>
          </div>
          {opponentLineup && opponentLineup.active_nfl_team_names.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {opponentLineup.active_nfl_team_names.map(name => (
                <div key={name} className="flex items-center gap-2 px-3 py-2 bg-slate-800/50 border border-slate-600/40 rounded-lg">
                  <TeamLogo teamName={name} size="sm" />
                  <span className="text-sm font-medium text-slate-200">{name}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 text-sm">
              {weekLocked
                ? 'Opponent has no lineup for this week.'
                : 'Opponent has not set a lineup for this week yet.'}
            </p>
          )}
        </Panel>
      )}
    </div>
  );
};

export default LeagueLineups;
