## Meta
date: 2026-12-17
map-ref: 2026-12-16
adr-refs: none

## Requirement
Wed/Sun GroupMe lineup reminders must post league status naming managers who already saved lineups and managers who still need to save, and enqueue must use each league’s own open week and `NFL_SEASON_YEAR` so sickos leagues are not skipped silently.

## Inputs
| Name | Type | Valid range | Invalid / missing |
|------|------|-------------|-------------------|
| `p_season` | integer | league season year | no leagues matched |
| `p_template` | text | `lineup_reminder_wed`, `lineup_reminder_sun`, `lineup_reminder` | exception |
| Per-league open week | integer | min `week_number` where `NOT is_locked` for that league | league skipped |
| `fantasy_lineups` | row per team+week | exists = saved | missing from saved list |
| `matchup_reminders` | boolean pref | default true | `false` excludes manager from **missing** list only (unchanged) |

## Outputs
| Output | Normal | Error |
|--------|--------|-------|
| `groupme_outbox` row | When ≥1 opt-in manager lacks a lineup row for that league’s open week | no row if none missing (opt-in) |
| `payload.saved_managers` | comma-separated display names with a lineup row | empty string if none saved |
| `payload.missing_managers` | unchanged semantics | empty → skip insert |
| Chat text | Two lines: saved list, then still-need list + lineups URL + optional start counts | truncate at 3900 chars |

## Invariants
- GroupMe outbox dedupe per `(league_id, template, payload->>'week')` unchanged.
- Email Thursday `enqueue_lineup_reminders` unchanged (except shared season constant optional — not in scope).
- `_groupme_config_ready` unchanged.
- `renderMessage` templates for `week_scores`, `test`, `bot_reply` unchanged.

## Boundaries
- No change to @bot commands or callback auth.
- No post when every managed team has a saved lineup or only opted-out managers are missing (current skip rule).
- Legacy `enqueue_groupme_lineup_reminders(p_week, p_season)` signature kept for verify AC1.

## Acceptance Criteria
- **AC1:** Given enabled league, open week W, owner saved and member not saved (opt-in), when `enqueue_groupme_lineup_reminder_template(season, 'lineup_reminder_wed')`, then one outbox row with `saved_managers` containing owner display name and `missing_managers` containing member. *Check:* `verify-groupme.mjs`.
- **AC2:** Chat render includes both `Lineups saved:` and `Still need lineups saved:` lines. *Check:* unit export test or verify inspects `renderMessage` via built `groupme.js` if exposed; else payload keys + documented format in ops.
- **AC3:** Given two leagues same season with open weeks 5 and 7, when enqueue runs, then each row uses that league’s week in `payload.week` and correct missing/saved for that week. *Check:* verify SQL fixture or policy script comment; minimal two-league test in verify if feasible.
- **AC4:** Cron path uses `NFL_SEASON_YEAR` (default 2026), not calendar year only. *Check:* grep / small test in verify reading `email.ts` pattern — manual: `queueGroupMeLineupReminders` passes season env.
- **AC5:** `verify.sh` stays green.

## Risks
- Long manager lists hit 3900-char truncation (existing behavior).
- Function signature change must update all callers (`email.ts`, `verify-groupme.mjs`).

## Threat Model
Server-only SQL enqueue and internal cron; no new HTTP surface. No new secrets.

## Efficiency Note
One extra aggregate per league at enqueue time (`_groupme_saved_managers_list`); same loop as today.

## Approval
status: approved