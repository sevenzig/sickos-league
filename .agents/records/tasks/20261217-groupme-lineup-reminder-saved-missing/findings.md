## Meta
date: 2026-12-17
spec-ref: spec.md
map-ref: 2026-12-16

## Symptom / Attachment Point
GroupMe Wed/Sun lineup reminders omitted managers who already saved; production reports no post when cron/enqueue skip conditions hit (audit GM-LR-01–05).

## Intended Behavior
Per spec: dual lists in payload and chat; per-league open week at enqueue; `NFL_SEASON_YEAR` for GroupMe cron.

## Root Cause
Enqueue SQL only computed `_groupme_missing_managers_list`; `renderMessage` only printed missing line. Cron passed global `MIN(week)` and calendar year into a 3-arg SQL function keyed on that single week.

Confidence: high (audit + code trace).

## Competing Hypotheses
- Poller/send failure — ruled out for copy gap; separate ops issue for “no post”.
- Test post works but reminders don’t — `bot_name` / skip rules remain ops checklist item.

## Blast Radius
- `db/migrations/20251217000003_groupme_lineup_reminder_status.sql` — new helper, replaced `enqueue_groupme_lineup_reminder_template` signature.
- `server/src/groupme.ts` — `renderMessage` export + copy.
- `server/src/email.ts` — GroupMe cron SQL args + season constant.
- `scripts/verify-groupme.mjs` — fixture + AC assertions.
- `docs/groupme-bot-operational.md` — message shape.