// Locked-week lineup edit persists matchup scores without finalize_week_scores.
//
// Run: node scripts/verify-lineup-auto-rescore.mjs
// Requires: docker compose stack up, migration 20251217000005 applied.

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = process.env.API_URL || 'http://localhost:3001/api';
const SEASON = 2026;
const WEEK = 1;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function api(pathname, { method, body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}${pathname}`, {
    method: method || (payload !== undefined ? 'POST' : 'GET'),
    headers,
    body: payload,
  });
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: { message: `Non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}` } };
  }
}

const rpc = (fn, args, token) => api(`/rpc/${fn}`, { body: args ?? {}, token });
const dbq = (query, token) => api('/db/query', { body: query, token });

function psql(sql) {
  execSync('docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -f -', {
    input: sql,
    stdio: ['pipe', 'ignore', 'inherit'],
  });
}

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const parserSource = fs.readFileSync(path.join(repoRoot, 'src', 'utils', 'csvParser.ts'), 'utf8');
const mapBlock = parserSource.slice(
  parserSource.indexOf('export const teamNameMap'),
  parserSource.indexOf('};', parserSource.indexOf('export const teamNameMap'))
);
const teamNameMap = {};
for (const m of mapBlock.matchAll(/'([A-Z]{2,3})':\s*'([^']+)'/g)) {
  teamNameMap[m[1]] = m[2];
}
const sortedNames = Object.values(teamNameMap).sort();
const scoreByName = new Map(sortedNames.map((n, i) => [n, 3 * i - 10]));

const stamp = Date.now();
const signup = await api('/auth/signup', {
  body: {
    email: `lineup-rescore-${stamp}@test.local`,
    username: `lr_${stamp}`.slice(0, 32),
    password: 'verify-test-password',
  },
});
check('auth: sign up', !!signup.token, signup.error?.message);
const token = signup.token;
const userId = signup.user?.id;
psql(`UPDATE auth.users SET is_platform_admin = true WHERE id = '${userId}';`);

const { data: nflTeams, error: teamsErr } = await dbq(
  {
    table: 'teams',
    action: 'select',
    select: 'uuid_id, name',
    filters: [{ op: 'eq', column: 'is_nfl', value: true }],
  },
  token
);
if (teamsErr) throw new Error(teamsErr.message);
const uuidByName = new Map(nflTeams.map((t) => [t.name, t.uuid_id]));

const { data: leagueId, error: leagueErr } = await rpc(
  'create_league',
  {
    league_name: `LineupRescore ${stamp}`,
    season: SEASON,
    teams_started_per_week: 2,
    owner_team_name: 'Owner FC',
  },
  token
);
check('create_league', !leagueErr && !!leagueId, leagueErr?.message);

psql(`
  INSERT INTO fantasy_teams (league_id, team_name)
  SELECT '${leagueId}', x.team_name
  FROM (VALUES
    ('T2'), ('T3'), ('T4'), ('T5'), ('T6'), ('T7'), ('T8')
  ) AS x(team_name);

  INSERT INTO fantasy_team_rosters (league_id, fantasy_team_id, nfl_team_id, draft_pick_number)
  SELECT '${leagueId}', ft.id, t.uuid_id, t.rn
  FROM (
    SELECT id, row_number() OVER (ORDER BY created_at, id) AS ft_rn
    FROM fantasy_teams WHERE league_id = '${leagueId}'
  ) ft
  JOIN (
    SELECT uuid_id, row_number() OVER (ORDER BY name) AS rn FROM teams WHERE is_nfl
  ) t ON ((t.rn - 1) % 8) + 1 = ft.ft_rn;
