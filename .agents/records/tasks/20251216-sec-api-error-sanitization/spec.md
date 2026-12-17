## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-10

## Requirement

HTTP **500** responses must not include raw internal error messages; clients receive a stable generic body while servers log details.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| Unhandled `Error` | any | Caught by Express error middleware | — |
| Intentional 4xx | routes | Keep existing safe `error.message` strings aimed at users | — |
| `NODE_ENV` | | `development` may include `message` detail **only** if `EXPOSE_ERROR_DETAILS=1` (default off even in dev) | Prod never exposes |

## Outputs

| Output | Normal | Error |
|---|---|---|
| JSON 500 | `{ error: { message: 'Internal server error' } }` (exact string in implementation) | Same; `console.error` + Sentry capture with full stack |
| `invites.ts` catch | 500 generic; no `err.message` to client | Log server-side |

## Invariants

- 400/401/403/404/409 user-facing messages on auth and validation unchanged.
- RPC/table 400 PG messages may still surface SQL `RAISE EXCEPTION` text — **out of scope** unless trivial to map; note in review.

## Boundaries

- No change to error monitoring shape beyond existing Sentry.
- Do not wrap every route in try/catch — central handler only plus invites fix.

## Acceptance Criteria

- **AC1:** Given handler throws `Error('relation "secret" does not exist')`, when request completes, then status 500 and body message is generic. *Check:* test with throw route or mock.*
- **AC2:** Given invites DB failure, when GET `/api/invites/X`, then 500 generic. *Check:* test/mock.*
- **AC3:** Given login wrong password, when POST login, then still 401 with safe message. *Check:* regression test.*
- **AC4:** Server logs still contain full error. *Check:* manual/log capture in test.*
- **AC5:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **Harder local debugging** — use logs/Sentry; optional dev flag.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| Any route 500 | Anyone | Generic response | No schema leak |

## Efficiency Note

None.

## Approval
status: approved