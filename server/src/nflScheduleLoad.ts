import { adminPool } from './db.js';
import {
  dbTeamNameToDisplayAbbr,
  ESPN_ABBR_TO_DB_NAME,
  fetchEspnNflWeek,
} from './nflEspn.js';
import { formatKickoffSlot, type NflScheduleGame } from './nflScheduleFormat.js';

export type NflScheduleSource = 'db' | 'espn' | 'empty';

export interface LoadNflScheduleResult {
  games: NflScheduleGame[];
  source: NflScheduleSource;
}

const ALL_NFL_DISPLAY_ABBRS: string[] = Object.values(ESPN_ABBR_TO_DB_NAME)
  .map((dbName) => dbTeamNameToDisplayAbbr(dbName))
  .sort((a, b) => a.localeCompare(b));

export async function loadNflScheduleGamesFromDb(week: number): Promise<NflScheduleGame[]> {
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

/** DB kickoffs first, then live ESPN for the given season year. */
export async function loadNflScheduleGames(
  week: number,
  seasonYear: number
): Promise<LoadNflScheduleResult> {
  const fromDb = await loadNflScheduleGamesFromDb(week);
  if (fromDb.length > 0) {
    return { games: fromDb, source: 'db' };
  }
  try {
    const fromEspn = await fetchEspnNflWeek(seasonYear, week);
    const games = fromEspn.map((g) => ({
      awayDbName: g.awayDbName,
      homeDbName: g.homeDbName,
      gameTime: new Date(g.game_time),
    }));
    if (games.length > 0) {
      return { games, source: 'espn' };
    }
  } catch (err) {
    console.error(
      '[nfl-schedule] ESPN fallback failed:',
      err instanceof Error ? err.message : err
    );
  }
  return { games: [], source: 'empty' };
}

export interface AdminNflWeekSchedulePayload {
  week: number;
  season: number;
  source: NflScheduleSource;
  games: Array<{ awayAbbr: string; homeAbbr: string; kickoffEt: string }>;
  teamsPlaying: string[];
  teamsNotPlaying: string[];
  statsImported: number;
}

export async function buildAdminNflWeekSchedule(
  week: number,
  season: number
): Promise<AdminNflWeekSchedulePayload> {
  const { games, source } = await loadNflScheduleGames(week, season);

  const gameRows = games.map((g) => ({
    awayAbbr: dbTeamNameToDisplayAbbr(g.awayDbName),
    homeAbbr: dbTeamNameToDisplayAbbr(g.homeDbName),
    kickoffEt: formatKickoffSlot(g.gameTime),
  }));

  const playingSet = new Set<string>();
  for (const g of gameRows) {
    playingSet.add(g.awayAbbr);
    playingSet.add(g.homeAbbr);
  }
  const teamsPlaying = [...playingSet].sort((a, b) => a.localeCompare(b));
  const teamsNotPlaying = ALL_NFL_DISPLAY_ABBRS.filter((abbr) => !playingSet.has(abbr));

  const { rows: countRows } = await adminPool.query(
    `SELECT COUNT(*)::int AS n FROM game_stats WHERE season = $1 AND week = $2`,
    [season, week]
  );
  const statsImported = countRows[0]?.n ?? 0;

  return {
    week,
    season,
    source,
    games: gameRows,
    teamsPlaying,
    teamsNotPlaying,
    statsImported,
  };
}