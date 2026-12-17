## Meta
date: 2026-12-16
spec-ref: spec.md (approved)
map-ref: 2026-12-16

## Symptom / Attachment Point

Shipped GroupMe v1 only posts outbound reminders and scores. Interactive commands and app-first linking attach at `server/src/groupme.ts` outbox poller, `server/src/email.ts` cron, and new `POST /api/groupme/callback` + link-code HTTP routes.

## Intended Behavior

Managers @mention bot → personal/league commands; Wed/Sun GroupMe lineup reminders; Thursday GroupMe enqueue removed; commissioners configure `bot_name` + callback URL.

## Root Cause

(n/a — feature)

## Competing Hypotheses

(n/a)

## Blast Radius

- `server/src/groupme*.ts`, `email.ts`, `index.ts`, `leagueGroupme.ts` — GroupMe path
- `db/migrations/20241031000055_*` — schema, enqueue template SQL
- `src/pages/LeagueAdmin.tsx`, `LeagueLineups.tsx`, `multiLeagueApi.ts` — UI/API client
- `scripts/verify-groupme*.mjs`, `docs/ops.md`