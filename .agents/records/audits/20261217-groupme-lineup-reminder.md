# Audit — GroupMe lineup reminder (set lineups)

**Scope:** GroupMe Wed/Sun lineup reminders: cron → SQL enqueue → outbox → `renderMessage` in chat.  
**User report:** Reminder not posting; when it does post, message should list who saved lineups and who still needs to.  
**Date:** 2026-12-17

## Verify (`verify.sh --strict`)

| Check | Result |
|-------|--------|
| groupme-policy | PASS |
| groupme-mention | PASS |
| groupme-e2e | PASS |
| groupme-callback-auth | PASS |

All green; no baseline skips.

## Summary

Automated tests prove enqueue *can* work on a fresh fixture, but they do not require a non-zero queue or assert chat copy. Shipped behavior only includes **managers still missing** a `fantasy_lineups` row; it never lists managers who already saved. Several **intentional skip conditions** produce **no GroupMe post at all** (no error logged beyond `queued 0`), which matches “reminder didn’t send” in production without failing verify.

## Findings

### GM-LR-01 — `critical` — Message omits managers who already saved lineups

- **File:** `server/src/groupme.ts` lines 42–45; `db/migrations/20241031000055_groupme_interactive.sql` payload (lines 164–169)
- **Mechanism:** Enqueue stores only `missing_managers`. `renderMessage` prints `Still need lineups saved: ${missing}` and never computes or displays a “saved” list.
- **Evidence:**
  ```42:45:server/src/groupme.ts
        `${when} — Week ${week} — ${leagueName}\n` +
        `Still need lineups saved: ${missing}\n` +
        buildPublicLeagueUrl(leagueId, 'lineups');
  ```
- **Fix direction:** Add `_groupme_saved_managers_list` (mirror missing: teams with a row for `p_week`, same display_name helper, optionally same `matchup_reminders` rules for naming). Put `saved_managers` in payload; render both lines in `groupme.ts`. Extend `verify-groupme.mjs` to assert both keys and rendered text.

### GM-LR-02 — `high` — No outbox row when “missing” list is empty (silent skip)

- **File:** `db/migrations/20241031000055_groupme_interactive.sql` lines 145–147
- **Mechanism:** If every managed team has a `fantasy_lineups` row for the week, or every not-saved manager is excluded by `matchup_reminders: false`, `missing_names` is null/empty and the league is skipped with no message — even if managers without reminders still lack lineups (they are omitted from the list, so the aggregate can be empty).
- **Evidence:**
  ```145:147:db/migrations/20241031000055_groupme_interactive.sql
        IF missing_names IS NULL OR missing_names = '' THEN
            CONTINUE;
        END IF;
  ```
- **Fix direction:** Confirm product intent: (A) never post when nobody opt-in is missing (current), or (B) post status whenever any team lacks a save, or (C) always post Wed/Sun status with saved + missing while any unlocked week. For “not sending,” check production: all saves? all missing users opted out? `groupme_outbox` empty for `lineup_reminder_wed`/`sun`?

### GM-LR-03 — `high` — `_groupme_config_ready` requires `bot_name`; leagues not re-saved after interactive migration enqueue nothing

- **File:** `db/migrations/20241031000055_groupme_interactive.sql` lines 66–81; handoff `20251216-groupme-interactive-bot-link-and-commands/handoff.md`
- **Mechanism:** Enqueue filters `AND _groupme_config_ready(l.id)`. Ready requires non-empty `bot_name`. Config saved before `bot_name` was required, or without bot name, yields `queued 0` forever; test post may still work if enabled via HTTP validation that now requires bot name.
- **Evidence:** `_groupme_config_ready` includes `AND NULLIF(BTRIM(c.bot_name), '') IS NOT NULL`.
- **Fix direction:** Ops: re-save GroupMe in League Admin with bot name. Code: one-time admin warning if `enabled` and `bot_name` null; or SQL enqueue log/metric when config not ready.

### GM-LR-04 — `medium` — Reminder week is global `MIN(unlocked week)` across all leagues

