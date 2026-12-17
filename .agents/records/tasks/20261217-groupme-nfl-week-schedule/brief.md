## Meta
date: 2026-12-17
spec-ref: tasks/20261217-groupme-nfl-week-schedule/spec.md
map-ref: 2026-12-16

## Intent
Add GroupMe `nfl` / `nfl week N` schedule reply (AC1–AC7).

## Changes Made

- `server/src/nflEspn.ts` — ESPN scoreboard fetch + abbr ↔ DB name maps for display codes.
- `server/src/nflScheduleFormat.ts` — `parseNflWeek`, `formatKickoffSlot`, `formatNflScheduleReply`.
- `server/src/groupmeCommands.ts` — `buildNflScheduleReply` (DB then ESPN fallback); help lists `nfl`.
- `server/src/groupmeCallback.ts` — public `nfl` verb handler.
- `server/src/nflKickoffs.ts` — reuse `fetchEspnNflWeek` / `fetchEspnCurrentNflWeek` (sync logic unchanged).
- `scripts/verify-groupme.mjs` — unit + DB-backed checks for nfl format and reply.
- `docs/groupme-bot-operational.md`, `~/wiki/projects/sickos-league/apis.md` — document command.

## Preserved / Out of Scope

- Fantasy `matchup`, cron/outbox, migrations, scores on slate, auto-broadcast.

## Contract Changes

- `POST /api/groupme/callback` — new accepted verb `nfl` (public); no API schema change.
- `buildHelpText` output includes `nfl`.

## Tests Added or Changed

- `verify-groupme.mjs`: `parseNflWeek`, `formatNflScheduleReply`, `buildNflScheduleReply`, help text.

## Spec Validation

| AC | pass/fail |
|----|-----------|
| AC1 | pass — default week title + verify |
| AC2 | pass — `week 88` from seeded DB |
| AC3 | pass — slot header once, no time on game lines |
| AC4 | pass — week 97 empty message |
| AC5 | pass — usage string |
| AC6 | pass — `buildNflScheduleReply` needs no link (same as scores) |
| AC7 | pass — help includes `nfl` |

## Regression Check

- `nflKickoffs` cron/boot — uses same ESPN payload shape; not affected.
- `matchup` / linked commands — routing unchanged for other verbs.
- GroupMe callback auth/rate limit — unchanged.

## Verify
Verify: green
```
verify: groupme-policy     PASS
verify: groupme-mention    PASS
verify: groupme-e2e        PASS
verify: groupme-callback-auth PASS
verify: RESULT green  (pass=4 fail=0 skipped=0 known=0)
```

## Changelog
Managers can `@bot nfl` for the full NFL week schedule grouped by ET kickoff window; data comes from synced `matchups` with ESPN fallback when the week is empty.

## Status
resolved