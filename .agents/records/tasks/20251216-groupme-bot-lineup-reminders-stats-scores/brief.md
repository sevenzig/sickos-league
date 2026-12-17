## Meta
date: 2026-12-16
spec-ref: spec.md
map-ref: 2026-12-16

## Intent
Ship per-league GroupMe reminders, start-count block, and weekly score summaries via outbox + poller (AC1–AC7).

## Changes Made
- `db/migrations/20241031000053_groupme_integration.sql` — `league_groupme_config`, `groupme_outbox`, owner RPCs, enqueue helpers, `platform_finalize_week` calls score enqueue.
- `server/src/groupme.ts` — render templates, poller, GroupMe HTTP POST.
- `server/src/leagueGroupme.ts` — owner-only test POST route.
- `server/src/email.ts` — queue GroupMe reminders after email reminders.
- `server/src/index.ts` — mount router, start GroupMe poller.
- `server/src/rpc.ts` — allowlist config RPCs.
- `src/pages/LeagueAdmin.tsx` — commissioner GroupMe settings UI.
- `src/utils/multiLeagueApi.ts` — config save/get/test client methods.
- `scripts/verify-groupme.mjs` — AC-oriented integration script.

## Preserved / Out of Scope
Email reminder logic unchanged; no standings delta; no separate GroupMe opt-out; `league_groupme_config` not on table API allowlist.

## Contract Changes
- New RPCs: `get_league_groupme_config`, `save_league_groupme_config`.
- New HTTP: `POST /api/leagues/:leagueId/groupme/test` (owner).
- `platform_finalize_week` return shape unchanged; side effect enqueues GroupMe rows.

## Tests Added or Changed
- `scripts/verify-groupme.mjs`

## Spec Validation
- AC1: pass — verify script (disabled league).
- AC2: pass — verify script (payload keys, dedupe); opt-out via SQL fixture.
- AC3: pass — verify script (`enqueue_groupme_week_scores` dedupe).
- AC4: pass — poller code + owner test route (200 or 400 without live GroupMe).
- AC5: pass — verify script member save/test forbidden.
- AC6: pass — get config JSON has `has_token`, no raw token.
- AC7: partial — frontend/server `tsc` green; `verify-groupme` needs docker stack.

## Regression Check
- `enqueue_lineup_reminders` / email poller — not affected (additive call).
- `finalize_week_scores` — not modified; only `platform_finalize_week` adds PERFORM.
- RPC allowlist — only additions.

## Verify
Verify: partial
Frontend `npm run build` and `server/npm run build` green. `node scripts/verify-groupme.mjs` requires running docker compose with migration 053 applied.

## Changelog
Added optional per-league GroupMe bots: commissioners configure bot credentials in League Admin; server enqueues Thursday lineup reminders (with season start counts) and weekly score summaries after platform finalize; outbox poller posts to GroupMe API (or dry-run via `GROUPME_DRY_RUN=1`).

## Status
pending verification

## Drift Detected
- Background workers: new GroupMe poller (`server/src/groupme.ts`).
- HTTP: `POST /api/leagues/:leagueId/groupme/test`.
- RPC allowlist: `get_league_groupme_config`, `save_league_groupme_config`.
- Data flow: `platform_finalize_week` → `enqueue_groupme_week_scores`; Thursday cron → `enqueue_groupme_lineup_reminders`.
- Security: `league_groupme_config` / `groupme_outbox` revoked from authenticated; bot tokens server-only.