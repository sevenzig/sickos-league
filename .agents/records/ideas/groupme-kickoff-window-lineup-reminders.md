title: GroupMe kickoff-window lineup reminders (TNF Thu, Fri, Sat)
status: shaped
kind: feature
source: user
risk-paths: server/src/email.ts, db/migrations/ (enqueue_groupme_*), matchups.game_time
task:
created: 2026-12-16

## Why

Early explore proposed Thu afternoon / Fri / Sat morning reminders before games that kick off in those windows, still listing league-wide missing saves. v1 interactive bot ships **Wednesday + Sunday morning** league-wide reminders instead; kickoff-window nudges are deferred to avoid cron/SQL complexity until baseline interactive bot is live.

## What done looks like

Additional GroupMe enqueue templates (deduped per league/week/template) fire when `matchups.game_time` shows games in that NFL week on Thursday, Friday, or Saturday: league-wide list of managers without a saved lineup for the BQBL week, plus lineups link. Same `matchup_reminders` exclusion as today. Does not replace Wed/Sun reminders; additive or replaces per product call at build time.

## Open questions

1. Additive to Wed/Sun or replace Thu-style nudges entirely? **Recommend:** additive only when that window has NFL games.

## Notes

- Parent: explore thread 2026-12-16; superseded for v1 by decision on `groupme-interactive-bot-link-and-commands.md`.