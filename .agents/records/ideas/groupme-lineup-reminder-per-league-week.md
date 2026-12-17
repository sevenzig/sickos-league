title: GroupMe lineup enqueue uses per-league unlocked week
status: raw
kind: audit-finding
source: audit 20261217-groupme-lineup-reminder
severity: medium
risk-paths: server/src/email.ts, db/migrations/
created: 2026-12-17

## Why
Cron passes one `MIN(week_number)` across all leagues. Leagues ahead of that minimum do not pass `EXISTS (... week_number = p_week ...)` and never get reminders.

## What done looks like
- `enqueue_groupme_lineup_reminder_template` (or cron) selects each league’s minimum unlocked `week_number` and evaluates missing/saved lists for that week.
- Verify covers two leagues on different open weeks both enqueueing.
- Email `enqueue_lineup_reminders` considered for same bug (same global week today).

## Open questions
- Is multi-league at different weeks in scope for this deploy?

## Notes
Finding GM-LR-04.