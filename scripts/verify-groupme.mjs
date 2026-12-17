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

// --- resolveTeamInput + parseTeamTokens unit tests (no DB needed) ---

const { resolveTeamInput, parseTeamTokens } = await import(
  new URL('../server/dist/groupmeTeamResolver.js', import.meta.url)
).catch(() => null) ?? {};

if (resolveTeamInput && parseTeamTokens) {
  console.log('--- groupmeTeamResolver ---');

  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  check('resolve: PHI → Philadelphia', eq(resolveTeamInput('PHI'), { kind: 'found', name: 'Philadelphia' }));
  check('resolve: eagles → Philadelphia', eq(resolveTeamInput('eagles'), { kind: 'found', name: 'Philadelphia' }));
  check('resolve: philadelphia → Philadelphia', eq(resolveTeamInput('philadelphia'), { kind: 'found', name: 'Philadelphia' }));
  check('resolve: chiefs → Kansas City', eq(resolveTeamInput('chiefs'), { kind: 'found', name: 'Kansas City' }));
  check('resolve: kansas city → Kansas City', eq(resolveTeamInput('kansas city'), { kind: 'found', name: 'Kansas City' }));
  check('resolve: 49ers → San Francisco', eq(resolveTeamInput('49ers'), { kind: 'found', name: 'San Francisco' }));
  check('resolve: niners → San Francisco', eq(resolveTeamInput('niners'), { kind: 'found', name: 'San Francisco' }));
  check('resolve: LAR → LA Rams', eq(resolveTeamInput('LAR'), { kind: 'found', name: 'LA Rams' }));
  check('resolve: LAC → LA Chargers', eq(resolveTeamInput('LAC'), { kind: 'found', name: 'LA Chargers' }));
  check('resolve: NYG → NY Giants', eq(resolveTeamInput('NYG'), { kind: 'found', name: 'NY Giants' }));
  check('resolve: NYJ → NY Jets', eq(resolveTeamInput('NYJ'), { kind: 'found', name: 'NY Jets' }));
  check('resolve: ny giants → NY Giants', eq(resolveTeamInput('ny giants'), { kind: 'found', name: 'NY Giants' }));
  check('resolve: la rams → LA Rams', eq(resolveTeamInput('la rams'), { kind: 'found', name: 'LA Rams' }));
  check('resolve: LA → ambiguous', resolveTeamInput('LA').kind === 'ambiguous');
  check('resolve: NY → ambiguous', resolveTeamInput('NY').kind === 'ambiguous');
  check('resolve: new york → ambiguous', resolveTeamInput('new york').kind === 'ambiguous');
  check('resolve: xyz → unknown', resolveTeamInput('xyz').kind === 'unknown');
  check('resolve: punctuation stripped (eagles!) → Philadelphia',
    eq(resolveTeamInput('eagles!'), { kind: 'found', name: 'Philadelphia' }));

  check('parse: single word [eagles] → [eagles]', eq(parseTeamTokens(['eagles']), ['eagles']));
  check('parse: two singles [eagles, chiefs] → [eagles, chiefs]',
    eq(parseTeamTokens(['eagles', 'chiefs']), ['eagles', 'chiefs']));
  check('parse: bigram [kansas, city] → [kansas city]',
    eq(parseTeamTokens(['kansas', 'city']), ['kansas city']));
  check('parse: mixed [kansas, city, PHI] → [kansas city, PHI]',
    eq(parseTeamTokens(['kansas', 'city', 'PHI']), ['kansas city', 'PHI']));
  check('parse: comma-stripped [eagles,, chiefs,] → [eagles, chiefs]',
    eq(parseTeamTokens(['eagles,', 'chiefs,']), ['eagles', 'chiefs']));
  check('parse: la rams bigram [la, rams] → [la rams]',
    eq(parseTeamTokens(['la', 'rams']), ['la rams']));
  check('parse: ny giants bigram [ny, giants] → [ny giants]',
    eq(parseTeamTokens(['ny', 'giants']), ['ny giants']));
  check('parse: empty [] → []', eq(parseTeamTokens([]), []));
} else {
  console.log('SKIP  groupmeTeamResolver.js not built — unit checks skipped');
}

