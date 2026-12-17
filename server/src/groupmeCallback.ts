import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  buildHelpText,
  buildLineupReply,
  buildMatchupReply,
  buildRosterReply,
  buildScoresReply,
  buildStandingsReply,
  consumeLinkCode,
  getLinkForSender,
  resolveLeagueByGroupId,
} from './groupmeCommands.js';
import { commandArgs, commandVerb, messageMentionsBot, parseCommandLine } from './groupmeMention.js';
import { replyGroupMeInLeague } from './groupme.js';
import { adminPool } from './db.js';

const isProd = process.env.NODE_ENV === 'production';

const callbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 120 : 2000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const body = req.body as { sender_id?: string };
    return body?.sender_id ?? req.ip ?? 'unknown';
  },
  message: { error: { message: 'Too many requests' } },
});

const commandCooldownMs = isProd ? 10_000 : 1_000;
const lastCommandAt = new Map<string, number>();

function onCooldown(senderId: string): boolean {
  const now = Date.now();
  const prev = lastCommandAt.get(senderId) ?? 0;
  if (now - prev < commandCooldownMs) return true;
  lastCommandAt.set(senderId, now);
  return false;
}

export const groupmeCallbackRouter = Router();

groupmeCallbackRouter.post('/callback', callbackLimiter, async (req, res) => {
  res.status(200).json({ ok: true });

  const body = req.body as {
    text?: string;
    group_id?: string;
    sender_id?: string;
    sender_type?: string;
    system?: boolean;
  };

  if (body.system || body.sender_type !== 'user') return;
  const groupId = String(body.group_id ?? '');
  const senderId = String(body.sender_id ?? '');
  const text = String(body.text ?? '');
  if (!groupId || !senderId) return;

  const ctx = await resolveLeagueByGroupId(groupId);
  if (!ctx?.bot_name) return;
  if (!messageMentionsBot(text, ctx.bot_name)) return;
  if (onCooldown(senderId)) return;

  const commandLine = parseCommandLine(text, ctx.bot_name);
  const verb = commandVerb(commandLine);
  const args = commandArgs(commandLine);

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
      } else if (verb === 'roster' || verb === 'teams' || verb === 'starts') {
        reply = await buildRosterReply(link.fantasy_team_id, ctx.league_id);
      } else if (verb === 'matchup' || verb === 'mygame' || verb === 'score') {
        reply = await buildMatchupReply(link.fantasy_team_id, ctx.league_id);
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