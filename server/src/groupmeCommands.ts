import { adminPool } from './db.js';

import { fetchEspnNflWeek } from './nflEspn.js';
import {
  formatNflScheduleReply,
  parseNflWeek,
  type NflScheduleGame,
} from './nflScheduleFormat.js';
import { buildPublicLeagueUrl } from './publicAppUrl.js';
import { parseTeamTokens, resolveTeamInput } from './groupmeTeamResolver.js';

const NFL_SEASON_YEAR = Number(process.env.NFL_SEASON_YEAR || 2026);

export interface LeagueGroupContext {
  league_id: string;
  league_name: string;
  group_id: string;
  bot_name: string;
}

export async function resolveLeagueByGroupId(groupId: string): Promise<LeagueGroupContext | null> {
  const { rows } = await adminPool.query(
    `SELECT c.league_id, l.name AS league_name, c.group_id, c.bot_name
     FROM league_groupme_config c
     JOIN leagues l ON l.id = c.league_id
     WHERE c.enabled = TRUE
       AND c.group_id = $1
       AND _groupme_config_ready(c.league_id)`,
    [groupId]
  );
  const row = rows[0] as LeagueGroupContext | undefined;
  if (!row?.league_id) return null;
  return row;
}

export async function getLinkForSender(
  groupId: string,
  senderId: string
): Promise<{ user_id: string; fantasy_team_id: string; league_id: string } | null> {
  const { rows } = await adminPool.query(
    `SELECT user_id, fantasy_team_id, league_id
     FROM groupme_user_links
     WHERE group_id = $1 AND sender_id = $2`,
    [groupId, senderId]
  );
  return (rows[0] as { user_id: string; fantasy_team_id: string; league_id: string }) ?? null;
}

export async function consumeLinkCode(params: {
  leagueId: string;
  groupId: string;
  senderId: string;
  code: string;
}): Promise<{ ok: true; teamName: string } | { ok: false; error: string }> {
  const normalized = params.code.trim().toUpperCase();
  if (!normalized) return { ok: false, error: 'Missing link code.' };

  const client = await adminPool.connect();
  try {
    await client.query('BEGIN');
    const { rows: codeRows } = await client.query(
      `SELECT id, league_id, user_id, expires_at, used_at
       FROM groupme_link_codes
       WHERE UPPER(code) = $1
       FOR UPDATE`,
      [normalized]
    );
    const codeRow = codeRows[0] as
      | { id: string; league_id: string; user_id: string; expires_at: Date; used_at: Date | null }
      | undefined;
    if (!codeRow || codeRow.used_at) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Invalid or used link code.' };
    }
    if (codeRow.league_id !== params.leagueId) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Code is for a different league.' };
    }
    if (new Date(codeRow.expires_at) < new Date()) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Link code expired — generate a new one in the app.' };
    }

    const { rows: teamRows } = await client.query(
      `SELECT id, team_name FROM fantasy_teams
       WHERE league_id = $1 AND manager_user_id = $2
       LIMIT 2`,
      [params.leagueId, codeRow.user_id]
    );
    if (teamRows.length !== 1) {
      await client.query('ROLLBACK');
      return { ok: false, error: 'Account must manage exactly one team in this league.' };
    }
    const team = teamRows[0] as { id: string; team_name: string };

    await client.query(`UPDATE groupme_link_codes SET used_at = NOW() WHERE id = $1`, [codeRow.id]);
    await client.query(
      `INSERT INTO groupme_user_links (group_id, sender_id, league_id, user_id, fantasy_team_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (group_id, sender_id) DO UPDATE SET
         league_id = EXCLUDED.league_id,
         user_id = EXCLUDED.user_id,
         fantasy_team_id = EXCLUDED.fantasy_team_id,
         linked_at = NOW()`,
      [params.groupId, params.senderId, params.leagueId, codeRow.user_id, team.id]
    );
    await client.query('COMMIT');
    return { ok: true, teamName: team.team_name };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function currentOpenWeek(leagueId: string): Promise<number> {
  const { rows } = await adminPool.query(
    `SELECT COALESCE(MIN(w.week_number), 1) AS week
     FROM weeks w
     WHERE w.league_id = $1 AND NOT w.is_locked`,
    [leagueId]
  );
  return Number(rows[0]?.week ?? 1);
}