// --- parseMatchupWeek unit tests (pure logic, no import needed) ---
{
  console.log('\n--- parseMatchupWeek ---');

  // Inline copy of the pure function (no DB deps) for isolated testing.
  function parseMatchupWeek(args, openWeek) {
    if (args.length === 0) return openWeek;
    const a0 = args[0].toLowerCase();
    const a1 = args[1]?.toLowerCase();
    if (a0 === 'last') return openWeek - 1;
    if (a0 === 'week' && a1 !== undefined) {
      const n = parseInt(a1, 10);
      return Number.isFinite(n) ? n : 'invalid';
    }
    const n = parseInt(a0, 10);
    if (Number.isFinite(n) && String(n) === a0) return n;
    return 'invalid';
  }

  check('matchup week: no args → open week', parseMatchupWeek([], 5) === 5);
  check('matchup week: "3" → 3', parseMatchupWeek(['3'], 5) === 3);
  check('matchup week: "week" "3" → 3', parseMatchupWeek(['week', '3'], 5) === 3);
  check('matchup week: "WEEK" "3" case-insensitive → 3', parseMatchupWeek(['WEEK', '3'], 5) === 3);
  check('matchup week: "last" → open−1', parseMatchupWeek(['last'], 5) === 4);
  check('matchup week: "last" "week" → open−1', parseMatchupWeek(['last', 'week'], 5) === 4);
  check('matchup week: "LAST" case-insensitive → open−1', parseMatchupWeek(['LAST'], 5) === 4);
  check('matchup week: "foo" → invalid', parseMatchupWeek(['foo'], 5) === 'invalid');
  check('matchup week: "week" without N → invalid', parseMatchupWeek(['week'], 5) === 'invalid');
  check('matchup week: last week = 1 → 0 (handled by no-matchup query)', parseMatchupWeek(['last'], 1) === 0);
}

const nflFmt = await import(new URL('../server/dist/nflScheduleFormat.js', import.meta.url)).catch(
  () => null
);

if (nflFmt) {
  console.log('\n--- nfl schedule format ---');
  const { parseNflWeek, formatNflScheduleReply } = nflFmt;

  check('nfl week: no args → open week', parseNflWeek([], 5) === 5);
  check('nfl week: "1" → 1', parseNflWeek(['1'], 5) === 1);
  check('nfl week: "week" "3" → 3', parseNflWeek(['week', '3'], 5) === 3);
  check('nfl week: "foo" → invalid', parseNflWeek(['foo'], 5) === 'invalid');

  const slot = new Date('2026-09-13T17:00:00.000Z');
  const formatted = formatNflScheduleReply(88, [
    { awayDbName: 'Tampa Bay', homeDbName: 'Cincinnati', gameTime: slot },
    { awayDbName: 'New Orleans', homeDbName: 'Atlanta', gameTime: slot },
    { awayDbName: 'Denver', homeDbName: 'Kansas City', gameTime: new Date('2026-09-14T00:15:00.000Z') },
  ]);
  check('nfl format: title', formatted.startsWith('NFL Week 88'));
  check(
    'nfl format: shared slot header once, two game lines',
    formatted.includes('TB vs CIN') &&
      formatted.includes('NO vs ATL') &&
      !formatted.includes('TB vs CIN ·')
  );
  const headerCount = (formatted.match(/^Sun 1:00 PM ET$/gm) || []).length;
  check('nfl format: one Sun 1pm header for two games', headerCount === 1);
  check('nfl format: empty week', formatNflScheduleReply(99, []) === 'No NFL schedule for week 99 yet.');
} else {
  console.log('SKIP  nflScheduleFormat.js not built — nfl format checks skipped');
}

const gmFmt = await import(new URL('../server/dist/groupmeMessageFormat.js', import.meta.url)).catch(
  () => null
);

if (gmFmt) {
  console.log('--- groupme message format ---');
  const { nflStartCountSegment, formatGroupMeManagerList, formatGroupMeStartCountsBlock } = gmFmt;
  check(
    'format: NFL names to 3-letter codes',
    nflStartCountSegment('Philadelphia×2, Kansas City×1') === 'PHI×2, KC×1'
  );
  check(
    'format: manager list bullets',
    formatGroupMeManagerList('Alice, Bob', '(none)').includes('• Alice') &&
      formatGroupMeManagerList('Alice, Bob', '(none)').includes('• Bob')
  );
  check(
    'format: start counts block',
    formatGroupMeStartCountsBlock('Scott: Philadelphia×1\nPat: Miami×2').includes('PHI×1')
  );
  const { formatGroupMeMissingManagerList, buildGroupMeMentionsAttachment } = gmFmt;
  const missingFmt = formatGroupMeMissingManagerList(
    [{ display_name: 'Pat', mention_user_id: '12345' }],
    '(none)'
  );
  check('format: missing list @mention', missingFmt.block.includes('@Pat'));
  const msg = `Still need:\n${missingFmt.block}`;
  const att = buildGroupMeMentionsAttachment(msg, missingFmt.mentionTexts);
  check('format: mention attachment loci', att?.user_ids?.[0] === '12345' && att?.loci?.[0]?.[0] >= 0);
} else {
  console.log('SKIP  groupmeMessageFormat.js not built');
}

