title: Return generic messages on HTTP 500 from the API
status: shipped
task: tasks/20251216-sec-api-error-sanitization
kind: audit-finding
source: audit 20251216-security
severity: medium
risk-paths: server/src/index.ts, server/src/invites.ts
created: 2026-12-16

## Why

The global Express error handler serializes `err.message` to clients. Database and internal errors can expose schema, constraint names, or paths. `invites.ts` does the same on catch.

## What done looks like

- Clients receive a stable generic body on 500; full detail logs server-side (and Sentry when configured).
- Intentional 4xx handlers may keep safe user-facing messages.

## Open questions

- None.

## Notes

Evidence: `res.status(500).json({ error: { message: err.message || ... } })` in `index.ts` and `invites.ts`.