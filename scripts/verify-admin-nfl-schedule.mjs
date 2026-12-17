// Platform admin NFL week schedule endpoint (admin import reference panel).
// Run: node scripts/verify-admin-nfl-schedule.mjs
// Requires: API reachable; docker compose for admin grant.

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

function psql(sql) {
  return execSync('docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -t -A -f -', {
    input: sql,
    encoding: 'utf8',
  }).trim();
}

async function signup(label) {
  const email = `verify-admin-nfl-${label}-${Date.now()}@test.local`;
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

const user = await signup('user');
const denied = await api('/admin/nfl-week-schedule?week=1&season=2026', { token: user.token });
check('non-admin gets 403', denied.status === 403, `status ${denied.status}`);

const admin = await signup('admin');
try {
  psql(`UPDATE auth.users SET is_platform_admin = true WHERE id = '${admin.userId}';`);
} catch (e) {
  console.log('SKIP  db grant (docker compose db not up)');
  process.exit(failures > 0 ? 1 : 0);
}

const me = await api('/auth/me', { token: admin.token });
check('admin flag on /auth/me', me.user?.is_platform_admin === true);

const ok = await api('/admin/nfl-week-schedule?week=1&season=2026', { token: admin.token });
check('admin gets 200', ok.status === 200, `status ${ok.status}`);
check('payload has week/season', ok.week === 1 && ok.season === 2026);
check('source is db|espn|empty', ['db', 'espn', 'empty'].includes(ok.source), ok.source);
check('teamsPlaying array', Array.isArray(ok.teamsPlaying));
check('teamsNotPlaying array', Array.isArray(ok.teamsNotPlaying));
check('games array', Array.isArray(ok.games));
check('statsImported number', typeof ok.statsImported === 'number');

const bad = await api('/admin/nfl-week-schedule?week=99&season=2026', { token: admin.token });
check('invalid week 400', bad.status === 400, `status ${bad.status}`);

process.exit(failures > 0 ? 1 : 0);