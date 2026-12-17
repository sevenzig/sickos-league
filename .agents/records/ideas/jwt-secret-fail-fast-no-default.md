title: Fail API startup when JWT_SECRET is missing or is the dev default
status: shipped
task: tasks/20251216-sec-jwt-secret-fail-fast
kind: audit-finding
source: audit 20251216-security
severity: high
risk-paths: server/src/auth.ts
created: 2026-12-16

## Why

`JWT_SECRET` defaults to `local-dev-secret-change-me`. Any API instance started without a real secret accepts attacker-forged bearer tokens for arbitrary `sub` / `is_platform_admin` claims until RLS stops them — but auth middleware would attach the forged identity.

## What done looks like

- On boot, if `NODE_ENV=production` or `JWT_SECRET` is unset/equals the documented dev default, the process exits with a clear error.
- Local docker-compose keeps an explicit dev secret in compose env only, not in code fallback.
- Documented in deploy/ops alongside `docker-compose.prod.yml`.

## Open questions

- Should dev machines use a fixed compose-only secret vs. generating one per `docker compose up`?

## Notes

Evidence: `server/src/auth.ts` line 8.