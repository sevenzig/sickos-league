title: GroupMe bot command for last finalized matchup (matchup last)
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts (callback handler)
task:
created: 2026-12-16

## Why

During an open week, managers may want their most recent scored H2H in chat without ambiguous “current week pending” replies. v1 `matchup` already falls back to the last finalized week when the current week has no scores; this idea is an **explicit** `matchup last` alias only if UX still needs it.

## What done looks like

Linked user sends `matchup last` (or alias); bot replies with the latest week where their `league_matchups` row is complete with scores: opponent name, both fantasy scores, W/L/T if applicable.

## Open questions

(none)

## Notes

- **Blocked by:** `groupme-interactive-bot-link-and-commands` callback + link flow.
- Parent: explore thread 2026-12-16; explicit v1 defer.