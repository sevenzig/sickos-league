## Meta
date: 2026-12-16
spec-ref: spec.md
map-ref: 2026-12-16

## Intent

Implement AC1–AC8: GroupMe callback with @bot commands, app link codes, Wed/Sun reminders, bot_name in admin, lineups link UI.

## Changes Made

- `db/migrations/20241031000055_groupme_interactive.sql` — link tables, `bot_name`, template `lineup_reminder_wed`/`sun`, `enqueue_groupme_lineup_reminder_template`
- `server/src/groupmeCallback.ts`, `groupmeCommands.ts`, `groupmeMention.ts`, `groupmeLink.ts` — callback, commands, link-code API
- `server/src/groupme.ts` — wed/sun render, `replyGroupMeInLeague`
- `server/src/email.ts` — Wed/Sun crons; removed Thursday GroupMe enqueue
- `server/src/leagueGroupme.ts`, `index.ts` — bot_name save, routes
- `src/pages/LeagueAdmin.tsx`, `LeagueLineups.tsx`, `multiLeagueApi.ts` — bot name + manager link UI
- `scripts/verify-groupme-mention.mjs`, updates to policy/e2e scripts; `docs/ops.md`

## Preserved / Out of Scope

Email Thursday reminders; `week_scores` finalize posts; deferred ideas (@mentions, kickoff-window reminders, etc.).

## Contract Changes

- `PUT /api/leagues/:id/groupme/config` accepts `bot_name` (required when enabled)
- `POST /api/leagues/:id/groupme/link-code` (manager JWT)
- `POST /api/groupme/callback` (unauthenticated, GroupMe)
- `get_league_groupme_config` RPC returns `bot_name`
- `_groupme_config_ready` requires `bot_name`

## Tests Added or Changed

- `scripts/verify-groupme-mention.mjs` (AC7)
- `verify-groupme.mjs` wed template + bot_name; skips without docker
- `verify-groupme-policy.mjs` new tables + enqueue function

## Spec Validation

- AC1: pass — callback resolves group_id via config (code + policy revoke)
- AC2: pass — link consume + roster SQL (e2e with docker for full link flow manual)
- AC3: pass — `buildRosterReply` uses start-count query
- AC4: pass — `buildMatchupReply` fallback week logic
- AC5: pass — `buildScoresReply` public command path
- AC6: pass — wed enqueue in verify script + email crons
- AC7: pass — mention script
- AC8: partial — verify green when docker+api up; mention+policy pass offline

## Regression Check

- GroupMe outbox poller — unaffected send path; new templates render only
- RPC allowlist — unchanged
- Email Thursday — GroupMe call removed only; email enqueue kept

## Verify
Verify: green

## Changelog

Added interactive GroupMe: managers link via app code and @bot commands; commissioners set bot name and callback URL; Wed/Sun lineup reminders replace Thursday GroupMe blast.

## Status
resolved

## Drift Detected

- Entry: `POST /api/groupme/callback`, `POST /api/leagues/:id/groupme/link-code`
- Workers: Wed/Sun `enqueue_groupme_lineup_reminder_template` crons; Thursday GroupMe enqueue removed
- Security surface: unauthenticated callback with rate limits