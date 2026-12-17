import { adminPool } from './db.js';
import { decryptGroupMeToken } from './groupmeCrypto.js';
import { sanitizeGroupMeError } from './groupmeValidate.js';
import { buildPublicLeagueUrl } from './publicAppUrl.js';
import {
  buildGroupMeMentionsAttachment,
  formatGroupMeManagerList,
  formatGroupMeMissingManagerList,
  formatGroupMeStartCountsBlock,
  fantasyTeamShortCode,
  type MissingManagerDetail,
} from './groupmeMessageFormat.js';
const POLL_MS = Number(process.env.GROUPME_POLL_MS || process.env.EMAIL_POLL_MS || 30_000);
const MAX_TEXT_LEN = 3900;

const LINEUP_REMINDER_TEMPLATES = new Set([
  'lineup_reminder',
  'lineup_reminder_wed',
  'lineup_reminder_sun',
]);

function isLineupAllSetPayload(payload: Record<string, unknown>): boolean {
  return payload.all_lineups_set === true || payload.all_lineups_set === 'true';
}

interface OutboxRow {
  id: string;
  league_id: string;
  template: string;
  payload: Record<string, unknown>;
}

interface GroupMeConfig {
  bot_id: string;
  bot_token: string;
}

function truncateText(text: string): string {
  if (text.length <= MAX_TEXT_LEN) return text;
  return `${text.slice(0, MAX_TEXT_LEN - 14)}\n… (truncated)`;
}

export function renderMessage(template: string, payload: Record<string, unknown>): string {
  const leagueName = String(payload.league_name ?? 'League');
  const week = payload.week;
  const leagueId = String(payload.league_id ?? '');

  switch (template) {
    case 'lineup_reminder':
    case 'lineup_reminder_wed':
    case 'lineup_reminder_sun': {
      const when =
        template === 'lineup_reminder_wed'
          ? 'Wednesday reminder'
          : template === 'lineup_reminder_sun'
            ? 'Sunday reminder'
            : 'Lineup reminder';
      const allSet = isLineupAllSetPayload(payload);
      if (allSet) {
        const spergonBanner = '─── ⋆⋅☆⋅⋆ ───';
        return truncateText(
          `${when} — Week ${week} — ${leagueName}\n` +
            'All lineups set for the week. Good Job!\n' +
            `${spergonBanner}\n` +
            'Spergon Out!\n' +
            spergonBanner
        );
      }
      const missing = String(payload.missing_managers ?? '');
      const savedRaw = String(payload.saved_managers ?? '').trim();
      const startCounts = String(payload.start_counts_text ?? '').trim();
      const missingDetail = payload.missing_managers_detail;
      const stillNeedBlock =
        Array.isArray(missingDetail) && missingDetail.length > 0
          ? formatGroupMeMissingManagerList(missingDetail as MissingManagerDetail[], '(none)').block
          : Array.isArray(missingDetail)
            ? formatGroupMeMissingManagerList([], '(none)').block
            : formatGroupMeManagerList(missing, '(none)');
      let msg =
        `${when} — Week ${week} — ${leagueName}\n\n` +
        `Lineups saved:\n${formatGroupMeManagerList(savedRaw, '(none yet)')}\n\n` +
        `Still need lineups saved:\n${stillNeedBlock}\n\n` +
        buildPublicLeagueUrl(leagueId, 'lineups');
      if (startCounts) {
        msg += `\n\nSeason starts (locked weeks):\n${formatGroupMeStartCountsBlock(startCounts)}`;
      }
      return truncateText(msg);
    }
    case 'bot_reply':
      return truncateText(String(payload.text ?? ''));
    case 'week_scores': {
      const matchups = (payload.matchups as Array<Record<string, unknown>>) ?? [];
      const lines = matchups.map((m) => {
        const t1 = String(m.team1 ?? '');
        const t2 = String(m.team2 ?? '');
        const s1 = m.score1;
        const s2 = m.score2;
        const a1 = fantasyTeamShortCode(t1);
        const a2 = fantasyTeamShortCode(t2);
        return `${a1} ${s1}  —  ${s2} ${a2}`;
      });
      const header = `Week ${week} final — ${leagueName}\n`;
      return truncateText(header + lines.join('\n'));
    }
    case 'test':
      return truncateText(String(payload.text ?? 'BQBL GroupMe test — connection OK'));
    default:
      return truncateText('BQBL notification (unsupported template).');
  }
}

export async function enrichLineupReminderPayload(
  leagueId: string,
  template: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!LINEUP_REMINDER_TEMPLATES.has(template) || isLineupAllSetPayload(payload)) {
    return payload;
  }
  const week = Number(payload.week);
  if (!Number.isFinite(week)) return payload;

  const { rows } = await adminPool.query(
    `SELECT groupme_lineup_missing_managers_detail($1, $2) AS detail`,
    [leagueId, week]
  );
  const detail = rows[0]?.detail;
  if (!Array.isArray(detail)) return payload;
  return { ...payload, missing_managers_detail: detail };
}