async function latestScoredWeek(leagueId: string): Promise<number | null> {
  const { rows } = await adminPool.query(
    `SELECT MAX(lm.week) AS week
     FROM league_matchups lm
     WHERE lm.league_id = $1
       AND lm.is_complete
       AND lm.team1_score IS NOT NULL
       AND lm.team2_score IS NOT NULL`,
    [leagueId]
  );
  const w = rows[0]?.week;
  return w == null ? null : Number(w);
}

export async function buildHelpText(leagueId: string): Promise<string> {
  return (
    `Commands (mention me):\n` +
    `link <code> — connect your team (get code in app)\n` +
    `start <team> <team> — set your 2 starters (e.g. start eagles chiefs)\n` +
    `unlink · roster · matchup · lineup · scores · standings · nfl · help\n` +
    buildPublicLeagueUrl(leagueId, 'lineups')
  );
}

export async function buildRosterReply(fantasyTeamId: string, leagueId: string): Promise<string> {
  const openWeek = await currentOpenWeek(leagueId);
  const { rows: roster } = await adminPool.query(
    `SELECT t.name AS abbr
     FROM fantasy_team_rosters ftr
     JOIN teams t ON t.uuid_id = ftr.nfl_team_id
     WHERE ftr.fantasy_team_id = $1
     ORDER BY t.name`,
    [fantasyTeamId]
  );
  const { rows: startRows } = await adminPool.query(
    `WITH counts AS (
       SELECT t.name AS abbr, COUNT(*)::int AS cnt
       FROM fantasy_lineups fl
       JOIN weeks w ON w.league_id = $2 AND w.week_number = fl.week AND w.is_locked
       CROSS JOIN LATERAL unnest(fl.active_nfl_teams) AS starter(nfl_id)
       JOIN teams t ON t.uuid_id = starter.nfl_id
       WHERE fl.fantasy_team_id = $1
       GROUP BY t.name
     )
     SELECT abbr, cnt FROM counts ORDER BY cnt DESC, abbr`,
    [fantasyTeamId, leagueId]
  );
  const startMap = new Map(startRows.map((r: { abbr: string; cnt: number }) => [r.abbr, r.cnt]));
  const rosterLines = roster.map((r: { abbr: string }) => {
    const cnt = startMap.get(r.abbr) ?? 0;
    return `${r.abbr} (starts×${cnt})`;
  });

  const { rows: lineupRow } = await adminPool.query(
    `SELECT active_nfl_teams FROM fantasy_lineups WHERE fantasy_team_id = $1 AND week = $2`,
    [fantasyTeamId, openWeek]
  );
  let startersNote = 'Lineup: not saved this week';
  if (lineupRow[0]) {
    const ids = (lineupRow[0] as { active_nfl_teams: string[] }).active_nfl_teams ?? [];
    const { rows: abbrs } = await adminPool.query(
      `SELECT name FROM teams WHERE uuid_id = ANY($1::uuid[]) ORDER BY name`,
      [ids]
    );
    const names = abbrs.map((a: { name: string }) => a.name).join(', ');
    startersNote = `Week ${openWeek} starters: ${names || '(empty)'}`;
  }

  return `Your roster:\n${rosterLines.join('\n')}\n${startersNote}`;
}

function parseMatchupWeek(args: string[], openWeek: number): number | 'invalid' {
  if (args.length === 0) return openWeek;
  const a0 = args[0].toLowerCase();
  const a1 = args[1]?.toLowerCase();
  // "last" or "last week"
  if (a0 === 'last') return openWeek - 1;
  // "week N"
  if (a0 === 'week' && a1 !== undefined) {
    const n = parseInt(a1, 10);
    return Number.isFinite(n) ? n : 'invalid';
  }
  // bare integer "3"
  const n = parseInt(a0, 10);
  if (Number.isFinite(n) && String(n) === a0) return n;
  return 'invalid';
}

