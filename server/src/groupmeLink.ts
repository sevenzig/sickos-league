import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { adminPool } from './db.js';
import { requireUser, type AuthedRequest } from './auth.js';
import { resolveLeagueUuid } from './leagueResolve.js';

const isProd = process.env.NODE_ENV === 'production';
const CODE_TTL_MIN = 20;

const linkCodeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 10 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.params.leagueId ?? 'x'}:${(req as AuthedRequest).userId ?? 'anon'}`,
  message: { error: { message: 'Too many link codes requested' } },
});

export const groupmeLinkRouter = Router();

function makeCode(): string {
  return randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
}

groupmeLinkRouter.post(
  '/:leagueId/groupme/link-code',
  requireUser,
  linkCodeLimiter,
  async (req: AuthedRequest, res) => {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: { message: 'Unauthorized' } });
      return;
    }

    const leagueId = await resolveLeagueUuid(req.params.leagueId ?? '');
    if (!leagueId) {
      res.status(404).json({ error: { message: 'League not found' } });
      return;
    }

    const { rows: teams } = await adminPool.query(
      `SELECT id FROM fantasy_teams WHERE league_id = $1 AND manager_user_id = $2`,
      [leagueId, userId]
    );
    if (teams.length !== 1) {
      res.status(403).json({
        error: {
          message:
            teams.length === 0
              ? 'You must manage a fantasy team in this league to link GroupMe'
              : 'Multiple teams per manager are not supported for GroupMe link',
        },
      });
      return;
    }

    const { rows: ready } = await adminPool.query(`SELECT _groupme_config_ready($1) AS ok`, [leagueId]);
    if (!ready[0]?.ok) {
      res.status(400).json({ error: { message: 'GroupMe is not configured for this league yet' } });
      return;
    }

    await adminPool.query(
      `UPDATE groupme_link_codes SET used_at = NOW()
       WHERE league_id = $1 AND user_id = $2 AND used_at IS NULL`,
      [leagueId, userId]
    );

    let code = makeCode();
    for (let i = 0; i < 5; i++) {
      try {
        const { rows } = await adminPool.query(
          `INSERT INTO groupme_link_codes (league_id, user_id, code, expires_at)
           VALUES ($1, $2, $3, NOW() + ($4::text || ' minutes')::interval)
           RETURNING code, expires_at`,
          [leagueId, userId, code, String(CODE_TTL_MIN)]
        );
        const row = rows[0] as { code: string; expires_at: string };
        const { rows: botRows } = await adminPool.query(
          `SELECT bot_name FROM league_groupme_config WHERE league_id = $1`,
          [leagueId]
        );
        const botName = (botRows[0] as { bot_name?: string })?.bot_name ?? 'bot';
        res.json({
          code: row.code,
          expires_at: row.expires_at,
          bot_name: botName,
          hint: `In GroupMe: @${botName} link ${row.code}`,
        });
        return;
      } catch (err: unknown) {
        const pg = err as { code?: string };
        if (pg.code === '23505') {
          code = makeCode();
          continue;
        }
        throw err;
      }
    }
    res.status(500).json({ error: { message: 'Could not generate link code' } });
  }
);