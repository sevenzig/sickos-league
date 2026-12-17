title: GroupMe bot for lineup reminders, start counts per user, and score updates
status: ready
kind: feature
source: user
risk-paths: server/src/email.ts, server/src/index.ts, db/migrations/, server/src/rpc.ts (if enqueue hooks), League Admin UI
task: tasks/20251216-groupme-bot-lineup-reminders-stats-scores
created: 2026-12-16

## Why

Sickos league chatter lives in GroupMe; email lineup reminders and in-app scores do not reach that channel. A GroupMe bot keeps managers nudged before deadlines, surfaces season start-frequency stats (who leaned on which NFL teams), and posts weekly scores when the platform finalizes a week — without everyone checking the app.

## What done looks like

1. **League config (commissioner):** League Admin lets the league owner save GroupMe `group_id` + bot access token, enable/disable integration, and send a one-line test message to the group. Disabled or incomplete config → no GroupMe enqueue for that league.

2. **Outbox + worker:** `groupme_outbox` table (or equivalent) and a server poller in the same process as email workers. Failed sends record `last_error`; successful sends set `sent_at`. Dry-run logs when no token is configured for a row (mirrors Resend dry-run behavior).

3. **Thursday lineup reminder (per league):** On the existing Thursday 10:00 America/New_York cron, after `enqueue_lineup_reminders`, each enabled league with at least one manager still missing a `fantasy_lineups` row for the reminder week gets **one** GroupMe message containing: week number, comma-separated manager display names still missing a lineup (managers with `matchup_reminders: false` excluded, same as email), link to `{APP_BASE_URL}/leagues/{leagueId}/lineups`, and a **season start-count block**: per manager, NFL abbreviations with counts from locked weeks in the league’s season through the latest locked week (`fantasy_lineups.active_nfl_teams`, including finalize auto-fill). Message truncates or summarizes if over GroupMe length limits (documented in ops or code comment).

4. **Score post (per league):** When `platform_finalize_week` successfully scores a league for week `W`, enqueue **one** GroupMe message per enabled league with every `league_matchups` row for week `W` where `is_complete` and scores are set, formatted as `FantasyTeamA {score} — {score} FantasyTeamB` lines under a “Week W final” header. Idempotent: re-running finalize for the same week does not spam duplicate posts (dedupe key league + week + template).

5. **Security:** Enqueue functions are not callable by `authenticated` clients; only server admin DB connection or trusted Node hooks. Tokens are not exposed to the SPA or table API.

6. **Verification:** Automated or script check proves (a) reminder enqueue skips disabled leagues and opted-out managers, (b) start-count query matches hand-checked fixture data, (c) score enqueue fires once per league/week after finalize, (d) poller marks rows sent or errored. `verify` pipeline still passes.

**Tier:** `standard` — new migration, worker, admin UI, hooks on existing cron/finalize; not `high-risk` unless implementation stores tokens without server-only access.

## Open questions

(none — user accepted all recommendations 2026-12-16)

## Notes

**Decisions (locked)**

| # | Choice |
|---|---|
| 1 | Per-league GroupMe group + bot token on `leagues` (commissioner setup) |
| 2 | Same reminder eligibility/schedule as email; respect `matchup_reminders` |
| 3 | Start counts: season-to-date, locked weeks only, per manager, roster-slot agnostic |
| 4 | One score summary message per league per finalized week |
| 5 | `groupme_outbox` + poller alongside email; no sync HTTP from SQL |
| 6 | v1 ships reminders + start counts in reminder + score posts together |

**Original capture:** A groupme bot that shares reminders to set lineups, number of times each team has been started per user, and score updates when posted.

**Reuse**

- `server/src/email.ts` cron → `enqueue_lineup_reminders(week, season)`
- `fantasy_lineups` / `v_fantasy_lineups` for starts; `platform_finalize_week` → `finalize_week_scores` for scores

**Deferred:** Standings delta in score messages; separate `weekly_summaries` email parity; dedicated GroupMe opt-out pref (uses `matchup_reminders` for v1).

**Promote with:** `/add` using this slug (`groupme-bot-lineup-reminders-stats-scores`).