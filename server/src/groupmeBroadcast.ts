import { adminPool } from './db.js';
import { buildGroupMePost, postGroupMeMessage } from './groupme.js';
import { decryptGroupMeToken } from './groupmeCrypto.js';

interface BroadcastBundle {
  template: string;
  payload: Record<string, unknown>;
}

async function loadConfig(leagueId: string): Promise<{ bot_id: string; bot_token: string } | null> {
  const { rows } = await adminPool.query(
    `SELECT bot_id, bot_token
     FROM league_groupme_config
     WHERE league_id = $1 AND enabled = TRUE`,
    [leagueId]
  );
  const row = rows[0] as { bot_id?: string; bot_token?: string } | undefined;
  if (!row?.bot_id || !row?.bot_token) return null;
  try {
    return { bot_id: row.bot_id, bot_token: decryptGroupMeToken(row.bot_token) };
  } catch {
    return null;
  }
}

function pgErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: string }).message);
  }
  return 'Broadcast failed';
}

async function sendBundle(leagueId: string, bundle: BroadcastBundle): Promise<{ ok: boolean; error?: string }> {
  const cfg = await loadConfig(leagueId);
  if (!cfg) {
    return { ok: false, error: 'GroupMe is not enabled or incomplete for this league' };
  }

  const post = await buildGroupMePost(leagueId, bundle.template, bundle.payload);

  if (process.env.GROUPME_DRY_RUN === '1') {
    const mentionNote = post.attachments?.length
      ? `\n[mentions: ${JSON.stringify(post.attachments)}]`
      : '';
    console.log(
      `[groupme] dry-run broadcast league=${leagueId} template=${bundle.template}:\n${post.text}${mentionNote}`
    );
    return { ok: true };
  }

  return postGroupMeMessage(cfg.bot_id, cfg.bot_token, post.text, post.attachments);
}

export async function broadcastLineupReminder(leagueId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { rows } = await adminPool.query(
      `SELECT groupme_lineup_reminder_payload_for_league($1) AS bundle`,
      [leagueId]
    );
    const bundle = rows[0]?.bundle as { template: string; payload: Record<string, unknown> } | undefined;
    if (!bundle?.template) {
      return { ok: false, error: 'Could not build lineup reminder' };
    }
    return sendBundle(leagueId, { template: bundle.template, payload: bundle.payload ?? {} });
  } catch (err) {
    return { ok: false, error: pgErrorMessage(err) };
  }
}

export async function broadcastWeekScores(
  leagueId: string,
  week: number
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { rows } = await adminPool.query(
      `SELECT groupme_week_scores_payload_for_league($1, $2) AS bundle`,
      [leagueId, week]
    );
    const bundle = rows[0]?.bundle as { template: string; payload: Record<string, unknown> } | undefined;
    if (!bundle?.template) {
      return { ok: false, error: 'Could not build week scores message' };
    }
    return sendBundle(leagueId, { template: bundle.template, payload: bundle.payload ?? {} });
  } catch (err) {
    return { ok: false, error: pgErrorMessage(err) };
  }
}

export async function listScoreWeeks(leagueId: string): Promise<number[]> {
  const { rows } = await adminPool.query(`SELECT groupme_score_weeks_for_league($1) AS weeks`, [leagueId]);
  const weeks = rows[0]?.weeks as number[] | undefined;
  return weeks ?? [];
}