export async function buildMatchupReply(
  fantasyTeamId: string,
  leagueId: string,
  rawArgs: string[] = []
): Promise<string> {
  const openWeek = await currentOpenWeek(leagueId);
  if (!openWeek) return 'No active week found.';

  const week = parseMatchupWeek(rawArgs, openWeek);
  if (week === 'invalid') return 'Usage: matchup [week N | last week]';

  const { rows } = await adminPool.query(
    `SELECT lm.week,
            ft1.team_name AS t1, ft2.team_name AS t2,
            lm.team1_score AS s1, lm.team2_score AS s2,
            lm.is_complete,
            lm.fantasy_team1_id, lm.fantasy_team2_id
     FROM league_matchups lm
     JOIN fantasy_teams ft1 ON ft1.id = lm.fantasy_team1_id
     JOIN fantasy_teams ft2 ON ft2.id = lm.fantasy_team2_id
     WHERE lm.league_id = $1
       AND lm.week = $2
       AND (lm.fantasy_team1_id = $3 OR lm.fantasy_team2_id = $3)`,
    [leagueId, week, fantasyTeamId]
  );

  const m = rows[0] as
    | {
        week: number;
        t1: string;
        t2: string;
        s1: string | null;
        s2: string | null;
        is_complete: boolean;
        fantasy_team1_id: string;
      }
    | undefined;

  if (!m) return `No matchup for week ${week}.`;

  const youFirst = m.fantasy_team1_id === fantasyTeamId;
  const you = youFirst ? m.t1 : m.t2;
  const opp = youFirst ? m.t2 : m.t1;
  const ys = youFirst ? m.s1 : m.s2;
  const os = youFirst ? m.s2 : m.s1;

  if (m.is_complete && ys != null && os != null) {
    return `Week ${m.week} — ${you} ${ys} vs ${opp} ${os}`;
  }
  return `Week ${m.week} — ${you} vs ${opp} (in progress)`;
}

export async function buildLineupReply(fantasyTeamId: string, leagueId: string): Promise<string> {
  const week = await currentOpenWeek(leagueId);
  const { rows } = await adminPool.query(
    `SELECT fl.active_nfl_teams
     FROM fantasy_lineups fl
     WHERE fl.fantasy_team_id = $1 AND fl.week = $2`,
    [fantasyTeamId, week]
  );
  if (!rows[0]) {
    return `Week ${week}: lineup not saved.\n${buildPublicLeagueUrl(leagueId, 'lineups')}`;
  }
  const ids = (rows[0] as { active_nfl_teams: string[] }).active_nfl_teams ?? [];
  const { rows: starters } = await adminPool.query(
    `SELECT t.name AS abbr,
            m.game_time
     FROM unnest($1::uuid[]) WITH ORDINALITY AS s(nfl_id, ord)
     JOIN teams t ON t.uuid_id = s.nfl_id
     LEFT JOIN matchups m ON m.week = $2 AND (m.team1_id = t.id OR m.team2_id = t.id)
     ORDER BY s.ord`,
    [ids, week]
  );
  const lines = starters.map((r: { abbr: string; game_time: Date | null }) => {
    const gt = r.game_time
      ? new Date(r.game_time).toLocaleString('en-US', {
          timeZone: 'America/New_York',
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
          timeZoneName: 'short',
        })
      : 'kickoff TBD';
    return `${r.abbr} — ${gt}`;
  });
  return `Week ${week} starters:\n${lines.join('\n') || '(empty)'}`;
}

export async function buildScoresReply(leagueId: string, weekArg?: string): Promise<string> {
  let week: number;
  if (weekArg && /^\d+$/.test(weekArg)) {
    week = Number(weekArg);
  } else {
    const latest = await latestScoredWeek(leagueId);
    week = latest ?? (await currentOpenWeek(leagueId));
  }

  const { rows } = await adminPool.query(
    `SELECT ft1.team_name AS t1, ft2.team_name AS t2, lm.team1_score AS s1, lm.team2_score AS s2, lm.is_complete
     FROM league_matchups lm
     JOIN fantasy_teams ft1 ON ft1.id = lm.fantasy_team1_id
     JOIN fantasy_teams ft2 ON ft2.id = lm.fantasy_team2_id
     WHERE lm.league_id = $1 AND lm.week = $2
     ORDER BY ft1.team_name`,
    [leagueId, week]
  );
  if (rows.length === 0) {
    return `Week ${week}: no matchups scheduled.`;
  }
  const allScored = rows.every((r: { is_complete: boolean }) => r.is_complete);
  const header = allScored ? `Week ${week} scores` : `Week ${week} — scores pending`;
  const lines = rows.map(
    (r: { t1: string; t2: string; s1: string | null; s2: string | null; is_complete: boolean }) => {
      if (r.is_complete && r.s1 != null && r.s2 != null) {
        return `${r.t1} ${r.s1} — ${r.s2} ${r.t2}`;
      }
      return `${r.t1} vs ${r.t2}`;
    }
  );
  return [header, ...lines].join('\n');
}

