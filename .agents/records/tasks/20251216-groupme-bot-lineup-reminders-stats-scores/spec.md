## Meta
date: 2026-12-16
map-ref: 2026-12-16 (codebase-map.md)
adr-refs: none

## Requirement

Per league, optionally post to a configured GroupMe group: (1) a Thursday lineup reminder with missing managers and season NFL start counts, and (2) a single weekly score summary after `platform_finalize_week` scores that league.

## Inputs

| Input | Type | Valid range | Invalid / missing |
|---|---|---|---|
| League GroupMe config | `groupme_enabled` bool, `groupme_group_id` text, `groupme_bot_id` text, `groupme_bot_token` text (server-only) | Enabled only when group id, bot id, and token are non-empty | Disabled or incomplete → skip all GroupMe enqueue for that league |
| Reminder week / season | integers | Same as `enqueue_lineup_reminders(p_week, p_season)` | Cron uses existing MIN unlocked week query |
| Manager lineup state | `fantasy_lineups` per `fantasy_team_id` + week | Draft-complete leagues only | Managers with saved row excluded from “missing” list |
| `matchup_reminders` pref | `user_profiles.email_preferences` JSON | boolean, default true | `false` → manager excluded from missing-name list (same as email) |
| Start-count source | locked `weeks` + `fantasy_lineups.active_nfl_teams` | Current league `season` through latest locked week | Weeks unlocked or no lineups → empty or partial counts as data allows |
| Finalize event | `platform_finalize_week(p_week, p_season)` per league success | Week W matchups with scores persisted | League failed lock → no score post for that league |
| Commissioner config actions | league owner JWT | RPC or HTTP route owner-only | Non-owner → 403 |
| Test post | optional message body | non-empty, length capped (e.g. ≤500 chars) | Invalid → 400 |

## Outputs

| Output | Normal | Error |
|---|---|---|
| `groupme_outbox` row | `template` ∈ `lineup_reminder`, `week_scores`; `payload` JSON; `league_id`; `sent_at` null until poller succeeds | `last_error` set; row remains retryable or terminal per poller policy |
| GroupMe HTTP | `POST /v3/bots/post` with bot_id + text | Log + `last_error`; no throw from cron |
| League Admin UI | Save enable flag, group id, bot id, token (write-only token field); test button result toast | Error message from API |
| RPC `get_league_groupme_config` | enabled, group_id, bot_id, `has_token: boolean` — never raw token | — |
| Dry-run | Console log full message when global dry-run or missing token (mirror email) | — |

## Invariants

- JWT / RPC allowlist / table allowlist contracts in codebase-map unchanged except **new** owner-only RPCs and **new** columns on `leagues` not exposed via `GET /api/db/leagues` select for secrets.
- `enqueue_lineup_reminders` email behavior unchanged; GroupMe enqueue is additive.
- `platform_finalize_week` scoring and lock semantics unchanged; score GroupMe enqueue runs after scores for a league are persisted (same transaction or immediately after per-league loop body).
- Idempotency: at most one pending or sent `week_scores` outbox row per `(league_id, week, template='week_scores')` per season; duplicate finalize does not create a second post.
- GroupMe messages contain only league-visible data (names, scores, public lineup link).

## Boundaries

- No change to `computeBqblScore`, CSV import parsing, or MatchupCard UI.
- No `weekly_summaries` email template, standings delta in chat, or per-user GroupMe @mentions.
- No new opt-out beyond reusing `matchup_reminders`.
- Do not move CSV import server-side; score enqueue must work when finalize runs via client RPC (implement enqueue inside `platform_finalize_week` or equivalent SQL hook).

## Acceptance Criteria

- **AC1:** Given league A with GroupMe disabled, when Thursday reminder cron runs, then no `groupme_outbox` row for league A. *Check:* `scripts/verify-groupme.mjs` or extend `verify-a3-weekly-ops.mjs`.*
- **AC2:** Given league B enabled and two managers missing lineups (one with `matchup_reminders: false`), when `enqueue_groupme_lineup_reminders(week, season)` runs, then one outbox row whose payload lists only the opted-in missing manager(s) and includes a start-count block keyed by manager display name. *Check:* verify script fixture + hand-inspected payload.*
- **AC3:** Given league B configured, when `platform_finalize_week` completes scoring for week W, then one `week_scores` outbox row with all complete matchups for W; second finalize for same week creates no duplicate. *Check:* verify script.*
- **AC4:** Given a pending outbox row and valid bot credentials, when poller runs, then GroupMe API is called and `sent_at` is set (or dry-run logs without API key). *Check:* unit/integration test or verify script mock.*
- **AC5:** Given a non-owner member, when saving GroupMe settings or test post, then API returns forbidden. *Check:* verify script RLS/RPC.*
- **AC6:** Given owner loading League Admin, when fetching config, then response never includes `groupme_bot_token`. *Check:* RPC test + grep API paths.*
- **AC7:** `scripts/verify.sh` (or project verify pipeline) passes after changes. *Check:* `verify`.*

## Risks

- **Token leakage** via table API → mitigate: token column revoked from `authenticated` SELECT; read via security-definer RPC masking secret.
- **Message length** → truncate start-count block with “(truncated)” and document max length (~4000 chars safe under GroupMe limits).
- **Spam on re-import** → unique partial index on `(league_id, template, (payload->>'week'))` for `week_scores` or explicit NOT EXISTS before insert.
- **Failed GroupMe API** → outbox retries or manual replay; do not block finalize or email cron.

## Threat Model

| Entry | Caller | Controls | Secret |
|---|---|---|---|
| Save GroupMe config RPC | League owner JWT | RLS / `auth.uid()` owner check on `leagues` | Bot token at rest in DB; write-only from client |
| Test post RPC | League owner | Same; rate limit optional (1/min/league) | Uses stored token server-side only |
| `enqueue_groupme_*` SQL | Server `adminPool` only | `REVOKE` from `authenticated` | — |
| `groupme_outbox` poller | Server process | `adminPool`; no user input in URL | Bot token read from `leagues` join |
| GroupMe outbound | Server → GroupMe | HTTPS; token in POST body | Bot token in env not used per-league v1 |

## Efficiency Note

- Reminder enqueue: one query pass per enabled league (missing managers + start counts aggregated in SQL or single query per league). Expect ≤10 leagues, ≤8 teams — O(leagues × weeks_locked × starters) acceptable weekly.
- Poller: batch ≤20 rows per tick same as email; index pending rows on `created_at WHERE sent_at IS NULL`.
- Finalize path: one insert per league per week inside existing per-league loop — no extra round-trips per matchup to GroupMe.

## Approval
status: approved