export async function buildGroupMePost(
  leagueId: string,
  template: string,
  payload: Record<string, unknown>
): Promise<{
  text: string;
  attachments?: Array<{ type: 'mentions'; user_ids: string[]; loci: [number, number][] }>;
}> {
  const enriched = await enrichLineupReminderPayload(leagueId, template, payload);
  const text = renderMessage(template, enriched);

  if (!LINEUP_REMINDER_TEMPLATES.has(template) || isLineupAllSetPayload(enriched)) {
    return { text };
  }

  const detail = enriched.missing_managers_detail as MissingManagerDetail[] | undefined;
  if (!Array.isArray(detail) || detail.length === 0) {
    return { text };
  }

  const { mentionTexts } = formatGroupMeMissingManagerList(detail, '(none)');
  const attachment = buildGroupMeMentionsAttachment(text, mentionTexts);
  if (!attachment) return { text };

  return { text, attachments: [attachment] };
}

export async function postGroupMeMessage(
  botId: string,
  accessToken: string,
  text: string,
  attachments?: Array<{ type: string; user_ids?: string[]; loci?: [number, number][] }>
): Promise<{ ok: boolean; error?: string }> {
  const url = new URL('https://api.groupme.com/v3/bots/post');
  url.searchParams.set('access_token', accessToken);

  const body: Record<string, unknown> = { bot_id: botId, text: truncateText(text) };
  if (attachments?.length) {
    body.attachments = attachments;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const body = await res.text();
    return { ok: false, error: sanitizeGroupMeError(res.status, body) };
  }
  return { ok: true };
}

async function loadConfig(leagueId: string): Promise<GroupMeConfig | null> {
  const { rows } = await adminPool.query(
    `SELECT bot_id, bot_token
     FROM league_groupme_config
     WHERE league_id = $1 AND enabled = TRUE`,
    [leagueId]
  );
  const row = rows[0] as { bot_id?: string; bot_token?: string } | undefined;
  if (!row?.bot_id || !row?.bot_token) return null;
  try {
    const bot_token = decryptGroupMeToken(row.bot_token);
    return { bot_id: row.bot_id, bot_token };
  } catch (err) {
    console.error('[groupme] decrypt failed for league', leagueId);
    return null;
  }
}

async function sendOne(row: OutboxRow): Promise<void> {
  const cfg = await loadConfig(row.league_id);
  const post = await buildGroupMePost(row.league_id, row.template, row.payload ?? {});

  if (!cfg) {
    await adminPool.query(
      `UPDATE groupme_outbox SET last_error = $2 WHERE id = $1`,
      [row.id, 'GroupMe not configured or token unavailable']
    );
    return;
  }

  if (process.env.GROUPME_DRY_RUN === '1') {
    const mentionNote = post.attachments?.length
      ? `\n[mentions: ${JSON.stringify(post.attachments)}]`
      : '';
    console.log(`[groupme] dry-run league=${row.league_id}:\n${post.text}${mentionNote}`);
    await adminPool.query(`UPDATE groupme_outbox SET sent_at = NOW(), last_error = NULL WHERE id = $1`, [
      row.id,
    ]);
    return;
  }

  const result = await postGroupMeMessage(cfg.bot_id, cfg.bot_token, post.text, post.attachments);
  if (!result.ok) {
    await adminPool.query(`UPDATE groupme_outbox SET last_error = $2 WHERE id = $1`, [
      row.id,
      result.error ?? 'send failed',
    ]);
    console.error(`[groupme] send failed for ${row.id}: ${result.error ?? 'unknown'}`);
    return;
  }

  await adminPool.query(`UPDATE groupme_outbox SET sent_at = NOW(), last_error = NULL WHERE id = $1`, [
    row.id,
  ]);
}

export async function processGroupMeOutbox(limit = 20): Promise<number> {
  const { rows } = await adminPool.query(
    `SELECT id, league_id, template, payload
     FROM groupme_outbox
     WHERE sent_at IS NULL
     ORDER BY created_at ASC
     LIMIT $1`,
    [limit]
  );

  for (const row of rows as OutboxRow[]) {
    await sendOne(row);
  }
  return rows.length;
}

export function startGroupMeWorkers(): void {
  setInterval(() => {
    processGroupMeOutbox().catch((err) => console.error('[groupme] poller error:', err));
  }, POLL_MS);
  console.log(`[groupme] poller started (every ${POLL_MS}ms)`);
}

export async function replyGroupMeInLeague(leagueId: string, text: string): Promise<void> {
  const cfg = await loadConfig(leagueId);
  if (!cfg) return;
  if (process.env.GROUPME_DRY_RUN === '1') {
    console.log(`[groupme] dry-run reply league=${leagueId}:\n${text}`);
    return;
  }
  const result = await postGroupMeMessage(cfg.bot_id, cfg.bot_token, text);
  if (!result.ok) {
    console.error(`[groupme] reply failed league=${leagueId}: ${result.error ?? 'unknown'}`);
  }
}

export async function sendLeagueGroupMeTest(
  leagueId: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
  const cfg = await loadConfig(leagueId);
  if (!cfg) {
    return { ok: false, error: 'GroupMe is not enabled or incomplete for this league' };
  }
  if (process.env.GROUPME_DRY_RUN === '1') {
    console.log(`[groupme] dry-run test league=${leagueId}: ${message}`);
    return { ok: true };
  }
  return postGroupMeMessage(cfg.bot_id, cfg.bot_token, message);
}