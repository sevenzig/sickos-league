title: GroupMe lineup reminders with @mentions per manager
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts, db/migrations/ (enqueue reminder SQL)
task:
created: 2026-12-16

## Why

Windowed lineup reminders list names in plain text; @mentioning missing managers could increase visibility on mobile notifications. Deferred from GroupMe interactive bot v1 due to noise, opt-out complexity, and GroupMe mention semantics.

## What done looks like

When a lineup reminder is enqueued, the posted text includes GroupMe @-mentions for each manager who is missing a saved lineup and has `matchup_reminders` true, mapped from linked `groupme_sender_id` (requires link table from interactive bot). Managers without a link still appear as plain names. Commissioners can disable mentions per league or globally via config.

## Open questions

1. Mention users without link vs skip mention? **Recommend:** plain name only if not linked.
2. Separate opt-out from `matchup_reminders`? **Recommend:** reuse same pref for v1 of this idea.

## Notes

- **Blocked by:** `groupme-interactive-bot-link-and-commands` (sender_id map).
- Parent: explore thread 2026-12-16; explicit v1 defer.