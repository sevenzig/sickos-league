import { adminPool } from './db.js';

/** Resolve full UUID from UUID string or 8-char prefix (same rules as league join routes). */
export async function resolveLeagueUuid(leagueIdParam: string): Promise<string | null> {
  const id = leagueIdParam.trim();
  if (!id) return null;

  if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) {
    const { rows } = await adminPool.query(`SELECT id::text FROM leagues WHERE id = $1`, [id]);
    return rows[0]?.id ?? null;
  }

  if (/^[a-zA-Z0-9]{8}$/.test(id)) {
    const { rows } = await adminPool.query(
      `SELECT id::text FROM leagues WHERE id::text ILIKE $1 ORDER BY created_at ASC LIMIT 1`,
      [`${id}%`]
    );
    return rows[0]?.id ?? null;
  }

  return null;
}

export async function isLeagueOwner(userId: string, leagueId: string): Promise<boolean> {
  const { rows } = await adminPool.query(
    `SELECT EXISTS (
       SELECT 1 FROM league_members
       WHERE league_id = $1 AND user_id = $2 AND role = 'owner'
     ) AS ok`,
    [leagueId, userId]
  );
  return Boolean(rows[0]?.ok);
}