/**
 * ESPN → matchups.game_time kickoff sync (prod weekly ops).
 *
 * Boot: if no kickoffs exist, seed weeks 1–18; else ensure current week N..N+2.
 * Cron: Wed 21:00 America/New_York re-sync N..N+2 (flex window).
 *
 * Disable with NFL_KICKOFF_SYNC=0. Season year: NFL_SEASON_YEAR (default 2026).
 * Upsert reuses upsert_nfl_kickoff_times as the first platform admin user.
 */
import cron from 'node-cron';
import { adminPool, runAsUser } from './db.js';
import { fetchEspnCurrentNflWeek, fetchEspnNflWeek } from './nflEspn.js';

const SEASON_YEAR = Number(process.env.NFL_SEASON_YEAR || 2026);

interface EspnGame {
  team1: string;
  team2: string;
  game_time: string;
}

async function fetchEspnWeek(seasonYear: number, week: number): Promise<EspnGame[]> {
  const rows = await fetchEspnNflWeek(seasonYear, week);
  return rows.map((g) => ({
    team1: g.awayDbName,
    team2: g.homeDbName,
    game_time: g.game_time,
  }));
}

async function platformAdminId(): Promise<string | null> {
  const { rows } = await adminPool.query(
    `SELECT id::text AS id
     FROM auth.users
     WHERE is_platform_admin = true
     ORDER BY created_at ASC
     LIMIT 1`
  );
  return rows[0]?.id ?? null;
}

async function upsertWeek(adminId: string, week: number, games: EspnGame[]): Promise<number> {
  const written = await runAsUser(adminId, async (client) => {
    const { rows } = await client.query(
      `SELECT upsert_nfl_kickoff_times($1, $2::jsonb) AS n`,
      [week, JSON.stringify(games)]
    );
    return Number(rows[0]?.n ?? 0);
  });
  return written;
}

async function syncWeeks(weeks: number[]): Promise<void> {
  const adminId = await platformAdminId();
  if (!adminId) {
    console.error(
      '[nfl-kickoffs] no platform admin user — cannot upsert. Grant is_platform_admin then restart api.'
    );
    return;
  }

  for (const week of weeks) {
    try {
      const games = await fetchEspnWeek(SEASON_YEAR, week);
      if (games.length === 0) {
        console.warn(`[nfl-kickoffs] week ${week}: zero ESPN events — skip`);
        continue;
      }
      const n = await upsertWeek(adminId, week, games);
      console.log(
        `[nfl-kickoffs] week ${week}: upserted ${n} row(s) (${games.length} games, season ${SEASON_YEAR})`
      );
    } catch (err) {
      console.error(
        `[nfl-kickoffs] week ${week} failed:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

async function kickoffRowCount(): Promise<number> {
  const { rows } = await adminPool.query(
    `SELECT COUNT(*)::int AS n FROM matchups WHERE game_time IS NOT NULL`
  );
  return Number(rows[0]?.n ?? 0);
}

async function syncOnBoot(): Promise<void> {
  const existing = await kickoffRowCount();
  if (existing === 0) {
    console.log('[nfl-kickoffs] matchups empty — seeding weeks 1–18');
    await syncWeeks(Array.from({ length: 18 }, (_, i) => i + 1));
    return;
  }

  const current = await fetchEspnCurrentNflWeek(SEASON_YEAR);
  const weeks = [current, current + 1, current + 2].filter((w) => w >= 1 && w <= 18);
  console.log(`[nfl-kickoffs] boot re-sync weeks ${weeks.join(',')}`);
  await syncWeeks(weeks);
}

async function syncFlexWindow(): Promise<void> {
  const current = await fetchEspnCurrentNflWeek(SEASON_YEAR);
  const weeks = [current, current + 1, current + 2].filter((w) => w >= 1 && w <= 18);
  console.log(`[nfl-kickoffs] Wednesday flex sync weeks ${weeks.join(',')}`);
  await syncWeeks(weeks);
}

export function startNflKickoffSync(): void {
  if (process.env.NFL_KICKOFF_SYNC === '0') {
    console.log('[nfl-kickoffs] disabled (NFL_KICKOFF_SYNC=0)');
    return;
  }

  // Defer so listen() can succeed first; empty prod needs a full seed ASAP.
  setTimeout(() => {
    syncOnBoot().catch((err) =>
      console.error('[nfl-kickoffs] boot sync error:', err instanceof Error ? err.message : err)
    );
  }, 3_000);

  // Wednesday 21:00 America/New_York — ops N..N+2 flex window
  cron.schedule(
    '0 21 * * 3',
    () => {
      syncFlexWindow().catch((err) =>
        console.error('[nfl-kickoffs] cron error:', err instanceof Error ? err.message : err)
      );
    },
    { timezone: 'America/New_York' }
  );

  console.log(
    `[nfl-kickoffs] workers started (season ${SEASON_YEAR}; boot seed + Wed 21:00 America/New_York)`
  );
}