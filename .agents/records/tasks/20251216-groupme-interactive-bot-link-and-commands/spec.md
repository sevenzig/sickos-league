## Meta
date: 2026-12-16
map-ref: 2026-12-16 (codebase-map.md)
adr-refs: none

## Requirement

Per league with GroupMe enabled, managers link their GroupMe identity to their BQBL account, then @mention the league bot to query roster/starts, matchup, lineup, weekly scores, and standings; the server also posts league-wide Wed/Sun lineup-save reminders (replacing Thursday GroupMe lineup reminders) while keeping post-finalize score broadcasts and email Thursday reminders unchanged.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| GroupMe callback POST | JSON V3 message body (`text`, `group_id`, `sender_id`, `sender_type`, `attachments`, `system`, …) | `sender_type` = `user`, `system` = false | Bot/system/unknown group → 200 OK, no reply |
| @mention | `attachments` mention and/or `text` matching configured `bot_name` (case-insensitive) | Command token after mention | No mention → ignore |
| `league_groupme_config` | `enabled`, `group_id`, `bot_id`, `bot_token`, **`bot_name`** (new, for mention parse) | Ready = enabled + non-empty group/bot id/token/name | Not ready → callback may reply “GroupMe not configured” once per group/day or skip |
| Link code create | Authenticated JWT; user is `manager_user_id` on a `fantasy_team` in `league_id` | Code 6–8 alphanumeric; TTL 15–30 min; one active code per user+league | Not a manager → 403 |
| `link <code>` command | @bot + args | Code matches unused row for same league as `group_id` | Wrong/expired/used → reply with error; no bind |
| `unlink` | @bot; linked `sender_id` in group | — | Not linked → short message |
| Commands `roster`, `matchup`, `lineup`, `scores`, `standings` (+ aliases per idea) | @bot + linked user for personal cmds | Week/score data from existing tables/views | Not linked → “Link in app: {url}” for personal cmds |
| Reminder week/season | Same as today: MIN unlocked week for season | Draft-complete leagues only | No unlocked week → no enqueue |
| Missing lineup | No `fantasy_lineups` row for `(fantasy_team_id, week)` | — | Saved row → excluded from missing list |
| `matchup_reminders` | `user_profiles.email_preferences` | default true | false → excluded from missing names |
| Wed/Sun cron | America/New_York 9:00 (exact minute in impl) | Calls server-only enqueue | Email Thursday cron unchanged |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `POST /api/groupme/callback` | HTTP 200 quickly; optional synchronous `POST` to GroupMe `bots/post` or enqueue `groupme_outbox` template `bot_reply` | Log error; still 200 to avoid GroupMe retry storms |
| `groupme_user_links` row | `(group_id, sender_id)` → `user_id`, `fantasy_team_id`, `league_id` UNIQUE on group+sender | — |
| `groupme_link_codes` | created on app request; `used_at` set on successful link | expired codes rejected |
| Link code API | `POST /api/leagues/:leagueId/groupme/link-code` → `{ code, expires_at }` | 403/400 |
| SPA | Managers see link instructions + code on league lineups or profile section | — |
| GroupMe text replies | Truncated ≤3900 chars; league-visible data only | rate-limit message |
| Outbox reminders | `lineup_reminder_wed`, `lineup_reminder_sun` with `missing_managers`, week, lineups URL; dedupe per league+week+template | — |
| Thursday GroupMe | `enqueue_groupme_lineup_reminders` **not** called from cron after ship | Email `enqueue_lineup_reminders` still runs |

### Command behavior (linked unless noted)

| Command | Output |
|---|---|
| `help` | Command list + lineups URL |
| `roster` / `teams` / `starts` | Four roster NFL abbrs + season start counts (locked weeks); mark current-week saved starters if row exists |
| `matchup` / `mygame` / `score` | If current unlocked week has complete H2H with scores for linker’s team → that matchup; else **most recent prior week** with complete scores; label week |
| `lineup` / `starters` | Current unlocked week: saved `active_nfl_teams` or “not saved”; kickoffs ET from `get_nfl_kickoff_times` / matchups |
| `scores` / `board` / `week` | All complete `league_matchups` for week W; default W = latest week with any complete scored matchups league-wide; if none, current open week + pending copy |
| `standings` / `table` | Season W-L-T per fantasy team (existing standings source); truncate if long |

## Invariants

