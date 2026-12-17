title: GroupMe lineup reminder lists saved and missing managers
status: ready
task: tasks/20261217-groupme-lineup-reminder-saved-missing
kind: audit-finding
source: audit 20261217-groupme-lineup-reminder
severity: critical
risk-paths: server/src/groupme.ts, db/migrations/
created: 2026-12-17

## Why
Managers want the Wed/Sun “set lineups” GroupMe post to show league status: who already saved and who still needs to. Shipped copy only names missing managers.

## What done looks like
- Wed/Sun reminder text includes two lines (or equivalent): managers/teams with a `fantasy_lineups` row for the reminder week, and those without (respecting existing `matchup_reminders` rules for who is named in the “still need” list unless product says otherwise).
- Payload and `renderMessage` covered by `verify-groupme.mjs` (keys + substring checks on dry-run or payload).
- Ops doc example message updated if format changes.

## Open questions
- Should opted-out managers (`matchup_reminders: false`) appear in the “still need” list, saved list, or neither?
- Post when everyone has saved (status-only “all set”) or keep current “no post if nobody missing”?

## Notes
Finding GM-LR-01. Mirror `_groupme_missing_managers_list` for saved teams.