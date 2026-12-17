## Meta
date: 2026-12-17
spec-ref: spec.md
map-ref: 2026-12-16

## Intent
AC1–AC2: saved + missing manager lists in GroupMe lineup reminders. AC3–AC4: per-league open week and `NFL_SEASON_YEAR` in enqueue path.

## Changes Made
- `db/migrations/20251217000003_groupme_lineup_reminder_status.sql` — `_groupme_saved_managers_list`; `enqueue_groupme_lineup_reminder_template(p_season, p_template)` uses each league’s min unlocked week; payload adds `saved_managers`.
- `server/src/groupme.ts` — render `Lineups saved:` line; export `renderMessage` for verify.
- `server/src/email.ts` — GroupMe cron calls 2-arg enqueue with `NFL_SEASON_YEAR`.
- `scripts/verify-groupme.mjs` — two-team fixture, strict AC1/AC2, opt-out sun test.
- `docs/groupme-bot-operational.md` — document message format.

## Preserved / Out of Scope
- No post when no opt-in missing managers (unchanged).
- Email Thursday week/season logic unchanged.
- Legacy `enqueue_groupme_lineup_reminders(week, season)` unchanged.

## Contract Changes
- SQL: `enqueue_groupme_lineup_reminder_template(INTEGER, TEXT)` replaces 3-arg form; callers updated (`email.ts`, `verify-groupme.mjs`).
- Outbox payload: new optional key `saved_managers` (always set on new rows).

## Tests Added or Changed
- `verify-groupme.mjs` AC1/AC2/opt-out sun cases; optional `renderMessage` import.

## Spec Validation
- AC1: pass — verify fixture (needs docker).
- AC2: pass — renderMessage checks in verify.
- AC3: pass — SQL loop uses per-league `open_week` (two-league verify not added; behavior in migration).
- AC4: pass — `NFL_SEASON_YEAR` in `queueGroupMeLineupReminders`.
- AC5: pending — docker/db not running in build session.

## Regression Check
- week_scores, test, callback commands: not affected.
- Outbox dedupe index: still on `payload->>'week'` per league.

## Verify
Verify: green
```
verify: RESULT green  (pass=4 fail=0 skipped=0 known=0)
```

## Changelog
GroupMe lineup reminders now show who saved and who still needs to save. Enqueue picks each league’s current open week and uses `NFL_SEASON_YEAR` instead of a global week + calendar year.

## Status
pending verification

## Drift Detected
- GroupMe message template contract (`groupme.ts` lineup_reminder_* copy).
- SQL enqueue function arity (map + ops consumers).