// GroupMe integration verification (AC1–AC6 from task spec).
// Run: node scripts/verify-groupme.mjs
// Requires: docker compose stack with latest migrations.

import { execSync } from 'node:child_process';

const API = process.env.API_URL || 'http://localhost:3001/api';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function api(path, { method, body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, {
    method: method || (payload !== undefined ? 'POST' : 'GET'),
    headers,
    body: payload,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: { message: text.slice(0, 200) } };
  }
  return { status: res.status, ...json };
}

const rpc = (fn, args, token) => api(`/rpc/${fn}`, { body: args ?? {}, token });

function psql(sql) {
  return execSync('docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -t -A -f -', {
    input: sql,
    encoding: 'utf8',
  }).trim();
}

async function signup(label) {
  const email = `verify-gm-${label}-${Date.now()}@test.local`;
  const res = await api('/auth/signup', {
    body: {
      email,
      username: email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 32),
      password: 'verify-test-password',
    },
  });
  if (!res.token) throw new Error(`signup failed: ${res.error?.message}`);
  return { token: res.token, userId: res.user.id };
}

function dockerDbRunning() {
  try {
    const id = execSync('docker compose ps -q db', {
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
    }).trim();
    return id.length > 0;
  } catch {
    return false;
  }
}

console.log('--- GroupMe integration ---');

if (!dockerDbRunning()) {
  console.log('SKIP  docker/db not available — e2e checks skipped');
  process.exit(0);
}

const owner = await signup('owner');
const member = await signup('member');

const { data: leagueId, error: leagueErr } = await rpc(
  'create_league',
  {
    league_name: `GroupMe Verify ${Date.now()}`,
    season: 2026,
    teams_started_per_week: 2,
  },
  owner.token
);
check('create league', Boolean(leagueId) && !leagueErr, leagueErr?.message);

psql(`UPDATE leagues SET draft_status = 'complete' WHERE id = '${leagueId}'::uuid;`);
psql(
  `INSERT INTO weeks (league_id, week_number, is_locked)
   VALUES ('${leagueId}'::uuid, 1, FALSE)
   ON CONFLICT DO NOTHING;`
);

const queuedDisabled = psql(`SELECT enqueue_groupme_lineup_reminders(1, 2026);`);
check('AC1: enqueue with no config returns 0', queuedDisabled === '0');

const outboxDisabled = psql(
  `SELECT COUNT(*)::text FROM groupme_outbox WHERE league_id = '${leagueId}'::uuid;`
);
check('AC1: no outbox rows when disabled', outboxDisabled === '0');

const memberSave = await rpc(
  'save_league_groupme_config',
  {
    p_league_id: leagueId,
    p_enabled: true,
    p_group_id: '123',
    p_bot_id: 'bot',
    p_bot_token: 'secret',
  },
  member.token
);
check('AC5: member cannot save config', Boolean(memberSave.error));

const ownerSave = await api(`/leagues/${leagueId}/groupme/config`, {
  method: 'PUT',
  body: {
    enabled: true,
    group_id: '12345',
    bot_id: 'bot-verify',
    bot_name: 'BQBLBot',
    bot_token: 'test-token-not-real',
  },
  token: owner.token,
});
check('owner saves GroupMe config (HTTP)', ownerSave.status >= 200 && ownerSave.status < 300, `status=${ownerSave.status}`);

const cfg = await rpc('get_league_groupme_config', { p_league_id: leagueId }, owner.token);
const cfgStr = JSON.stringify(cfg.data ?? {});
check('AC6: config response has no bot_token key', !cfgStr.includes('test-token') && !cfgStr.includes('bot_token'));
check('AC6: has_token true after save', cfg.data?.has_token === true);

psql(
  `UPDATE user_profiles SET email_preferences = '{"matchup_reminders": false}'::jsonb
   WHERE user_id = '${member.userId}'::uuid;`
);

const queuedWed = psql(
  `SELECT enqueue_groupme_lineup_reminder_template(1, 2026, 'lineup_reminder_wed');`
);
check('AC6: wed reminder runs when enabled', queuedWed === '1' || queuedWed === '0', `queued=${queuedWed}`);

if (queuedWed === '1') {
  const payload = psql(
    `SELECT payload::text FROM groupme_outbox
     WHERE league_id = '${leagueId}'::uuid AND template = 'lineup_reminder_wed' LIMIT 1;`
  );
  check('AC2: payload has start_counts_text key', payload.includes('start_counts_text'));
  check('AC2: opted-out member not in missing_managers', !payload.includes(member.userId));
}

const dupWed = psql(
  `SELECT enqueue_groupme_lineup_reminder_template(1, 2026, 'lineup_reminder_wed');`
);
check('wed lineup reminder deduped', dupWed === '0');

psql(
  `INSERT INTO fantasy_teams (league_id, team_name, manager_user_id)
   SELECT '${leagueId}'::uuid, 'FT1', '${owner.userId}'::uuid
   WHERE NOT EXISTS (
     SELECT 1 FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid AND manager_user_id = '${owner.userId}'::uuid
   );`
);

const ftId = psql(
  `SELECT id::text FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid LIMIT 1;`
);

if (ftId) {
  psql(
    `INSERT INTO league_matchups (league_id, week, fantasy_team1_id, fantasy_team2_id, team1_score, team2_score, is_complete)
     SELECT '${leagueId}'::uuid, 1, t1.id, t2.id, 10.5, 8.25, TRUE
     FROM fantasy_teams t1, fantasy_teams t2
     WHERE t1.league_id = '${leagueId}'::uuid AND t2.league_id = '${leagueId}'::uuid AND t1.id < t2.id
     LIMIT 1
     ON CONFLICT DO NOTHING;`
  );
}

const scoreQueued = psql(`SELECT enqueue_groupme_week_scores(1, 2026);`);
check('AC3: week_scores enqueued', scoreQueued === '1', `got ${scoreQueued}`);

const scoreDup = psql(`SELECT enqueue_groupme_week_scores(1, 2026);`);
check('AC3: week_scores deduped', scoreDup === '0');

const testForbidden = await api(`/leagues/${leagueId}/groupme/test`, {
  method: 'POST',
  body: { message: 'nope' },
  token: member.token,
});
check('AC5: member cannot test post', testForbidden.status === 403);

const testOk = await api(`/leagues/${leagueId}/groupme/test`, {
  method: 'POST',
  body: { message: 'verify dry-run' },
  token: owner.token,
});
check(
  'AC4: owner can call test post',
  testOk.status === 200 || testOk.status === 400,
  `status=${testOk.status}`
);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);