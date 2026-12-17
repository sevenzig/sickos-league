import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  buildHelpText,
  buildLineupReply,
  buildMatchupReply,
  buildNflScheduleReply,
  buildRosterReply,
  buildScoresReply,
  buildStandingsReply,
  consumeLinkCode,
  getLinkForSender,
  resolveLeagueByGroupId,
  setLineupReply,
} from './groupmeCommands.js';
import { groupMeCallbackAuthorized } from './groupmeCallbackSecret.js';
import { commandArgs, commandVerb, messageMentionsBot, parseCommandLine } from './groupmeMention.js';
import { replyGroupMeInLeague } from './groupme.js';
import { adminPool } from './db.js';

const isProd = process.env.NODE_ENV === 'production';

const callbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 120 : 2000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip ?? 'unknown',
  message: { error: { message: 'Too many requests' } },
});

const linkGuessMaxPerMinute = isProd ? 30 : 200;
const linkGuessByIp = new Map<string, { count: number; resetAt: number }>();

function linkGuessAllowed(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  let entry = linkGuessByIp.get(ip);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    linkGuessByIp.set(ip, entry);
  }
  entry.count += 1;
  return entry.count <= linkGuessMaxPerMinute;
}

const commandCooldownMs = isProd ? 10_000 : 1_000;
const lastCommandAt = new Map<string, number>();

function commandCooldownKey(groupId: string, senderId: string): string {
  return `${groupId}:${senderId}`;
}

function onCooldown(groupId: string, senderId: string): boolean {
  const key = commandCooldownKey(groupId, senderId);
  const now = Date.now();
  const prev = lastCommandAt.get(key) ?? 0;
  if (now - prev < commandCooldownMs) return true;
  lastCommandAt.set(key, now);
  return false;
}

export const groupmeCallbackRouter = Router();

groupmeCallbackRouter.post('/callback', callbackLimiter, async (req, res) => {
  if (!groupMeCallbackAuthorized(req)) {
    res.status(401).json({ error: { message: 'Unauthorized' } });
    return;
  }

  const body = req.body as {
    text?: string;
    group_id?: string;
    sender_id?: string;
    sender_type?: string;
    system?: boolean;
  };

  res.status(200).json({ ok: true });

  if (body.system || body.sender_type !== 'user') return;
  const groupId = String(body.group_id ?? '');
  const senderId = String(body.sender_id ?? '');
  const text = String(body.text ?? '');
  if (!groupId || !senderId) return;

  const ctx = await resolveLeagueByGroupId(groupId);
  if (!ctx?.bot_name) return;
  if (!messageMentionsBot(text, ctx.bot_name)) return;
  if (onCooldown(groupId, senderId)) return;

  const commandLine = parseCommandLine(text, ctx.bot_name);
  const verb = commandVerb(commandLine);
  const args = commandArgs(commandLine);

  if (verb === 'link' && !linkGuessAllowed(req.ip ?? 'unknown')) {
    return;
  }

  try {
    let reply: string | null = null;

    if (verb === 'help' || verb === '?') {
      reply = await buildHelpText(ctx.league_id);
    } else if (verb === 'link') {
      const result = await consumeLinkCode({
        leagueId: ctx.league_id,
        groupId,
        senderId,
        code: args[0] ?? '',
      });
      reply = result.ok
        ? `Linked as ${result.teamName}. Try: roster, matchup, lineup.`
        : result.error;
    } else if (verb === 'unlink') {
      await adminPool.query(`DELETE FROM groupme_user_links WHERE group_id = $1 AND sender_id = $2`, [
        groupId,
        senderId,
      ]);
      reply = 'Unlinked from this league bot.';
    } else if (verb === 'nfl') {
      reply = await buildNflScheduleReply(ctx.league_id, args);
    } else if (
      verb === 'scores' ||
      verb === 'board' ||
      verb === 'week' ||
      verb === 'standings' ||
      verb === 'table'
    ) {
      if (verb === 'standings' || verb === 'table') {
        reply = await buildStandingsReply(ctx.league_id);
      } else {
        reply = await buildScoresReply(ctx.league_id, args[0]);
      }
    } else {
      const link = await getLinkForSender(groupId, senderId);
      if (!link) {
        reply = `Link your team first — open Lineups in the app for a code, then @${ctx.bot_name} link <code>.`;
      } else if (verb === 'start') {
        reply = await setLineupReply(link.fantasy_team_id, link.user_id, ctx.league_id, args);
      } else if (verb === 'roster' || verb === 'teams' || verb === 'starts') {
        reply = await buildRosterReply(link.fantasy_team_id, ctx.league_id);
      } else if (verb === 'matchup' || verb === 'mygame' || verb === 'score') {
        reply = await buildMatchupReply(link.fantasy_team_id, ctx.league_id, args);
      } else if (verb === 'lineup' || verb === 'starters') {
        reply = await buildLineupReply(link.fantasy_team_id, ctx.league_id);
      } else if (verb) {
        reply = `Unknown command "${verb}". @${ctx.bot_name} help`;
      }
    }

    if (reply) {
      void replyGroupMeInLeague(ctx.league_id, reply);
    }
  } catch (err) {
    console.error('[groupme-callback] command error:', err instanceof Error ? err.message : err);
  }
});