export async function setLineupReply(
  fantasyTeamId: string,
  userId: string,
  leagueId: string,
  rawTeams: string[]
): Promise<string> {
  const openWeek = await currentOpenWeek(leagueId);

  const teams = parseTeamTokens(rawTeams);

  if (teams.length === 0) {
    return `Send: start <team> <team> (e.g. start eagles chiefs)`;
  }

  const resolved: string[] = [];
  for (const raw of teams) {
    const result = resolveTeamInput(raw);
    if (result.kind === 'unknown') {
      return `Unknown team "${raw}". Use name, city, or abbreviation (e.g. eagles, philadelphia, PHI).`;
    }
    if (result.kind === 'ambiguous') {
      return `"${raw}" is ambiguous — specify: ${result.options.join(' or ')}.`;
    }
    resolved.push(result.name);
  }

  if (new Set(resolved).size !== resolved.length) {
    return `Duplicate teams in lineup.`;
  }

  const { rows: teamRows } = await adminPool.query(
    `SELECT name, uuid_id FROM teams WHERE name = ANY($1::text[]) AND is_nfl`,
    [resolved]
  );

  if (teamRows.length !== resolved.length) {
    const found = new Set((teamRows as { name: string }[]).map((r) => r.name));
    const missing = resolved.filter((n) => !found.has(n));
    return `Team not found in DB: ${missing.join(', ')}.`;
  }

  const uuids = resolved.map((name) => {
    const row = (teamRows as { name: string; uuid_id: string }[]).find((r) => r.name === name);
    return row!.uuid_id;
  });

  try {
    await adminPool.query(`SELECT set_fantasy_lineup_admin($1, $2, $3, $4::uuid[])`, [
      userId,
      fantasyTeamId,
      openWeek,
      uuids,
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // DB RAISE EXCEPTION messages are user-facing by design; pass them through.
    // Any other error (connection, driver, unexpected constraint) is scrubbed.
    if (/^(Cannot|Must|Lineup|Not authorized|Fantasy team|Week \d|Authentication)/i.test(msg)) {
      return msg;
    }
    return 'Could not save lineup — try again.';
  }

  return `Week ${openWeek} starters set: ${resolved.join(', ')}.`;
}

async function loadNflScheduleGamesFromDb(week: number): Promise<NflScheduleGame[]> {
  const { rows } = await adminPool.query(
    `SELECT t1.name AS away_name, t2.name AS home_name, m.game_time
     FROM matchups m
     JOIN teams t1 ON t1.id = m.team1_id
     JOIN teams t2 ON t2.id = m.team2_id
     WHERE m.week = $1 AND m.game_time IS NOT NULL
     ORDER BY m.game_time ASC`,
    [week]
  );
  return rows.map((r: { away_name: string; home_name: string; game_time: Date }) => ({
    awayDbName: r.away_name,
    homeDbName: r.home_name,
    gameTime: new Date(r.game_time),
  }));
}

async function loadNflScheduleGames(week: number): Promise<NflScheduleGame[]> {
  const fromDb = await loadNflScheduleGamesFromDb(week);
  if (fromDb.length > 0) return fromDb;
  try {
    const fromEspn = await fetchEspnNflWeek(NFL_SEASON_YEAR, week);
    return fromEspn.map((g) => ({
      awayDbName: g.awayDbName,
      homeDbName: g.homeDbName,
      gameTime: new Date(g.game_time),
    }));
  } catch (err) {
    console.error('[groupme] nfl schedule ESPN fallback failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function buildNflScheduleReply(leagueId: string, rawArgs: string[] = []): Promise<string> {
  const openWeek = await currentOpenWeek(leagueId);
  const week = parseNflWeek(rawArgs, openWeek);
  if (week === 'invalid') return 'Usage: nfl [week N]';

  const games = await loadNflScheduleGames(week);
  return formatNflScheduleReply(week, games);
}

export async function buildStandingsReply(leagueId: string): Promise<string> {
  const { rows } = await adminPool.query(
    `SELECT team_name, wins, losses, ties, rank
     FROM v_league_standings
     WHERE league_id = $1
     ORDER BY rank NULLS LAST, team_name`,
    [leagueId]
  );
  if (rows.length === 0) return 'No standings yet.';
  const lines = rows.map(
    (r: { team_name: string; wins: number; losses: number; ties: number; rank: number }) =>
      `${r.rank ?? '-'}. ${r.team_name} ${r.wins}-${r.losses}-${r.ties}`
  );
  let text = `Standings:\n${lines.join('\n')}`;
  if (text.length > 3500) {
    text = `${text.slice(0, 3480)}\n… see app: ${buildPublicLeagueUrl(leagueId, 'standings')}`;
  }
  return text;
}