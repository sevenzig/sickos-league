import { Router } from 'express';
import type { Response } from 'express';
import rateLimit from 'express-rate-limit';
import { adminPool } from './db.js';
import { requireUser, type AuthedRequest } from './auth.js';
import { sendLeagueGroupMeTest } from './groupme.js';
import { broadcastLineupReminder, broadcastWeekScores, listScoreWeeks } from './groupmeBroadcast.js';
import { encryptGroupMeToken, decryptGroupMeToken } from './groupmeCrypto.js';
import { validateGroupMeBotInGroup } from './groupmeValidate.js';
import { isLeagueOwner, resolveLeagueUuid } from './leagueResolve.js';

const isProd = process.env.NODE_ENV === 'production';

const groupmeTestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 3 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.params.leagueId ?? 'unknown'}`,
  message: { error: { message: 'Too many GroupMe test messages; try again in a minute' } },
});

const groupmeBroadcastLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 3 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.params.leagueId ?? 'unknown'}`,
  message: { error: { message: 'Too many GroupMe broadcasts; try again in a minute' } },
});

const groupmeConfigLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 10 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.params.leagueId ?? 'unknown'}`,
  message: { error: { message: 'Too many GroupMe config saves; try again later' } },
});

export const leagueGroupmeRouter = Router();

async function requireOwnerLeague(req: AuthedRequest, res: Response): Promise<string | null> {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: { message: 'Unauthorized' } });
    return null;
  }
  const leagueId = await resolveLeagueUuid(req.params.leagueId ?? '');
  if (!leagueId) {
    res.status(404).json({ error: { message: 'League not found' } });
    return null;
  }
  if (!(await isLeagueOwner(userId, leagueId))) {
    res.status(403).json({ error: { message: 'Only league owners can manage GroupMe' } });
    return null;
  }
  return leagueId;
}

leagueGroupmeRouter.put(
  '/:leagueId/groupme/config',
  requireUser,
  groupmeConfigLimiter,
  async (req: AuthedRequest, res) => {
    const leagueId = await requireOwnerLeague(req, res);
    if (!leagueId) return;

    const enabled = Boolean(req.body?.enabled);
    const groupId = typeof req.body?.group_id === 'string' ? req.body.group_id.trim() : '';
    const botId = typeof req.body?.bot_id === 'string' ? req.body.bot_id.trim() : '';
    const botName = typeof req.body?.bot_name === 'string' ? req.body.bot_name.trim() : '';
    const tokenInput = typeof req.body?.bot_token === 'string' ? req.body.bot_token.trim() : '';

    if (enabled && (!groupId || !botId || !botName)) {
      res.status(400).json({
        error: { message: 'Group id, bot id, and bot name are required when enabled' },
      });
      return;
    }

    const { rows: existing } = await adminPool.query(
      `SELECT bot_token FROM league_groupme_config WHERE league_id = $1`,
      [leagueId]
    );
    let storedToken: string | null = existing[0]?.bot_token ?? null;

    if (tokenInput) {
      if (process.env.GROUPME_SKIP_VALIDATION !== '1') {
        const validation = await validateGroupMeBotInGroup(groupId, botId, tokenInput);
        if (!validation.ok) {
          res.status(400).json({ error: { message: validation.error ?? 'GroupMe validation failed' } });
          return;
        }
      }
      storedToken = encryptGroupMeToken(tokenInput);
    }

    if (enabled && !storedToken) {
      res.status(400).json({ error: { message: 'Bot access token is required when enabled' } });
      return;
    }

    await adminPool.query(
      `INSERT INTO league_groupme_config (league_id, enabled, group_id, bot_id, bot_name, bot_token, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (league_id) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         group_id = EXCLUDED.group_id,
         bot_id = EXCLUDED.bot_id,
         bot_name = COALESCE(NULLIF(EXCLUDED.bot_name, ''), league_groupme_config.bot_name),
         bot_token = COALESCE(EXCLUDED.bot_token, league_groupme_config.bot_token),
         updated_at = NOW()`,
      [leagueId, enabled, groupId || null, botId || null, botName || null, storedToken]
    );

    res.json({ ok: true });
  }
);

leagueGroupmeRouter.post(
  '/:leagueId/groupme/test',
  requireUser,
  groupmeTestLimiter,
  async (req: AuthedRequest, res) => {
    const leagueId = await requireOwnerLeague(req, res);
    if (!leagueId) return;

    const raw = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const message = raw.length > 0 ? raw.slice(0, 500) : 'BQBL GroupMe test — connection OK';

    const result = await sendLeagueGroupMeTest(leagueId, message);
    if (!result.ok) {
      res.status(400).json({ error: { message: result.error ?? 'GroupMe send failed' } });
      return;
    }
    res.json({ ok: true });
  }
);

leagueGroupmeRouter.get(
  '/:leagueId/groupme/score-weeks',
  requireUser,
  async (req: AuthedRequest, res) => {
    const leagueId = await requireOwnerLeague(req, res);
    if (!leagueId) return;

    const weeks = await listScoreWeeks(leagueId);
    res.json({ weeks });
  }
);

leagueGroupmeRouter.post(
  '/:leagueId/groupme/broadcast',
  requireUser,
  groupmeBroadcastLimiter,
  async (req: AuthedRequest, res) => {
    const leagueId = await requireOwnerLeague(req, res);
    if (!leagueId) return;

    const kind = typeof req.body?.kind === 'string' ? req.body.kind.trim() : '';
    if (kind === 'lineup_reminder') {
      const result = await broadcastLineupReminder(leagueId);
      if (!result.ok) {
        res.status(400).json({ error: { message: result.error ?? 'GroupMe broadcast failed' } });
        return;
      }
      res.json({ ok: true });
      return;
    }

    if (kind === 'week_scores') {
      const week = Number(req.body?.week);
      if (!Number.isInteger(week) || week < 1 || week > 18) {
        res.status(400).json({ error: { message: 'Valid week (1–18) is required for week scores' } });
        return;
      }
      const result = await broadcastWeekScores(leagueId, week);
      if (!result.ok) {
        res.status(400).json({ error: { message: result.error ?? 'GroupMe broadcast failed' } });
        return;
      }
      res.json({ ok: true });
      return;
    }

    res.status(400).json({ error: { message: 'kind must be lineup_reminder or week_scores' } });
  }
);