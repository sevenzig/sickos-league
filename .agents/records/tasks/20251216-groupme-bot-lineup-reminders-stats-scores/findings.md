## Meta
date: 2026-12-16
spec-ref: spec.md (approved)
map-ref: 2026-12-16

## Symptom / Attachment Point
No GroupMe integration; lineup reminders only via `email_outbox` (`server/src/email.ts` Thursday cron → `enqueue_lineup_reminders`). Scores visible in app after `platform_finalize_week` only.

## Intended Behavior
Per spec AC1–AC7: league-scoped GroupMe config, outbox worker, Thursday reminders with start counts, idempotent score posts on finalize.

## Root Cause
n/a (feature)

## Competing Hypotheses
n/a

## Blast Radius
- `db/migrations/20241031000053_groupme_integration.sql` — new tables, `platform_finalize_week` + enqueue functions
- `server/src/groupme.ts`, `leagueGroupme.ts`, `email.ts`, `index.ts`, `rpc.ts`
- `src/pages/LeagueAdmin.tsx`, `src/utils/multiLeagueApi.ts`
- `scripts/verify-groupme.mjs`, `.agents/config` VERIFY