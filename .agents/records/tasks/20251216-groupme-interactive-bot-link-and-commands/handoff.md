## Meta
date: 2026-12-16
task: 20251216-groupme-interactive-bot-link-and-commands
spec-ref: spec.md (2026-12-16, approved)
review-ref: review.md (2026-12-16, PASS)
map-ref: 2026-12-16 (stale — drift in brief.md not folded into codebase-map)

## Problem

GroupMe integration v1 only broadcast Thursday lineup reminders and post-finalize scores. Managers could not query roster, matchup, lineups, scores, or standings from chat, and could not tie GroupMe identity to their BQBL account safely.

## Root Cause or Design

Outbound-only bot posts with no `callback_url` and no link store. Product chose app-first link codes, @bot-name command parsing, Wed/Sun league-wide missing-lineup reminders, and matchup fallback to last finalized week when the current week has no scores.

## Changes Made

- Migration `20241031000055_groupme_interactive.sql`: `groupme_link_codes`, `groupme_user_links`, `bot_name`, templates `lineup_reminder_wed`/`sun`, `enqueue_groupme_lineup_reminder_template`, `_groupme_missing_managers_list`, `_groupme_config_ready` requires `bot_name`.
- HTTP: `POST /api/groupme/callback`; `POST /api/leagues/:id/groupme/link-code`; `PUT .../groupme/config` requires `bot_name` when enabled.
- Server modules: `groupmeCallback.ts`, `groupmeCommands.ts`, `groupmeMention.ts`, `groupmeLink.ts`; `email.ts` Wed/Sun crons, Thursday GroupMe enqueue removed.
- UI: League Admin bot name + callback docs; Lineups “Get link code”.
- Verify: `verify-groupme-mention.mjs`; policy/e2e script updates; `docs/ops.md`.

## Preserved / Out of Scope

Email Thursday `enqueue_lineup_reminders`; `week_scores` after `platform_finalize_week`; per-manager @mentions; kickoff-window reminders; Discord/Slack; chat-only registration.

## Decisions

| Chosen | Rejected | Why |
|--------|----------|-----|
| App link code + `@BotName link` | Pick team in chat without login | Prevents spoofing |
| @mention-only commands | `bq`/`!` prefix on all messages | User choice; less noise in busy groups |
| Wed 9:00 ET + Sun 9:00 ET GroupMe reminders | Thu GroupMe + TNF/Fri/Sat windows (v1) | User choice; kickoff-window deferred to idea |
| League-wide missing list in reminders | Subset by roster kickoff window | User choice |
| `matchup` falls back to last finalized week | Pending-only current week | User choice |
| `scores`/`standings` without link | — | League-public data |

## Open Questions

- Full `verify-groupme.mjs` e2e with live API + migration 000055 on a running stack (script skips when Docker DB is down).
- Production GroupMe bots must be recreated or updated with `callback_url` pointing at public API; not automated in app.
- Existing leagues with GroupMe enabled need `bot_name` saved before `_groupme_config_ready` passes.
- Codebase map not incrementally updated for new entry points (drift logged in brief).

## Status

pending verification

## Map State

stale — `POST /api/groupme/callback`, link-code route, Wed/Sun crons, security surface callback not in map changelog

## Commit

not committed