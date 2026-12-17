// GroupMe policy checks (no live API). Run: node scripts/verify-groupme-policy.mjs
// Skips gracefully when Docker/db is unavailable.

import { execSync } from 'node:child_process';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function dockerAvailable() {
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

function psql(sql) {
  return execSync('docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -t -A -f -', {
    input: sql,
    encoding: 'utf8',
  }).trim();
}

console.log('--- GroupMe policy (DB) ---');

if (!dockerAvailable()) {
  console.log('SKIP  docker/db not available — policy checks skipped');
  process.exit(0);
}

const tables = psql(
  `SELECT COUNT(*)::text FROM information_schema.tables
   WHERE table_schema = 'public'
     AND table_name IN ('league_groupme_config', 'groupme_outbox', 'groupme_link_codes', 'groupme_user_links');`
);
check('tables exist', tables === '4');

const revokeAuthed = psql(
  `SELECT COUNT(*)::text FROM information_schema.table_privileges
   WHERE grantee = 'authenticated'
     AND table_name IN ('league_groupme_config', 'groupme_outbox', 'groupme_link_codes', 'groupme_user_links');`
);
check('authenticated has no table privileges on secrets/outbox/links', revokeAuthed === '0');

const enqueueRevoked = psql(
  `SELECT COUNT(*)::text FROM information_schema.routine_privileges
   WHERE routine_name = 'enqueue_groupme_lineup_reminder_template'
     AND grantee = 'authenticated'
     AND privilege_type = 'EXECUTE';`
);
check('enqueue_groupme_lineup_reminder_template not granted to authenticated', enqueueRevoked === '0');

const saveSig = psql(
  `SELECT COUNT(*)::text FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'save_league_groupme_config'
     AND p.pronargs = 4;`
);
check('save_league_groupme_config has 4 args (no token param)', saveSig === '1');

console.log(failures === 0 ? '\nAll policy checks passed.' : `\n${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);