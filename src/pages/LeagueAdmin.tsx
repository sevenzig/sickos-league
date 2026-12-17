import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MultiLeagueApi, FantasyTeam, LeagueMatchup, LeagueJoinCodeInfo } from '../utils/multiLeagueApi';
import { seasonMaxWeek, playoffEndWeek, type PlayoffTeams, type RegularSeasonWeeks } from '../utils/season';
import { getLeagueUrl, getInviteUrl } from '../utils/urlUtils';
import TeamManagement from '../components/league/TeamManagement';
import CommissionerLineups from '../components/league/CommissionerLineups';
import DraftControls from '../components/league/DraftControls';
import DraftSettingsEditor from '../components/league/DraftSettingsEditor';
import MemberManagement from '../components/league/MemberManagement';
import { Panel, Button, Badge, Input, Select, Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui';
import { isArchivedSeason } from '../utils/isArchivedSeason';
import ArchivedSeasonBanner from '../components/league/ArchivedSeasonBanner';

const ADMIN_TABS = [
  'overview',
  'teams',
  'draft',
  'schedule',
  'lineups',
  'season',
  'invite',
  'groupme',
] as const;

type AdminTab = (typeof ADMIN_TABS)[number];

function isAdminTab(value: string | null): value is AdminTab {
  return ADMIN_TABS.includes(value as AdminTab);
}

function statusMessageTone(message: string | null): string {
  if (!message) return 'text-slate-400';
  const lower = message.toLowerCase();
  if (lower.includes('fail') || lower.includes('required')) return 'text-red-400';
  return 'text-green-400';
}

interface LeagueDetails {
  id: string;
  name: string;
  season: number;
  teams_started_per_week: number;
  draft_at?: string;
  created_at: string;
  user_role: 'owner' | 'manager';
  member_count: number;
  fantasy_teams_count: number;
  owner_user_id?: string;
  draft_status: 'pending' | 'in_progress' | 'complete';
  draft_mode: 'async' | 'live' | 'offline';
  draft_format: 'snake' | 'linear';
  draft_pick_seconds: number;
  draft_paused: boolean;
  playoff_teams: number;
  standings_tiebreaker: 'record_then_points' | 'points_then_record';
  regular_season_weeks?: number;
}

type ManualPair = { team1: string; team2: string };

function blankManualGrid(weeks = 7): ManualPair[][] {
  return Array.from({ length: weeks }, () =>
    Array.from({ length: 4 }, () => ({ team1: '', team2: '' }))
  );
}

function gridFromSchedule(rows: LeagueMatchup[], weeks = 7): ManualPair[][] {
  const grid = blankManualGrid(weeks);
  for (let week = 1; week <= weeks; week++) {
    const games = rows.filter(m => m.week === week && !m.is_playoff);
    games.slice(0, 4).forEach((game, i) => {
      grid[week - 1][i] = {
        team1: game.fantasy_team1_id,
        team2: game.fantasy_team2_id,
      };
    });
  }
  return grid;
}

const LeagueAdmin: React.FC = () => {
  const { leagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const adminTab: AdminTab = isAdminTab(tabParam) ? tabParam : 'overview';

  const setAdminTab = (tab: AdminTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'overview') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true }
    );
  };
  const [league, setLeague] = useState<LeagueDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generatingSchedule, setGeneratingSchedule] = useState(false);
  const [scheduleGenerated, setScheduleGenerated] = useState(false);
  const [deletingLeague, setDeletingLeague] = useState(false);
  const [joinCodeInfo, setJoinCodeInfo] = useState<LeagueJoinCodeInfo | null>(null);
  const [savingJoinCode, setSavingJoinCode] = useState(false);
  const [joinCodeMessage, setJoinCodeMessage] = useState<string | null>(null);
  const [copiedJoinLink, setCopiedJoinLink] = useState(false);
  const [playoffTeams, setPlayoffTeams] = useState<PlayoffTeams>(4);
  const [regularSeasonWeeks, setRegularSeasonWeeks] = useState<RegularSeasonWeeks>(14);
  const [tiebreaker, setTiebreaker] = useState<'record_then_points' | 'points_then_record'>('record_then_points');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [fantasyTeams, setFantasyTeams] = useState<FantasyTeam[]>([]);
  const [scheduleRows, setScheduleRows] = useState<LeagueMatchup[]>([]);
  const [manualGrid, setManualGrid] = useState<ManualPair[][]>(() => blankManualGrid(7));
  const [savingManual, setSavingManual] = useState(false);
  const [generatingPlayoffs, setGeneratingPlayoffs] = useState(false);
  const [groupmeEnabled, setGroupmeEnabled] = useState(false);
  const [groupmeGroupId, setGroupmeGroupId] = useState('');
  const [groupmeBotId, setGroupmeBotId] = useState('');
  const [groupmeBotName, setGroupmeBotName] = useState('');
  const [groupmeBotToken, setGroupmeBotToken] = useState('');
  const [groupmeHasToken, setGroupmeHasToken] = useState(false);
  const [savingGroupme, setSavingGroupme] = useState(false);
  const [testingGroupme, setTestingGroupme] = useState(false);
  const [broadcastingLineup, setBroadcastingLineup] = useState(false);
  const [broadcastingScores, setBroadcastingScores] = useState(false);
  const [groupmeScoreWeeks, setGroupmeScoreWeeks] = useState<number[]>([]);
  const [groupmeScoreWeek, setGroupmeScoreWeek] = useState<number | ''>('');
  const [groupmeMessage, setGroupmeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (leagueId) {
      loadLeagueData();
    }
  }, [leagueId]);

  const loadLeagueData = async () => {
    if (!leagueId) return;

    try {
      setLoading(true);
      const leagueDetails = await MultiLeagueApi.getLeagueDetails(leagueId);
      setLeague(leagueDetails);
      if (leagueDetails) {
        const size = leagueDetails.playoff_teams;
        setPlayoffTeams(size === 5 || size === 6 ? size : 4);
        const rs = leagueDetails.regular_season_weeks;
        setRegularSeasonWeeks(rs === 15 || rs === 16 ? rs : 14);
        setTiebreaker(
          leagueDetails.standings_tiebreaker === 'points_then_record'
            ? 'points_then_record'
            : 'record_then_points'
        );
      }

      // Redirect non-owners to the main league page
      if (leagueDetails && leagueDetails.user_role !== 'owner') {
        navigate(getLeagueUrl(leagueId));
        return;
      }

      try {
        const codeInfo = await MultiLeagueApi.getLeagueJoinCode(leagueId);
        setJoinCodeInfo(codeInfo);
      } catch {
        // join-code may fail on older DBs; ignore
      }

      try {
        const gm = await MultiLeagueApi.getLeagueGroupMeConfig(leagueId);
        setGroupmeEnabled(gm.enabled);
        setGroupmeGroupId(gm.group_id ?? '');
        setGroupmeBotId(gm.bot_id ?? '');
        setGroupmeBotName(gm.bot_name ?? '');
        setGroupmeHasToken(gm.has_token);
        if (gm.enabled) {
          try {
            const scoreWeeks = await MultiLeagueApi.getLeagueGroupMeScoreWeeks(leagueId);
            setGroupmeScoreWeeks(scoreWeeks);
            setGroupmeScoreWeek(scoreWeeks[0] ?? '');
          } catch {
            setGroupmeScoreWeeks([]);
            setGroupmeScoreWeek('');
          }
        } else {
          setGroupmeScoreWeeks([]);
          setGroupmeScoreWeek('');
        }
        setGroupmeBotToken('');
      } catch {
        // GroupMe RPC may be missing before migration; ignore
      }

      try {
        const [teams, rows] = await Promise.all([
          MultiLeagueApi.getLeagueFantasyTeams(leagueId),
          MultiLeagueApi.getLeagueSchedule(leagueId).catch(() => [] as LeagueMatchup[]),
        ]);
        setFantasyTeams(teams);
        setScheduleRows(rows);
        setManualGrid(gridFromSchedule(rows, 7));
      } catch {
        // Teams may not be readable yet; the schedule panel stays empty.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load league data');
    } finally {
      setLoading(false);
    }
  };

  const joinLinkAbsolute =
    joinCodeInfo?.code != null
      ? `${window.location.origin}${getInviteUrl(joinCodeInfo.code)}`
      : '';

  const copyJoinLink = () => {
    if (!joinLinkAbsolute) return;
    navigator.clipboard.writeText(joinLinkAbsolute).then(() => {
      setCopiedJoinLink(true);
      setTimeout(() => setCopiedJoinLink(false), 2000);
    });
  };

  const handleGenerateOrRotateJoinCode = async () => {
    if (!leagueId) return;
    const hadCode = Boolean(joinCodeInfo?.code);
    try {
      setSavingJoinCode(true);
      setJoinCodeMessage(null);
      const info = await MultiLeagueApi.generateJoinCode(leagueId);
      setJoinCodeInfo(info);
      setJoinCodeMessage(hadCode ? 'Join code rotated' : 'Join code generated');
    } catch (err) {
      setJoinCodeMessage(err instanceof Error ? err.message : 'Failed to update join code');
    } finally {
      setSavingJoinCode(false);
    }
  };

  const handleRevokeJoinCode = async () => {
    if (!leagueId) return;
    try {
      setSavingJoinCode(true);
      setJoinCodeMessage(null);
      await MultiLeagueApi.revokeJoinCode(leagueId);
      setJoinCodeInfo({ code: null, expires_at: null, status: 'none', invite_path: null });
      setJoinCodeMessage('Join code revoked');
    } catch (err) {
      setJoinCodeMessage(err instanceof Error ? err.message : 'Failed to revoke join code');
    } finally {
      setSavingJoinCode(false);
    }
  };

  const handleGenerateSchedule = async () => {
    if (!leagueId) return;

    try {
      setGeneratingSchedule(true);
      setError(null);

      await MultiLeagueApi.generateSchedule(leagueId);

      setScheduleGenerated(true);
      const rows = await MultiLeagueApi.getLeagueSchedule(leagueId).catch(() => [] as LeagueMatchup[]);
      setScheduleRows(rows);

      setTimeout(() => {
        setScheduleGenerated(false);
      }, 3000);

    } catch (err) {
      console.error('Schedule generation error:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate schedule');
    } finally {
      setGeneratingSchedule(false);
    }
  };

  const bracketLocked = scheduleRows.some(m => m.is_playoff);
  const finalWeek = playoffEndWeek(regularSeasonWeeks, playoffTeams);
  const lastRsWeek = scheduleRows.filter(m => m.week === regularSeasonWeeks && !m.is_playoff);
  const lastRsDone = lastRsWeek.length === 4 && lastRsWeek.every(m => m.is_complete && m.team1_score != null);
  const playoffRows = scheduleRows.filter(m => m.is_playoff);
  const latestPlayoffWeek = playoffRows.reduce((max, m) => Math.max(max, m.week), 0);
  const latestPlayoffDone = latestPlayoffWeek > 0 && playoffRows
    .filter(m => m.week === latestPlayoffWeek)
    .every(m => m.is_complete && m.team1_score != null);
  const championshipExists = scheduleRows.some(m => m.is_playoff && m.week === finalWeek);
  const canGeneratePlayoffs = lastRsDone && !championshipExists && (playoffRows.length === 0 || latestPlayoffDone);

  const handleRegularSeasonChange = (value: RegularSeasonWeeks) => {
    setRegularSeasonWeeks(value);
    if (value === 16 && playoffTeams !== 4) {
      setPlayoffTeams(4);
    }
  };

  const handleSaveSettings = async () => {
    if (!leagueId) return;
    try {
      setSavingSettings(true);
      setSettingsMessage(null);
      setError(null);
      await MultiLeagueApi.setLeagueSeasonSettings(leagueId, playoffTeams, tiebreaker, regularSeasonWeeks);
      setSettingsMessage('Season settings saved');
      await loadLeagueData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save season settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveGroupme = async () => {
    if (!leagueId) return;
    try {
      setSavingGroupme(true);
      setGroupmeMessage(null);
      setError(null);
      await MultiLeagueApi.saveLeagueGroupMeConfig(leagueId, {
        enabled: groupmeEnabled,
        group_id: groupmeGroupId.trim(),
        bot_id: groupmeBotId.trim(),
        bot_name: groupmeBotName.trim(),
        bot_token: groupmeBotToken.trim() ? groupmeBotToken.trim() : undefined,
      });
      setGroupmeBotToken('');
      const gm = await MultiLeagueApi.getLeagueGroupMeConfig(leagueId);
      setGroupmeHasToken(gm.has_token);
      setGroupmeMessage('GroupMe settings saved');
    } catch (err) {
      setGroupmeMessage(err instanceof Error ? err.message : 'Failed to save GroupMe settings');
    } finally {
      setSavingGroupme(false);
    }
  };

  const handleTestGroupme = async () => {
    if (!leagueId) return;
    try {
      setTestingGroupme(true);
      setGroupmeMessage(null);
      await MultiLeagueApi.testLeagueGroupMe(leagueId);
      setGroupmeMessage('Test message sent');
    } catch (err) {
      setGroupmeMessage(err instanceof Error ? err.message : 'GroupMe test failed');
    } finally {
      setTestingGroupme(false);
    }
  };

  const handleBroadcastLineupReminder = async () => {
    if (!leagueId) return;
    try {
      setBroadcastingLineup(true);
      setGroupmeMessage(null);
      await MultiLeagueApi.broadcastLeagueGroupMe(leagueId, 'lineup_reminder');
      setGroupmeMessage('Lineup reminder sent to GroupMe');
    } catch (err) {
      setGroupmeMessage(err instanceof Error ? err.message : 'Lineup reminder failed');
    } finally {
      setBroadcastingLineup(false);
    }
  };

  const handleBroadcastWeekScores = async () => {
    if (!leagueId || groupmeScoreWeek === '') return;
    try {
      setBroadcastingScores(true);
      setGroupmeMessage(null);
      await MultiLeagueApi.broadcastLeagueGroupMe(leagueId, 'week_scores', groupmeScoreWeek);
      setGroupmeMessage(`Week ${groupmeScoreWeek} scores sent to GroupMe`);
    } catch (err) {
      setGroupmeMessage(err instanceof Error ? err.message : 'Week scores send failed');
    } finally {
      setBroadcastingScores(false);
    }
  };

  const handleSaveManual = async () => {
    if (!leagueId) return;
    const matchups = manualGrid.flatMap((pairs, weekIndex) =>
      pairs.map(pair => ({
        week: weekIndex + 1,
        fantasy_team1_id: pair.team1,
        fantasy_team2_id: pair.team2,
      }))
    );
    try {
      setSavingManual(true);
      setError(null);
      await MultiLeagueApi.setLeagueSchedule(leagueId, matchups);
      setScheduleGenerated(true);
      const rows = await MultiLeagueApi.getLeagueSchedule(leagueId);
      setScheduleRows(rows);
      setManualGrid(gridFromSchedule(rows, 7));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule');
    } finally {
      setSavingManual(false);
    }
  };

  const handleGeneratePlayoffs = async () => {
    if (!leagueId) return;
    try {
      setGeneratingPlayoffs(true);
      setError(null);
      await MultiLeagueApi.generatePlayoffs(leagueId);
      const rows = await MultiLeagueApi.getLeagueSchedule(leagueId);
      setScheduleRows(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate playoffs');
    } finally {
      setGeneratingPlayoffs(false);
    }
  };

  const updatePair = (weekIndex: number, pairIndex: number, side: 'team1' | 'team2', value: string) => {
    setManualGrid(prev => prev.map((week, wi) => (
      wi !== weekIndex ? week : week.map((pair, pi) => (
        pi !== pairIndex ? pair : { ...pair, [side]: value }
      ))
    )));
  };

  const handleDeleteLeague = async () => {
    if (!leagueId || !league) return;

    const typed = window.prompt(
      `This permanently deletes "${league.name}" and all its data (teams, rosters, schedule, lineups). ` +
      `Type the league name to confirm:`
    );
    if (typed === null) return;
    if (typed.trim() !== league.name) {
      setError('League name did not match - deletion cancelled');
      return;
    }

    try {
      setDeletingLeague(true);
      setError(null);
      await MultiLeagueApi.deleteLeague(leagueId);
      navigate('/my-leagues');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete league');
      setDeletingLeague(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-slate-400">Loading admin panel...</p>
        </div>
      </div>
    );
  }

  if (error && !league) {
    return (
      <div className="flex items-center justify-center py-24">
        <Panel className="max-w-md w-full text-center">
          <h3 className="text-heading text-red-400 mb-2">Error Loading Admin Panel</h3>
          <p className="text-slate-300 mb-4">{error}</p>
          <Button asChild>
            <Link to="/my-leagues">Back to My Leagues</Link>
          </Button>
        </Panel>
      </div>
    );
  }

  if (!league) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <p className="text-slate-400 mb-4">League not found</p>
          <Button asChild variant="secondary">
            <Link to="/my-leagues">Back to My Leagues</Link>
          </Button>
        </div>
      </div>
    );
  }

  // Server enforces: exactly 8 teams. Async/live: pre-season Randomize (also
  // auto-generates on draft start). Offline: manual 7-week template only.
  // Number(): pg bigints can arrive as strings ("8" === 8 is false).
  const teamCount = Number(league.fantasy_teams_count);
  const isOffline = league.draft_mode === 'offline';
  const canSetSchedule = teamCount === 8;
  const archivedSeason = isArchivedSeason(league.season);
  const scheduleHint = isOffline
    ? null
    : teamCount !== 8
      ? 'Schedule generation requires 8 fantasy teams'
      : `Randomizes weeks 1–${regularSeasonWeeks}. If you skip this, the schedule is created when the draft starts.`;

  const draftStatusLabel =
    league.draft_status === 'complete'
      ? 'Complete'
      : league.draft_status === 'in_progress'
        ? 'In progress'
        : 'Pending';

  const draftModeLabel =
    league.draft_mode === 'live' ? 'Live' : league.draft_mode === 'offline' ? 'Offline' : 'Async';

  const joinStatusLabel =
    joinCodeInfo?.status === 'active'
      ? 'Active'
      : joinCodeInfo?.status === 'expired'
        ? 'Expired'
        : 'None';

  return (
    <div className="space-y-6">
      {archivedSeason && <ArchivedSeasonBanner />}

      <header>
        <p className="text-caption font-semibold uppercase tracking-widest text-blue-400 mb-2">
          Season {league.season}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-2">
          <h1 className="text-display sm:text-5xl font-bold tracking-tight text-white text-balance">
            {league.name}
          </h1>
          <Link
            to={getLeagueUrl(league.id)}
            className="text-slate-400 hover:text-white underline decoration-slate-600 underline-offset-4 text-label transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-md"
          >
            View league →
          </Link>
        </div>
        <p className="text-label text-slate-400 flex flex-wrap items-center gap-2">
          Commissioner
          <Badge variant="primary">Admin</Badge>
        </p>
      </header>

      {error && (
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-4" role="alert">
          <p className="text-red-400">{error}</p>
        </div>
      )}

      {scheduleGenerated && adminTab === 'schedule' && (
        <div className="bg-green-900/20 border border-green-700 rounded-lg p-4" role="status">
          <p className="text-green-400 font-medium">Schedule saved successfully.</p>
        </div>
      )}

      <Tabs
        value={adminTab}
        onValueChange={(value) => {
          if (isAdminTab(value)) setAdminTab(value);
        }}
      >
        <TabsList className="w-full max-w-full justify-start" aria-label="Commissioner sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="draft">Draft</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="lineups">Lineups</TabsTrigger>
          <TabsTrigger value="season">Season</TabsTrigger>
          <TabsTrigger value="invite">Invite</TabsTrigger>
          <TabsTrigger value="groupme">GroupMe</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <Panel padding="md">
            <h2 className="text-heading text-slate-50 mb-3">Overview</h2>
            <p className="text-label text-slate-400 mb-4">
              Quick commissioner readout. Open a tab below for details.
            </p>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-caption">
              <div className="rounded-lg border border-slate-700/50 bg-slate-900/40 px-3 py-2">
                <dt className="text-slate-500">Teams</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">
                  {league.fantasy_teams_count}/8
                </dd>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-slate-900/40 px-3 py-2">
                <dt className="text-slate-500">Draft</dt>
                <dd className="text-slate-100 font-semibold">
                  {draftStatusLabel} · {draftModeLabel}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-slate-900/40 px-3 py-2">
                <dt className="text-slate-500">Invite</dt>
                <dd className="text-slate-100 font-semibold">{joinStatusLabel}</dd>
              </div>
              <div className="rounded-lg border border-slate-700/50 bg-slate-900/40 px-3 py-2">
                <dt className="text-slate-500">Starters / week</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">
                  {league.teams_started_per_week}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setAdminTab('invite')}>
                Manage invite
              </Button>
              <Button type="button" variant="secondary" onClick={() => setAdminTab('draft')}>
                Open draft
              </Button>
              <Button type="button" variant="secondary" onClick={() => setAdminTab('schedule')}>
                Schedule
              </Button>
            </div>
          </Panel>

          <div className="bg-red-900/10 border border-red-700/50 rounded-panel p-6">
            <h2 className="text-heading text-red-400 mb-2">Danger zone</h2>
            <p className="text-label text-slate-400 mb-3">
              Permanently delete this league and all associated data.
            </p>
            <Button
              variant="destructive"
              onClick={handleDeleteLeague}
              disabled={deletingLeague}
            >
              {deletingLeague ? 'Deleting...' : 'Delete league'}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="teams" className="space-y-6">
          <h2 className="sr-only">Teams and members</h2>
          <TeamManagement
            leagueId={leagueId!}
            isOwner={true}
            maxTeams={8}
            ownerId={league.owner_user_id}
          />
          <MemberManagement
            leagueId={league.id}
            ownerUserId={league.owner_user_id}
            draftStatus={league.draft_status}
          />
        </TabsContent>

        <TabsContent value="draft" className="space-y-6">
          <h2 className="sr-only">Draft</h2>
          <DraftSettingsEditor
            leagueId={league.id}
            draftStatus={league.draft_status}
            draftMode={league.draft_mode || 'async'}
            draftFormat={league.draft_format || 'snake'}
            draftAt={league.draft_at}
            draftPickSeconds={league.draft_pick_seconds || 90}
            onSaved={loadLeagueData}
          />
          <DraftControls
            leagueId={league.id}
            draftStatus={league.draft_status}
            draftMode={league.draft_mode || 'async'}
            draftAt={league.draft_at}
            draftPaused={league.draft_paused}
            onDraftStarted={loadLeagueData}
          />
        </TabsContent>

        <TabsContent value="schedule" className="space-y-6">
          <Panel padding="md">
            <h2 className="text-heading text-slate-50 mb-2">Schedule</h2>
            {!isOffline && (
              <div className="mb-6 space-y-2">
                <Button
                  type="button"
                  onClick={handleGenerateSchedule}
                  disabled={!canSetSchedule || generatingSchedule || archivedSeason}
                  title={scheduleHint ?? undefined}
                >
                  {generatingSchedule && (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                  )}
                  {generatingSchedule ? 'Randomizing...' : 'Randomize schedule'}
                </Button>
                {scheduleHint && (
                  <p className={`text-caption ${teamCount !== 8 ? 'text-amber-400' : 'text-slate-400'}`}>
                    {scheduleHint}
                  </p>
                )}
              </div>
            )}
            {isOffline ? (
              <>
                <p className="text-label text-slate-400 mb-4">
                  Assign weeks 1–7 (four games each, every team once). Weeks 8–14 repeat the same pairings with home/away flipped
                  {regularSeasonWeeks >= 15 ? '; week 15 repeats week 1' : ''}
                  {regularSeasonWeeks >= 16 ? '; week 16 repeats week 2' : ''}
                  . Saving replaces weeks 1–{regularSeasonWeeks}, including weeks that already have scores.
                </p>
                {!canSetSchedule && (
                  <p className="text-caption text-amber-400 mb-4">
                    Manual schedule requires 8 fantasy teams
                  </p>
                )}
                <div className="space-y-4">
                  {manualGrid.map((pairs, weekIndex) => (
                    <div key={weekIndex} className="space-y-2">
                      <div className="text-label font-medium text-slate-300">Week {weekIndex + 1}</div>
                      {pairs.map((pair, pairIndex) => (
                        <div key={pairIndex} className="flex items-center gap-2">
                          <Select
                            value={pair.team1}
                            onChange={(e) => updatePair(weekIndex, pairIndex, 'team1', e.target.value)}
                            className="flex-1"
                            aria-label={`Week ${weekIndex + 1} game ${pairIndex + 1} home team`}
                          >
                            <option value="">Team</option>
                            {fantasyTeams.map(team => (
                              <option key={team.id} value={team.id}>{team.team_name}</option>
                            ))}
                          </Select>
                          <span className="text-caption text-slate-500 shrink-0">vs</span>
                          <Select
                            value={pair.team2}
                            onChange={(e) => updatePair(weekIndex, pairIndex, 'team2', e.target.value)}
                            className="flex-1"
                            aria-label={`Week ${weekIndex + 1} game ${pairIndex + 1} away team`}
                          >
                            <option value="">Team</option>
                            {fantasyTeams.map(team => (
                              <option key={team.id} value={team.id}>{team.team_name}</option>
                            ))}
                          </Select>
                        </div>
                      ))}
                    </div>
                  ))}
                  <Button type="button" onClick={handleSaveManual} disabled={savingManual || !canSetSchedule || archivedSeason}>
                    {savingManual ? 'Saving...' : 'Save schedule'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-label text-slate-400">
                Weeks 1–{regularSeasonWeeks}, four games each week. Randomize here, or let the schedule create when the draft starts. Locked after a week is finalized or a score is recorded.
              </p>
            )}
            {canGeneratePlayoffs && (
              <div className="mt-6 border-t border-slate-700/30 pt-4">
                <p className="text-label text-slate-400 mb-3">
                  Week {regularSeasonWeeks} is complete. Generate the next playoff round from the standings.
                </p>
                <Button type="button" onClick={handleGeneratePlayoffs} disabled={generatingPlayoffs || archivedSeason}>
                  {generatingPlayoffs ? 'Generating...' : 'Generate playoffs'}
                </Button>
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="lineups">
          <h2 className="sr-only">Weekly lineups</h2>
          <CommissionerLineups
            leagueId={league.id}
            startersPerWeek={league.teams_started_per_week}
            maxWeek={seasonMaxWeek(regularSeasonWeeks, playoffTeams, bracketLocked)}
          />
        </TabsContent>

        <TabsContent value="season">
          <Panel padding="md">
            <h2 className="text-heading text-slate-50 mb-4">Season rules</h2>
            <p className="text-label text-slate-400 mb-6">
              {league.teams_started_per_week} NFL teams started per manager each week (fixed at league creation).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label htmlFor="adminRegularSeasonWeeks" className="text-label font-medium text-slate-300">
                  Regular season ends
                </label>
                <Select
                  id="adminRegularSeasonWeeks"
                  value={regularSeasonWeeks}
                  disabled={bracketLocked}
                  onChange={(e) => handleRegularSeasonChange(Number(e.target.value) as RegularSeasonWeeks)}
                >
                  <option value={14}>Week 14</option>
                  <option value={15}>Week 15</option>
                  <option value={16}>Week 16</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="adminPlayoffTeams" className="text-label font-medium text-slate-300">
                  Playoff teams
                </label>
                <Select
                  id="adminPlayoffTeams"
                  value={playoffTeams}
                  disabled={bracketLocked}
                  onChange={(e) => setPlayoffTeams(Number(e.target.value) as PlayoffTeams)}
                >
                  <option value={4}>4 teams (ends week {playoffEndWeek(regularSeasonWeeks, 4)})</option>
                  {regularSeasonWeeks !== 16 && (
                    <>
                      <option value={5}>5 teams (ends week {playoffEndWeek(regularSeasonWeeks, 5)})</option>
                      <option value={6}>6 teams (ends week {playoffEndWeek(regularSeasonWeeks, 6)})</option>
                    </>
                  )}
                </Select>
                {regularSeasonWeeks === 16 && (
                  <p className="text-caption text-slate-500">
                    A 16-week regular season only supports a 4-team playoff (NFL ends at week 18).
                  </p>
                )}
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label htmlFor="adminTiebreaker" className="text-label font-medium text-slate-300">
                  Standings tiebreaker
                </label>
                <Select
                  id="adminTiebreaker"
                  value={tiebreaker}
                  disabled={bracketLocked}
                  onChange={(e) => setTiebreaker(e.target.value as 'record_then_points' | 'points_then_record')}
                >
                  <option value="record_then_points">Wins, then points</option>
                  <option value="points_then_record">Points, then wins</option>
                </Select>
              </div>
              <div className="md:col-span-2 flex flex-wrap items-center gap-4">
                <Button type="button" onClick={handleSaveSettings} disabled={savingSettings || bracketLocked || archivedSeason}>
                  {savingSettings ? 'Saving...' : 'Save season settings'}
                </Button>
                <p className="text-caption text-slate-500">
                  {bracketLocked
                    ? 'Locked once the playoff bracket exists.'
                    : 'Editable until the first playoff game is created.'}
                </p>
              </div>
              <p role="status" className={`md:col-span-2 text-caption min-h-[1.25rem] ${statusMessageTone(settingsMessage)}`}>
                {settingsMessage ?? ''}
              </p>
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="invite">
          <Panel padding="md">
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-heading text-slate-50">Invite</h2>
              <Badge
                variant={
                  joinCodeInfo?.status === 'active'
                    ? 'success'
                    : 'warning'
                }
              >
                {joinStatusLabel}
              </Badge>
            </div>
            <p className="text-label text-slate-400 mb-4">
              Share one invite link. Anyone with the link can join until you revoke it, the draft starts, or the league is full.
            </p>
            {joinCodeInfo?.code && (
              <>
                <div className="flex flex-col sm:flex-row gap-2 mb-3">
                  <label htmlFor="adminJoinLink" className="sr-only">Invite link</label>
                  <Input
                    id="adminJoinLink"
                    type="text"
                    value={joinLinkAbsolute}
                    readOnly
                    className="font-mono text-sm"
                  />
                  <Button type="button" variant="secondary" onClick={copyJoinLink}>
                    {copiedJoinLink ? 'Copied' : 'Copy link'}
                  </Button>
                </div>
                <p className="text-caption text-slate-500 mb-4 font-mono tracking-wider">
                  Code: {joinCodeInfo.code}
                  {joinCodeInfo.expires_at && (
                    <span className="text-slate-600 ml-2">
                      · expires {new Date(joinCodeInfo.expires_at).toLocaleDateString()}
                    </span>
                  )}
                </p>
              </>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                onClick={handleGenerateOrRotateJoinCode}
                disabled={savingJoinCode || archivedSeason}
              >
                {savingJoinCode
                  ? 'Saving...'
                  : joinCodeInfo?.code
                    ? 'Rotate'
                    : 'Generate'}
              </Button>
              {joinCodeInfo?.code && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleRevokeJoinCode}
                  disabled={savingJoinCode || archivedSeason}
                >
                  Revoke
                </Button>
              )}
            </div>
            <p role="status" className={`mt-3 text-caption min-h-[1.25rem] ${statusMessageTone(joinCodeMessage)}`}>
              {joinCodeMessage ?? ''}
            </p>
          </Panel>
        </TabsContent>

        <TabsContent value="groupme">
          <Panel padding="md">
            <h2 className="text-heading text-slate-100 mb-2">GroupMe</h2>
            <p className="text-label text-slate-400 mb-4">
              Post lineup reminders and weekly scores to your league chat. Create a GroupMe bot (callback URL
              {' '}
              <code className="text-slate-500 text-caption">/api/groupme/callback</code>
              ), then paste ids and token below.
            </p>
            <label className="flex items-center gap-2 text-body text-slate-300 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={groupmeEnabled}
                onChange={(e) => setGroupmeEnabled(e.target.checked)}
                disabled={archivedSeason}
              />
              Enable GroupMe for this league
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label htmlFor="adminGroupmeGroupId" className="text-label text-slate-400 block mb-1">Group id</label>
                <Input
                  id="adminGroupmeGroupId"
                  value={groupmeGroupId}
                  onChange={(e) => setGroupmeGroupId(e.target.value)}
                  disabled={archivedSeason}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="adminGroupmeBotId" className="text-label text-slate-400 block mb-1">Bot id</label>
                <Input
                  id="adminGroupmeBotId"
                  value={groupmeBotId}
                  onChange={(e) => setGroupmeBotId(e.target.value)}
                  disabled={archivedSeason}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="adminGroupmeBotName" className="text-label text-slate-400 block mb-1">
                  Bot name (for @mentions)
                </label>
                <Input
                  id="adminGroupmeBotName"
                  value={groupmeBotName}
                  onChange={(e) => setGroupmeBotName(e.target.value)}
                  disabled={archivedSeason}
                  placeholder="Exact name in GroupMe"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="adminGroupmeBotToken" className="text-label text-slate-400 block mb-1">
                  Bot access token {groupmeHasToken ? '(saved — leave blank to keep)' : ''}
                </label>
                <Input
                  id="adminGroupmeBotToken"
                  type="password"
                  value={groupmeBotToken}
                  onChange={(e) => setGroupmeBotToken(e.target.value)}
                  disabled={archivedSeason}
                  autoComplete="off"
                  className="font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={handleSaveGroupme} disabled={savingGroupme || archivedSeason}>
                {savingGroupme ? 'Saving...' : 'Save GroupMe'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleTestGroupme}
                disabled={testingGroupme || archivedSeason || !groupmeEnabled}
              >
                {testingGroupme ? 'Sending...' : 'Send test'}
              </Button>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-700/60">
              <h3 className="text-label text-slate-300 mb-1">Send to group</h3>
              <p className="text-caption text-slate-500 mb-3">
                Post league-wide messages now. Does not replace scheduled Wed/Sun reminders.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleBroadcastLineupReminder}
                  disabled={broadcastingLineup || archivedSeason || !groupmeEnabled}
                >
                  {broadcastingLineup ? 'Sending...' : 'Send lineup reminder'}
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="adminGroupmeScoreWeek" className="text-label text-slate-400 sr-only">
                    Week for scores
                  </label>
                  <select
                    id="adminGroupmeScoreWeek"
                    value={groupmeScoreWeek === '' ? '' : String(groupmeScoreWeek)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setGroupmeScoreWeek(v === '' ? '' : Number(v));
                    }}
                    disabled={archivedSeason || !groupmeEnabled || groupmeScoreWeeks.length === 0}
                    className="rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200"
                  >
                    {groupmeScoreWeeks.length === 0 ? (
                      <option value="">No scored weeks</option>
                    ) : (
                      groupmeScoreWeeks.map((w) => (
                        <option key={w} value={w}>
                          Week {w}
                        </option>
                      ))
                    )}
                  </select>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleBroadcastWeekScores}
                    disabled={
                      broadcastingScores ||
                      archivedSeason ||
                      !groupmeEnabled ||
                      groupmeScoreWeek === '' ||
                      groupmeScoreWeeks.length === 0
                    }
                  >
                    {broadcastingScores ? 'Sending...' : 'Send week scores'}
                  </Button>
                </div>
              </div>
            </div>
            <p role="status" className={`mt-3 text-caption min-h-[1.25rem] ${statusMessageTone(groupmeMessage)}`}>
              {groupmeMessage ?? ''}
            </p>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default LeagueAdmin;