- **File:** `server/src/email.ts` lines 165–171; enqueue per-league `EXISTS` for that single `p_week`
- **Mechanism:** Cron passes one `week` for all leagues. A league whose current unlocked week is greater than the global minimum fails `EXISTS (week_number = p_week AND NOT is_locked)` and gets no reminder, even if managers there are missing lineups for their real open week.
- **Evidence:**
  ```165:171:server/src/email.ts
    const { rows } = await adminPool.query(
      `SELECT MIN(w.week_number) AS week
       FROM weeks w
       JOIN leagues l ON l.id = w.league_id
       WHERE NOT w.is_locked AND l.season = EXTRACT(YEAR FROM NOW())::int`
    );
  ```
- **Fix direction:** Per-league `MIN(week_number) WHERE NOT is_locked` inside `enqueue_groupme_lineup_reminder_template` (drop single global week), or pass season/week per league in a refactored enqueue API.

### GM-LR-05 — `medium` — GroupMe crons use calendar `getFullYear()` for `season`, not `NFL_SEASON_YEAR`

- **File:** `server/src/email.ts` lines 155, 172 vs `server/src/nflKickoffs.ts` (`NFL_SEASON_YEAR`)
- **Mechanism:** In Jan–Mar, calendar year can differ from `leagues.season` / `NFL_SEASON_YEAR` (2026). Enqueue finds zero matching leagues → no reminders.
- **Evidence:** `const season = new Date().getFullYear();` in both `queueLineupReminders` and `queueGroupMeLineupReminders`.
- **Fix direction:** Use shared `NFL_SEASON_YEAR` (or derive active season from DB) for all lineup enqueue paths.

### GM-LR-06 — `medium` — Thursday GroupMe lineup blast removed; only Wed 9:00 and Sun 9:00 ET

- **File:** `server/src/email.ts` lines 198–226
- **Mechanism:** `enqueue_groupme_lineup_reminders` is not called from cron. Missed Wed/Sun window (API down, wrong config) means no GroupMe lineup reminder until next window; email still Thursday 10:00.
- **Evidence:** Cron blocks only Wed/Sun for `queueGroupMeLineupReminders`; Thursday block is email-only.
- **Fix direction:** Ops alignment in `groupme-bot-operational.md` (already documents Wed/Sun). Optional: restore Thursday as backup template.

### GM-LR-07 — `medium` — Verify AC6 allows `queued=0` without diagnosing skip

- **File:** `scripts/verify-groupme.mjs` lines 257–260
- **Mechanism:** After opt-out fixture, `queuedWed === '1' || queuedWed === '0'` passes. Member with `matchup_reminders: false` can be the only missing manager → production-like “no reminder” stays green in CI.
- **Evidence:** `check('AC6: wed reminder runs when enabled', queuedWed === '1' || queuedWed === '0', ...)`
- **Fix direction:** Fixture with two teams, one saved one missing (opt-in); assert `queued === 1` and payload `missing_managers` content.

### GM-LR-08 — `low` — Codebase map omits Wed/Sun GroupMe cron workers

- **File:** `.agents/records/codebase-map.md` Background Workers (Lineup reminder enqueue lists only Thursday email)
- **Mechanism:** Drift misleads agents debugging “cron didn’t run.”
- **Fix direction:** `orient` — add Wed/Sun `queueGroupMeLineupReminders` to map.

## What was not checked

- Production DB: `league_groupme_config`, `groupme_outbox`, `weeks`, `fantasy_lineups` for sickos league.
- Live API uptime during Wed/Sun 9:00 ET windows.
- `GROUPME_DRY_RUN`, decrypt failures, GroupMe API errors on stuck outbox rows.
- Security deep-dive (out of scope for this functional audit; config/token paths unchanged).

## Suggested edit order

1. GM-LR-01 (saved + missing lists) — matches explicit user ask.  
2. GM-LR-03 — quick ops check / config guard.  
3. GM-LR-02 — clarify whether to post when only opted-out managers are missing.  
4. GM-LR-04 / GM-LR-05 if multi-league or off-season symptoms persist.