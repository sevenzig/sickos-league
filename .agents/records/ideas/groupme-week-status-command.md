title: GroupMe league command for current week status (week)
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts
task:
created: 2026-12-16

## Why

Quick “what week are we in and how many lineups missing” without opening scores or standings. Low cost but omitted from v1 command set.

## What done looks like

Anyone in group sends `bq week`; bot replies with league name, current unlocked week number, count of fantasy teams without a saved lineup for that week, and lineups deep link.

## Open questions

(none)

## Notes

- Suggested in explore thread 2026-12-16; deferred.