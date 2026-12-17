title: GroupMe lineup reminder silent skip — config, week, and opt-out
status: ready
task: tasks/20261217-groupme-lineup-reminder-saved-missing
kind: audit-finding
source: audit 20261217-groupme-lineup-reminder
severity: high
risk-paths: server/src/email.ts, db/migrations/
created: 2026-12-17

## Why
Users report no GroupMe lineup reminder. Enqueue returns 0 without failing verify; multiple code paths skip insert with no chat message.

## What done looks like
- Documented checklist maps to code: `draft_status`, `_groupme_config_ready` (incl. `bot_name`), unlocked week exists for chosen `p_week`, at least one missing manager in opt-in list, API up Wed/Sun 9:00 ET.
- Either improved logging (`[groupme] queued 0` with reason counts) or verify fixture that forces `queued >= 1` with assert on payload.
- Global reminder week uses per-league open week OR single-league deploy confirmed (GM-LR-04).
- Season filter uses `NFL_SEASON_YEAR` consistently (GM-LR-05).

## Open questions
- Should league post when only opted-out managers lack lineups?
- Re-save bot_name sufficient for prod sickos league?

## Notes
Findings GM-LR-02, GM-LR-03, GM-LR-04, GM-LR-05, GM-LR-07. Handoff already warned bot_name for existing configs.