`);

const { error: schedErr } = await rpc('generate_league_schedule', { p_league_id: leagueId }, token);
check('generate_league_schedule', !schedErr, schedErr?.message);

const { data: teams } = await rpc('get_league_fantasy_teams', { p_league_id: leagueId }, token);
const ownerTeam = teams?.find((t) => t.team_name === 'Owner FC');
check('owner team exists', !!ownerTeam?.id);

const { data: rosters } = await rpc('get_league_rosters', { p_league_id: leagueId }, token);
const ownerNfl = (rosters || [])
  .filter((r) => r.fantasy_team_id === ownerTeam.id)
  .sort((a, b) => a.draft_pick_number - b.draft_pick_number)
  .map((r) => r.nfl_team_id);
check('owner roster has 4 NFL teams', ownerNfl.length === 4, `got ${ownerNfl.length}`);

await dbq(
  {
    table: 'game_stats',
    action: 'delete',
    filters: [
      { op: 'eq', column: 'week', value: WEEK },
      { op: 'eq', column: 'season', value: SEASON },
    ],
  },
  token
);
const { error: statsErr } = await dbq(
  {
    table: 'game_stats',
    action: 'insert',
    values: sortedNames.map((name) => ({
      team_abbr: name,
      week: WEEK,
      season: SEASON,
      final_score: scoreByName.get(name),
    })),
  },
  token
);
check('game_stats week 1', !statsErr, statsErr?.message);

async function setLineup(teamId, nflIds) {
  const { error } = await rpc(
    'set_fantasy_lineup',
    { p_fantasy_team_id: teamId, p_week: WEEK, p_active_nfl_teams: nflIds },
    token
  );
  if (error) throw new Error(error.message);
}

for (const team of teams) {
  const roster = (rosters || [])
    .filter((r) => r.fantasy_team_id === team.id)
    .sort((a, b) => a.draft_pick_number - b.draft_pick_number)
    .map((r) => r.nfl_team_id);
  await setLineup(team.id, roster.slice(0, 2));
}
check('initial lineups saved', true);

const { error: lockErr } = await rpc(
  'toggle_week_lock',
  { p_league_id: leagueId, p_week_number: WEEK, p_lock_state: true },
  token
);
check('week locked', !lockErr, lockErr?.message);

const { data: finalized, error: finErr } = await rpc(
  'finalize_week_scores',
  { p_week: WEEK, p_season: SEASON },
  token
);
check('finalize_week_scores', !finErr && finalized >= 4, finErr?.message ?? `got ${finalized}`);

function sumScore(nflIds) {
  let s = 0;
  for (const id of nflIds) {
    const name = [...uuidByName.entries()].find(([, u]) => u === id)?.[0];
    s += scoreByName.get(name) ?? 0;
  }
  return s;
}

const { data: schedBefore } = await rpc(
  'get_league_schedule',
  { p_league_id: leagueId, p_week: WEEK },
  token
);
const ownerMatch = schedBefore?.find(
  (m) => m.fantasy_team1_id === ownerTeam.id || m.fantasy_team2_id === ownerTeam.id
);
check('owner matchup finalized', ownerMatch?.is_complete, undefined);
const scoreBefore =
  ownerMatch.fantasy_team1_id === ownerTeam.id
    ? Number(ownerMatch.team1_score)
    : Number(ownerMatch.team2_score);

const altStarters = [ownerNfl[2], ownerNfl[3]];
const expectedAfter = sumScore(altStarters);
check('expected score changes', scoreBefore !== expectedAfter, `${scoreBefore} -> ${expectedAfter}`);

await setLineup(ownerTeam.id, altStarters);

const { data: schedAfter } = await rpc(
  'get_league_schedule',
  { p_league_id: leagueId, p_week: WEEK },
  token
);
const ownerMatchAfter = schedAfter?.find(
  (m) => m.fantasy_team1_id === ownerTeam.id || m.fantasy_team2_id === ownerTeam.id
);
const scoreAfter =
  ownerMatchAfter.fantasy_team1_id === ownerTeam.id
    ? Number(ownerMatchAfter.team1_score)
    : Number(ownerMatchAfter.team2_score);

check(
  'lineup edit on locked week updates persisted score without re-finalize',
  ownerMatchAfter?.is_complete && scoreAfter === expectedAfter,
  `scoreAfter=${scoreAfter} expected=${expectedAfter}`
);

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);