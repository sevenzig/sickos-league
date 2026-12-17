## Meta
date: 2026-12-17
spec-ref: tasks/20261217-groupme-nfl-week-schedule/spec.md
map-ref: 2026-12-16

## Symptom / Attachment Point

GroupMe callback (`groupmeCallback.ts`) had no verb for NFL slate; ESPN fetch lived only in `nflKickoffs.ts` writing `matchups.game_time`.

## Intended Behavior

Public `nfl` command returns slot-grouped schedule text from DB with optional ESPN fallback.

## Root Cause
n/a (feature)

## Competing Hypotheses
n/a

## Blast Radius

- `server/src/groupmeCommands.ts` — new reply builder
- `server/src/groupmeCallback.ts` — route `nfl` before link-gated branch
- `server/src/nflEspn.ts` — new shared ESPN/map module
- `server/src/nflScheduleFormat.ts` — parse/format pure functions
- `server/src/nflKickoffs.ts` — import shared ESPN fetch (behavior unchanged)
- `scripts/verify-groupme.mjs` — AC tests
- `docs/groupme-bot-operational.md`, wiki apis.md