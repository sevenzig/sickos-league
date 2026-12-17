## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none
audit-ids: SEC-03

## Requirement

The API process must not serve traffic with a missing, empty, or well-known default `JWT_SECRET`.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| `JWT_SECRET` | env string | Non-empty; not equal to `local-dev-secret-change-me` when `NODE_ENV=production` | Boot fails with stderr message naming `JWT_SECRET` |
| `NODE_ENV` | string | `production` in server Dockerfile / prod compose | development may use explicit compose-provided secret only |
| Dev compose | `docker-compose.yml` | Continues to set `JWT_SECRET: local-dev-secret-change-me` in **environment** | Code must not embed fallback string as signing key |

## Outputs

| Output | Normal | Error |
|---|---|---|
| API boot | Reads secret once at module load; signs/verifies with env value only | `process.exit(1)` or throw before `listen` if invalid |
| Local dev | `docker compose up` works with compose-injected dev secret | Bare `node dist/index.js` without env fails loudly |

## Invariants

- JWT payload shape `{ sub, email, is_platform_admin }`, 30d TTL unchanged.
- `docker-compose.prod.yml` `${JWT_SECRET:?set JWT_SECRET}` unchanged.
- No change to RLS or RPC auth model.

## Boundaries

- Do not rotate tokens or change cookie/storage (SEC-12).
- Do not add JWT key rotation / JWKS in this task.

## Acceptance Criteria

- **AC1:** Given `NODE_ENV=production` and unset `JWT_SECRET`, when `main()` runs, then process exits before listening. *Check:* unit test or script.*
- **AC2:** Given `JWT_SECRET=local-dev-secret-change-me` and `NODE_ENV=production`, when boot, then exit. *Check:* same.*
- **AC3:** Given compose dev `JWT_SECRET=local-dev-secret-change-me` and `NODE_ENV=development`, when boot, then API listens and login works. *Check:* manual / docker.*
- **AC4:** Given no env var and no code fallback, when attacker forges HS256 with guessable secret, then N/A — server never started. *Check:* code review — no `\|\| 'local-dev...'` in auth module.*
- **AC5:** `verify.sh --strict` green. *Check:* verify.*

## Risks

- **Dev friction** — developers running server without compose forget secret; mitigate: document in `server/.env.example` with required key.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| All Bearer routes | Anyone if secret weak | Strong mandatory `JWT_SECRET` | JWT secret |

Forged tokens must not verify when operators follow prod deploy checklist.

## Efficiency Note

No runtime cost beyond one env check at startup.

## Approval
status: approved