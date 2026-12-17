title: GroupMe commissioner-only chat commands (e.g. who is missing lineups)
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts, db/migrations/
task:
created: 2026-12-16

## Why

Owners might want on-demand “who hasn’t saved lineups” in chat without waiting for cron. Deferred because scheduled reminders already broadcast missing managers; adds authZ (prove commissioner in callback) and duplicates League Admin.

## What done looks like

Linked commissioner (league `owner` role) runs a command such as `bq admin missing`; bot replies with the same missing-manager list as reminder enqueue for the current unlocked week. Non-owners get a generic “not authorized” reply.

## Open questions

1. Require app link for commissioner or allow owner JWT-only codes? **Recommend:** same link table; verify `league_members.role = owner` for sender’s user_id.

## Notes

- Parent: explore thread 2026-12-16; explicit v1 defer.