title: GroupMe interactive bot — link account, @bot commands, Wed/Sun lineup reminders
status: shipped
kind: feature
source: user
risk-paths: server/src/groupme.ts, server/src/leagueGroupme.ts, server/src/index.ts, server/src/email.ts, db/migrations/, src/pages/ (link UI), League Admin GroupMe docs
task: tasks/20251216-groupme-interactive-bot-link-and-commands
Task: tasks/20251216-groupme-interactive-bot-link-and-commands/handoff.md
created: 2026-12-16

## Why

Outbound GroupMe (Thursday reminder + post-finalize scores) does not let managers query their roster, matchup, or standings in chat. Sickos chatter lives in GroupMe; tying GroupMe `sender_id` to a BQBL account avoids spoofable “pick your team in chat” registration and enables personal responses while keeping league-wide scoreboard/standings public in the group.

## What done looks like

1. **Bot callback:** Commissioner bot (or recreate) has `callback_url` → HTTPS route on API (e.g. `POST /api/groupme/callback`). Route resolves `group_id` → `league_id` via `league_groupme_config`; ignores unknown groups and bot/system messages; rate-limits per `sender_id`.

2. **Command trigger:** Bot acts only when the message **@mentions the bot** by name (GroupMe mention attachment or leading `@BotName` text per callback payload). Parse command + args from remainder; ignore non-mention group chatter.

3. **Link (app-first):** Logged-in user with a managed team in the league opens “Link GroupMe” in app; server issues short-lived code. In group: `@BotName link <code>`. Server binds `(group_id, sender_id)` → `user_id` and that league’s `fantasy_team_id` when user is `manager_user_id` for exactly one team. `unlink` clears binding for that group. `help` lists commands + lineups URL.

4. **Linked commands** (require @bot + link):
   - `roster` / `teams` / `starts` — four NFL roster teams + season start counts (locked weeks; same semantics as `_build_league_start_counts_text` per manager); optional indicator for current-week saved starters.
   - `matchup` / `mygame` / `score` — if current unlocked week has complete H2H scores for user’s fantasy team, show that matchup; **else show the most recent prior week with complete scores** (header labels week number).
   - `lineup` / `starters` — current week saved starters or “not saved”; kickoff times (ET default).

5. **League-wide commands** (require @bot; no link):
   - `scores` / `board` / `week` — full weekly fantasy scoreboard: default week = **latest week with complete league matchup scores**; if none yet, current open week with scores-pending copy. Optional explicit week arg if buildable in v1.
   - `standings` / `table` — season W-L-T (truncate + app link).

6. **Lineup reminders (GroupMe only; replaces single Thursday 10:00 GroupMe enqueue):** Two cron jobs America/New_York when week unlocked and at least one manager lacks a `fantasy_lineups` row (copy: **saved**, not “finalize”). **League-wide:** each post lists **all** fantasy teams/managers still missing (respect `matchup_reminders` for who is named). Dedupe per `(league_id, week, template)`:
   - `lineup_reminder_wed` — **Wednesday morning** (time TBD in impl, e.g. 9:00 ET).
   - `lineup_reminder_sun` — **Sunday morning** (e.g. 9:00 ET).
   Each message includes week, missing names, lineups deep link. No per-window (TNF/Fri/Sat) filtering in v1.

7. **Existing behavior kept:** Post-finalize `week_scores` broadcast; owner-only config/token; outbox poller; encryption at rest. Disable or stop enqueueing legacy single `lineup_reminder` on Thursday cron for GroupMe once Wed/Sun templates ship.

8. **Verification:** Script or fixture covers link bind/reject, @mention command reply, `matchup` fallback week, Wed/Sun dedupe, callback ignores wrong `group_id`, `verify` pipeline passes.

**Tier:** `standard` — callback endpoint, migration for links, cron/SQL, SPA link UI, mention parser; builds on shipped GroupMe outbox (`groupme-bot-lineup-reminders-stats-scores`).

## Open questions

(none — locked 2026-12-16)

## Notes

**Decisions (locked 2026-12-16)**

| # | Choice |
|---|--------|
| 1 | `matchup`: show **last finalized week** when current week has no complete scores |
| 2 | Reminders: **league-wide** missing list (no kickoff-window subset) |
| 3 | Reminder cadence v1: **Wednesday morning + Sunday morning** only |
| 4 | Commands: only when user **@mentions bot name** |
| — | `scores` default week: latest week with complete scores; else open week pending (unchanged from spec) |

- **Deferred** (separate ideas): per-manager @mentions; explicit `matchup last` command; commissioner chat commands; Discord/Slack; `deadline` / `week` / `mute` / post-finalize hint; **kickoff-window reminders** (Thu/Fri/Sat from explore thread) — not v1.
- Supersedes **GroupMe** lineup reminder cadence; email can stay Thursday 10:00 until a separate idea changes it.
- Registration without web login remains out of scope.
- Relates to shipped `groupme-bot-lineup-reminders-stats-scores.md`; this is interactive v2.

**Promote with:** `/add` using slug `groupme-interactive-bot-link-and-commands`.