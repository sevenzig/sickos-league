title: Authenticate GroupMe callback webhooks and rate-limit by client IP
status: shipped
task: tasks/20251216-sec-groupme-callback-auth
kind: audit-finding
source: audit 20251216-security
severity: high
risk-paths: server/src/groupmeCallback.ts
created: 2026-12-16

## Why

`POST /api/groupme/callback` trusts the JSON body. An attacker who knows or guesses a league `group_id` can forge callbacks: trigger bot spam (`standings`, `scores`), run `unlink` against arbitrary `sender_id` values, and guess link codes faster by rotating fake `sender_id` values to evade cooldown and rate limits.

## What done looks like

- Callback requests are rejected unless they present a server-configured secret (header or query) or GroupMe-supported signature, documented in ops.
- Rate limit and command cooldown use `req.ip` (or a verified sender id), not unauthenticated body fields.
- A test or verify script proves forged bodies without the secret receive 401/403 and do not enqueue GroupMe replies.

## Open questions

- Does GroupMe document a callback signing model for bot callbacks, or is a shared URL secret the only option?

## Notes

Evidence: `groupmeCallbackRouter.post('/callback', callbackLimiter, ...)` — no auth middleware; `keyGenerator` and `onCooldown` use `body.sender_id`.