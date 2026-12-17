## Meta
date: 2026-12-16
map-ref: 2026-12-16 (codebase-map.md)
adr-refs: none
audit-ids: SEC-01, SEC-02

## Requirement

Only requests that prove knowledge of a server-configured GroupMe callback secret may execute callback command handling; rate limits and command cooldown must not trust client-supplied `sender_id` alone.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| `GROUPME_CALLBACK_SECRET` | env string | ≥32 chars from CSPRNG in production | Unset in production → API refuses to start (same boot policy as other required prod secrets) |
| Callback URL (GroupMe config) | HTTPS URL | Must include secret per ops doc: path segment or query param agreed in implementation | Commissioner configures URL in GroupMe admin |
| `POST /api/groupme/callback` body | JSON (`text`, `group_id`, `sender_id`, `sender_type`, `system`, …) | Same as today for valid GroupMe posts | Missing/invalid secret → **401** before command logic; still avoid retry storms per AC3 |
| `req.ip` | string | From `trust proxy` | Used for rate limit + cooldown composite key |

**Secret delivery (chosen behavior):** Validate `Authorization: Bearer <GROUPME_CALLBACK_SECRET>` **or** query param `?token=<secret>` on the callback route (support both so proxies can strip query from logs). Reject if neither matches. Document that commissioners must paste the full URL including token into GroupMe.

## Outputs

| Output | Normal | Error |
|---|---|---|
| HTTP status | **401** when secret missing/wrong (no command side effects) | **200** `{ok:true}` for ignored messages (system, wrong group, no @mention) as today |
| Rate limit key | `req.ip` (and optionally `group_id` for per-league cap) | Not `body.sender_id` alone |
| Command cooldown key | `${group_id}:${sender_id}` only **after** secret validated; secondary cap per `req.ip` for link-guess abuse | Rotating fake `sender_id` cannot reset IP-level budget |
| Ops docs | `docs/groupme-bot-operational.md` Part 3 updated with secret URL + env | — |

## Invariants

- JWT, RPC allowlist, table allowlist unchanged.
- Legitimate GroupMe traffic with correct secret still gets **200** quickly; command behavior unchanged from interactive spec.
- `bot_token` never logged or returned in callback responses.
- No new data in callback responses beyond existing league-visible command text.

## Boundaries

- Do not change GroupMe outbound post format, outbox poller, or encrypt path.
- Do not require GroupMe platform to support unsigned extensions beyond URL/header secret (no hypothetical HMAC unless GroupMe documents one).
- Link code format/entropy is SEC-06 task unless this task only adds IP-level link-attempt budget.

## Acceptance Criteria

- **AC1:** Given wrong or missing callback secret, when POST body mimics `@bot standings` for a configured `group_id`, then response is **401**, no `groupme_outbox` / `replyGroupMeInLeague` call. *Check:* new `scripts/verify-groupme-callback-auth.mjs` or extend `verify-groupme.mjs`.*
- **AC2:** Given correct secret and valid mention, when `@bot standings`, then reply behavior matches pre-change (same as AC5 in interactive spec). *Check:* verify script with secret env.*
- **AC3:** Given wrong secret, when repeated POSTs, then GroupMe is not caused to retry indefinitely (401 is acceptable; document if GroupMe retries — prefer 401 only for bad secret, 200 for bad payload after auth). *Check:* manual note in ops + test.*
- **AC4:** Given correct secret, when attacker rotates `sender_id` each request, then per-IP rate limit still blocks sustained flood (<120/min aggregate per IP in prod). *Check:* unit test with mocked limiter or integration test.*
- **AC5:** Given correct secret, when `unlink` with victim `sender_id`, then only processes if request passed auth (does not expand trust). *Check:* AC1 + functional test.*
- **AC6:** `sh .agents/scripts/verify.sh --strict` green. *Check:* verify.*

## Risks

- **Commissioner misconfiguration** — wrong URL → bot silent; mitigate: admin test message docs mention callback URL check.
- **Secret in access logs** — query param leaks; mitigate: ops proxy redaction; prefer Bearer header where proxy allows.
- **401 retry storm from GroupMe** — if GroupMe retries 401s, bad secret could spam; mitigate: monitor; document header-based auth.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| `POST /api/groupme/callback` | Internet | Shared secret required; then existing `group_id` config lookup, mention parse, link rules | `GROUPME_CALLBACK_SECRET`; maps `sender_id` → user on link |
| Rate limit | Internet | IP-based (+ per-league optional); secret required first | — |

Attackers must not: trigger bot posts, consume link codes, or unlink others without the callback secret. They may still spam 401s (mitigate: IP rate limit on route).

## Efficiency Note

One constant-time secret compare per POST; O(1) config lookup unchanged. IP rate limit state in memory (existing pattern).

## Approval
status: approved