title: Discord or Slack bot parity for lineup reminders and team commands
status: shaped
kind: feature
source: user
risk-paths: server/ (new workers), db/migrations/, League Admin UI
task:
created: 2026-12-16

## Why

Discord/Slack offer first-class slash commands, interactions, and better webhook signing than GroupMe callbacks. Sickos league currently standardizes on GroupMe; a second channel is deferred until GroupMe interactive v1 proves value.

## What done looks like

Per-league config for Discord webhook or Slack app; parity with outbound reminders/scores and with linked-user commands (`roster`, `matchup`, `scores`, `standings`) defined in `groupme-interactive-bot-link-and-commands.md`, using each platform’s native slash or interaction UX where possible.

## Open questions

1. Which platform first if any? **Recommend:** none until GroupMe v2 ships; revisit if a league migrates off GroupMe.

## Notes

- Parent: explore thread 2026-12-16; explicit v1 defer.