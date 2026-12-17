title: GroupMe linked command for next lineup deadline (deadline)
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts, db/migrations/ (read matchups / rosters)
task:
created: 2026-12-16

## Why

Managers want “when do I need to save by” based on their roster’s kickoffs and per-team freeze rules. Useful alongside `lineup` but cut from interactive v1 scope.

## What done looks like

Linked user sends `bq deadline`; bot replies with the next `matchups.game_time` among their four roster NFL teams for the current BQBL week that is still in the future (ET), or “lineup saved / no upcoming kickoffs” when applicable.

## Open questions

(none)

## Notes

- Suggested in explore thread 2026-12-16; deferred with other chat extras.