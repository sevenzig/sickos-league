// Mention parser checks (AC7). Run: node scripts/verify-groupme-mention.mjs

function messageMentionsBot(text, botName) {
  const name = botName.trim();
  if (!name) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`@${escaped}(?:\\b|\\s|$)`, 'i');
  return re.test(text);
}

function parseCommandLine(text, botName) {
  let rest = text.trim();
  const name = botName.trim();
  if (name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^@${escaped}\\s*`, 'i');
    rest = rest.replace(re, '').trim();
  }
  return rest;
}

let failures = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures++;
}

check('mentions bot', messageMentionsBot('@BQBLBot roster', 'BQBLBot'));
check('ignores plain text', !messageMentionsBot('hello roster', 'BQBLBot'));
check('parses command', parseCommandLine('@BQBLBot link ABC123', 'BQBLBot') === 'link ABC123');

process.exit(failures === 0 ? 0 : 1);