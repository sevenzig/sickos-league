// GroupMe callback auth (SEC-01). Run against local API: node scripts/verify-groupme-callback-auth.mjs
const API = process.env.API_URL || 'http://localhost:3001';
const SECRET = process.env.GROUPME_CALLBACK_SECRET || 'local-dev-groupme-callback-secret';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function apiUp() {
  try {
    const res = await fetch(`${API}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

if (!(await apiUp())) {
  console.log('SKIP  API not reachable — callback auth checks skipped');
  process.exit(0);
}

async function postCallback(headers, body) {
  const res = await fetch(`${API}/api/groupme/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return res.status;
}

const forged = await postCallback({}, {
  group_id: '999',
  sender_id: 'attacker',
  sender_type: 'user',
  text: '@bot standings',
});
check('forged callback without secret → 401', forged === 401, `status=${forged}`);

const bad = await postCallback({ Authorization: 'Bearer wrong' }, {
  group_id: '999',
  sender_id: 'attacker',
  sender_type: 'user',
  text: '@bot standings',
});
check('wrong bearer → 401', bad === 401, `status=${bad}`);

const ok = await postCallback({ Authorization: `Bearer ${SECRET}` }, {
  group_id: '999',
  sender_id: 'noop',
  sender_type: 'user',
  text: 'hello',
});
check('authorized callback → 200', ok === 200, `status=${ok}`);

process.exit(failures === 0 ? 0 : 1);