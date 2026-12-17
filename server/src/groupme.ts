import { adminPool } from './db.js';
import { decryptGroupMeToken } from './groupmeCrypto.js';
import { sanitizeGroupMeError } from './groupmeValidate.js';
import { buildPublicLeagueUrl } from './publicAppUrl.js';
const POLL_MS = Number(process.env.GROUPME_POLL_MS || process.env.EMAIL_POLL_MS || 30_000);
const MAX_TEXT_LEN = 3900;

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
      const allSet =
        template === 'lineup_reminder_sun' &&
        (payload.all_lineups_set === true || payload.all_lineups_set === 'true');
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
      const saved = savedRaw || '(none yet)';
      const startCounts = String(payload.start_counts_text ?? '').trim();
      let msg =
        `${when} — Week ${week} — ${leagueName}\n` +
        `Lineups saved: ${saved}\n` +
        `Still need lineups saved: ${missing}\n` +
        buildPublicLeagueUrl(leagueId, 'lineups');
      if (startCounts) {
        msg += `\n\nSeason starts:${startCounts}`;
      }
      return truncateText(msg);
    }
    case 'bot_reply':
      return truncateText(String(payload.text ?? ''));
    case 'week_scores': {
      const matchups = (payload.matchups as Array<Record<string, unknown>>) ?? [];
      const lines = matchups.map((m) => {
        const s1 = m.score1;
        const s2 = m.score2;
        return `${m.team1} ${s1} — ${s2} ${m.team2}`;
      });
      const header = `Week ${week} final — ${leagueName}`;
      return truncateText([header, ...lines].join('\n'));
    }
    case 'test':
      return truncateText(String(payload.text ?? 'BQBL GroupMe test — connection OK'));
    default:
      return truncateText('BQBL notification (unsupported template).');
  }
}

export async function postGroupMeMessage(
  botId: string,
  accessToken: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const url = new URL('https://api.groupme.com/v3/bots/post');
  url.searchParams.set('access_token', accessToken);

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bot_id: botId, text: truncateText(text) }),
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
  const text = renderMessage(row.template, row.payload ?? {});

  if (!cfg) {
    await adminPool.query(
      `UPDATE groupme_outbox SET last_error = $2 WHERE id = $1`,
      [row.id, 'GroupMe not configured or token unavailable']
    );
    return;
  }

  if (process.env.GROUPME_DRY_RUN === '1') {
    console.log(`[groupme] dry-run league=${row.league_id}:\n${text}`);
    await adminPool.query(`UPDATE groupme_outbox SET sent_at = NOW(), last_error = NULL WHERE id = $1`, [
      row.id,
    ]);
    return;
  }

  const result = await postGroupMeMessage(cfg.bot_id, cfg.bot_token, text);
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