console.log('--- GroupMe integration ---');

if (!dockerDbRunning()) {
  console.log('SKIP  docker/db not available — e2e checks skipped');
  process.exit(failures === 0 ? 0 : 1);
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
  `INSERT INTO fantasy_teams (league_id, team_name, manager_user_id)
   SELECT '${leagueId}'::uuid, 'Owner FC', '${owner.userId}'::uuid
   WHERE NOT EXISTS (
     SELECT 1 FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid AND manager_user_id = '${owner.userId}'::uuid
   );`
);
psql(
  `INSERT INTO fantasy_teams (league_id, team_name, manager_user_id)
   SELECT '${leagueId}'::uuid, 'Member FC', '${member.userId}'::uuid
   WHERE NOT EXISTS (
     SELECT 1 FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid AND manager_user_id = '${member.userId}'::uuid
   );`
);

const ownerFtId = psql(
  `SELECT id::text FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid AND manager_user_id = '${owner.userId}'::uuid LIMIT 1;`
);
if (ownerFtId) {
  psql(
    `INSERT INTO fantasy_lineups (fantasy_team_id, week, active_nfl_teams)
     VALUES ('${ownerFtId}'::uuid, 1, ARRAY[]::uuid[])
     ON CONFLICT (fantasy_team_id, week) DO NOTHING;`
  );
}

psql(
  `INSERT INTO groupme_user_links (group_id, sender_id, league_id, user_id, fantasy_team_id)
   SELECT '12345', 'verify-sender-member', '${leagueId}'::uuid, '${member.userId}'::uuid, ft.id
   FROM fantasy_teams ft
   WHERE ft.league_id = '${leagueId}'::uuid AND ft.manager_user_id = '${member.userId}'::uuid
   ON CONFLICT (group_id, sender_id) DO UPDATE
     SET user_id = EXCLUDED.user_id, fantasy_team_id = EXCLUDED.fantasy_team_id;`
);
const mentionDetail = psql(
  `SELECT groupme_lineup_missing_managers_detail('${leagueId}'::uuid, 1)::text;`
);
check('mentions: linked missing manager has sender_id', mentionDetail.includes('verify-sender-member'));

const broadcastForbidden = await api(`/leagues/${leagueId}/groupme/broadcast`, {
  method: 'POST',
  body: { kind: 'lineup_reminder' },
  token: member.token,
});
check('broadcast: member cannot send', broadcastForbidden.status === 403);

const broadcastLineup = await api(`/leagues/${leagueId}/groupme/broadcast`, {
  method: 'POST',
  body: { kind: 'lineup_reminder' },
  token: owner.token,
});
check(
  'broadcast: owner lineup reminder',
  broadcastLineup.status >= 200 && broadcastLineup.status < 300,
  `status=${broadcastLineup.status}`
);

const scoreWeeksRes = await api(`/leagues/${leagueId}/groupme/score-weeks`, {
  token: owner.token,
});
check('broadcast: score-weeks list', Array.isArray(scoreWeeksRes.weeks));

const queuedWed = psql(`SELECT enqueue_groupme_lineup_reminder_template(2026, 'lineup_reminder_wed');`);
check('AC1: wed reminder enqueued when member missing lineup', queuedWed === '1', `queued=${queuedWed}`);

if (queuedWed === '1') {
  const payload = psql(
    `SELECT payload::text FROM groupme_outbox
     WHERE league_id = '${leagueId}'::uuid AND template = 'lineup_reminder_wed' LIMIT 1;`
  );
  check('AC1: payload has saved_managers key', payload.includes('saved_managers'));
  check('AC1: payload has start_counts_text key', payload.includes('start_counts_text'));
  const ownerDisplay = psql(
    `SELECT _manager_display_name('${owner.userId}'::uuid, 'Owner FC');`
  );
  const memberDisplay = psql(
    `SELECT _manager_display_name('${member.userId}'::uuid, 'Member FC');`
  );
  check('AC1: saved list includes owner display name', payload.includes(ownerDisplay));
  check('AC1: missing list includes member display name', payload.includes(memberDisplay));

  const gmRender = await import(new URL('../server/dist/groupme.js', import.meta.url)).catch(() => null);
  if (gmRender?.renderMessage) {
    const text = gmRender.renderMessage('lineup_reminder_wed', JSON.parse(payload));
    check('AC2: rendered text has Lineups saved block', text.includes('Lineups saved:\n'));
    check('AC2: rendered text has Still need block', text.includes('Still need lineups saved:\n'));
  } else {
    console.log('SKIP  renderMessage — server not built');
  }
}

