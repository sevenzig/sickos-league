title: GroupMe post-finalize message hinting scores and standings commands
status: shaped
kind: feature
source: user
risk-paths: server/src/groupme.ts (week_scores template)
task:
created: 2026-12-16

## Why

After `week_scores` posts, managers may not know they can ask the bot for standings or re-fetch the board. Small UX addition deferred until interactive commands exist.

## What done looks like

`week_scores` GroupMe template appends one line: e.g. “Reply `bq scores` or `bq standings` for details.” No extra outbox row; template change only.

## Open questions

(none)

## Notes

- **Blocked by:** `groupme-interactive-bot-link-and-commands` shipping command parser.
- Suggested in explore thread 2026-12-16; deferred.