- JWT / RPC allowlist / table allowlist unchanged except **new** HTTP routes and **new** server-only SQL; `bot_token` never exposed to SPA or `authenticated` SELECT on secrets tables.
- `computeBqblScore`, CSV import, MatchupCard UI unchanged.
- `platform_finalize_week` and `week_scores` GroupMe enqueue unchanged.
- Email Thursday `enqueue_lineup_reminders` unchanged.
- GroupMe messages contain only league-visible data; personal commands only for linked `sender_id`.
- Idempotency: at most one sent/pending outbox row per `(league_id, template, payload->>'week')` for `lineup_reminder_wed`, `lineup_reminder_sun`, `week_scores`.
- Lineup copy uses **saved** terminology, not “finalize.”
- Deferred ideas out of scope: @mention missing managers, `matchup last` alias, commissioner commands, Discord/Slack, kickoff-window reminders.

## Boundaries

- No change to scoring engine, draft bots, or invite/join flows.
- No chat registration without app login.
- No per-manager @mentions in reminder posts (v1).
- GroupMe commissioner must configure bot `callback_url` in GroupMe (document in Admin copy + ops.md); not auto-provisioned via API in v1 unless trivially added to validate step.

## Acceptance Criteria

- **AC1:** Given GroupMe disabled for league L, when callback POST references L’s `group_id`, then no DB writes to links and no bot post (or generic not-configured). *Check:* verify script / unit test.*
- **AC2:** Given manager M creates link code in app and posts `@Bot link <code>` from GroupMe `sender_id` S, then `groupme_user_links` binds S → M’s `fantasy_team_id` for L; second link attempt with wrong user’s code fails. *Check:* verify script.*
- **AC3:** Given linked S, when `@Bot roster`, then reply includes M’s four roster teams and season start counts consistent with `_build_league_start_counts_text` for M only. *Check:* verify fixture.*
- **AC4:** Given linked S and current week without scores but week W-1 complete, when `@Bot matchup`, then reply shows week W-1 scores. *Check:* verify script.*
- **AC5:** Given any member (no link), when `@Bot scores`, then reply lists that week’s scoreboard per default-week rule. *Check:* verify script.*
- **AC6:** Given enabled L and missing managers on unlocked week, when Wed 9:00 ET cron runs, then `lineup_reminder_wed` outbox row once with full league missing list; Sunday cron same for `lineup_reminder_sun`; Thursday cron does **not** enqueue legacy `lineup_reminder` for GroupMe. *Check:* extend `verify-groupme.mjs` or policy script.*
- **AC7:** Non-@mention message in group → no command handling. *Check:* unit test mention parser.*
- **AC8:** `scripts/verify.sh` passes (`groupme-policy`, updated groupme verify). *Check:* CI/local verify.*

## Risks

- **Callback spam / forged posts** — GroupMe does not sign callbacks; mitigate: resolve `group_id` only to configured leagues, rate-limit per `sender_id`, ignore unconfigured groups.
- **Token in callback URL logs** — document proxy rules; separate from bot post token on query string.
- **Wrong bot name** — commissioner must save `bot_name` matching GroupMe bot; validate optional test @mention in docs.
- **Duplicate reminders** — extend dedupe index for new templates; do not call legacy Thursday GroupMe enqueue.
- **Reply latency** — prefer direct `bots/post` from callback handler with timeout; fallback outbox `bot_reply` if needed.

## Threat Model

| Entry | Caller | Controls | Secret / PII |
|---|---|---|---|
| `POST /api/groupme/callback` | GroupMe (unauthenticated HTTP) | No auth; validate `group_id` ∈ config; ignore non-mentions; rate limit IP+sender; output only league/public data | None stored from callback except link bind |
| `POST .../groupme/link-code` | Manager JWT | `requireUser`; must be `manager_user_id` for team in league | Short-lived code |
| Link consume | Via callback | Code single-use, league must match `group_id`, TTL | Binds sender_id to user |
| Command queries | Via callback | Personal cmds require link; SQL via `adminPool` server-side | No other users’ private emails |
| Enqueue SQL | Server cron | `REVOKE` from `authenticated` | — |
| `groupme_user_links` | Server only | `REVOKE` from `authenticated` | Maps chat id → user |

## Efficiency Note

- Callback: O(1) config lookup by `group_id`; command handlers 2–5 queries per request; acceptable at ≤8 teams.
- Reminder enqueue: same per-league loop as today, two cron fires/week.
- Link codes: index on `(code)` where `used_at IS NULL`.

## Approval
status: approved