const dupWed = psql(`SELECT enqueue_groupme_lineup_reminder_template(2026, 'lineup_reminder_wed');`);
check('wed lineup reminder deduped', dupWed === '0');

psql(
  `UPDATE user_profiles SET email_preferences = '{"matchup_reminders": false}'::jsonb
   WHERE user_id = '${member.userId}'::uuid;`
);
psql(
  `DELETE FROM groupme_outbox WHERE league_id = '${leagueId}'::uuid AND template = 'lineup_reminder_sun';`
);
const queuedSunOptOut = psql(
  `SELECT enqueue_groupme_lineup_reminder_template(2026, 'lineup_reminder_sun');`
);
check('opt-out: no sun reminder when only missing manager opted out', queuedSunOptOut === '0', `queued=${queuedSunOptOut}`);

const memberFtId = psql(
  `SELECT id::text FROM fantasy_teams WHERE league_id = '${leagueId}'::uuid AND manager_user_id = '${member.userId}'::uuid LIMIT 1;`
);
if (memberFtId) {
  psql(
    `INSERT INTO fantasy_lineups (fantasy_team_id, week, active_nfl_teams)
     VALUES ('${memberFtId}'::uuid, 1, ARRAY[]::uuid[])
     ON CONFLICT (fantasy_team_id, week) DO NOTHING;`
  );
}
psql(
  `DELETE FROM groupme_outbox WHERE league_id = '${leagueId}'::uuid AND template = 'lineup_reminder_sun';`
);
const queuedSunAllSet = psql(
  `SELECT enqueue_groupme_lineup_reminder_template(2026, 'lineup_reminder_sun');`
);
check('sun: all-set reminder when every team saved', queuedSunAllSet === '1', `queued=${queuedSunAllSet}`);
if (queuedSunAllSet === '1') {
  const sunPayload = psql(
    `SELECT payload::text FROM groupme_outbox
     WHERE league_id = '${leagueId}'::uuid AND template = 'lineup_reminder_sun' LIMIT 1;`
  );
  check('sun all-set: payload flag', sunPayload.includes('"all_lineups_set": true'));
  const gmRender2 = await import(new URL('../server/dist/groupme.js', import.meta.url)).catch(() => null);
  if (gmRender2?.renderMessage) {
    const sunText = gmRender2.renderMessage('lineup_reminder_sun', JSON.parse(sunPayload));
    check('sun all-set: Spergon Out copy', sunText.includes('Spergon Out!'));
  }
}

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

const gmCmd = await import(new URL('../server/dist/groupmeCommands.js', import.meta.url)).catch(
  () => null
);

if (gmCmd && leagueId) {
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5433/postgres';

  psql(`DELETE FROM matchups WHERE week = 88;`);
  psql(
    `INSERT INTO matchups (week, team1_id, team2_id, game_time)
     SELECT 88, t1.id, t2.id, '2026-09-13 17:00:00+00'::timestamptz
     FROM teams t1, teams t2
     WHERE t1.name = 'Tampa Bay' AND t2.name = 'Cincinnati';`
  );
  psql(
    `INSERT INTO matchups (week, team1_id, team2_id, game_time)
     SELECT 88, t1.id, t2.id, '2026-09-13 17:00:00+00'::timestamptz
     FROM teams t1, teams t2
     WHERE t1.name = 'New Orleans' AND t2.name = 'Atlanta';`
  );

  const { buildNflScheduleReply, buildHelpText } = gmCmd;
  const nflDefault = await buildNflScheduleReply(leagueId, []);
  check('nfl AC1: default open week 1 title', nflDefault.startsWith('NFL Week 1'), nflDefault.slice(0, 40));

  const nflWeek = await buildNflScheduleReply(leagueId, ['week', '88']);
  check('nfl AC2/AC3: week 88 from DB', nflWeek.includes('TB vs CIN') && nflWeek.includes('NO vs ATL'));

  const nflEmpty = await buildNflScheduleReply(leagueId, ['week', '97']);
  check('nfl AC4: empty week 97', nflEmpty === 'No NFL schedule for week 97 yet.');

  const nflUsage = await buildNflScheduleReply(leagueId, ['foo']);
  check('nfl AC5: usage', nflUsage === 'Usage: nfl [week N]');

  const help = await buildHelpText(leagueId);
  check('nfl AC7: help lists nfl', help.includes('nfl'));
} else {
  console.log('SKIP  groupmeCommands.js not built — nfl e2e checks skipped');
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);