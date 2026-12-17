title: Lineup edits should refresh scores without platform admin re-finalize
status: ready
task: tasks/20261217-lineup-edit-auto-rescore
kind: fix
source: user
risk-paths: db/migrations (set_fantasy_lineup, finalize_week_scores, platform_finalize_week), src/hooks/useMatchupScores.ts
created: 2026-12-17

## Why

Two layers stay deliberately separate today:

1. **`game_stats`** — NFL team scores from the platform CSV on `/admin/import`. Upload + import makes this authoritative for the week/season. Re-upload is **not** required to rescore fantasy matchups if rows already exist.

2. **`league_matchups` (`team1_score`, `team2_score`, `is_complete`)** — fantasy H2H results used by standings, Season W/L/T, playoffs, and GroupMe `week_scores`. These are written **only** when `finalize_week_scores` runs (inside `platform_finalize_week` on import, or via **Finalize Week** on the same admin page). `finalize_week_scores` is platform-admin-only and idempotent: it recomputes from **current** locked lineups + `game_stats` via `compute_lineup_score`.

`set_fantasy_lineup` updates `fantasy_lineups.active_nfl_teams` only. It does **not** touch `league_matchups`. Owners (commissioners) may still edit lineups on a **week-locked** week (`weeks.is_locked`); managers cannot.

So after CSV + first finalize, a lineup correction changes starters in the DB but leaves persisted matchup scores stale until someone platform-admin clicks **Finalize Week** again (no CSV re-upload needed — ops doc already says that). The client hook `useMatchupScores` / `computeMatchupScores` **prefers persisted scores when `is_complete`**, so matchup cards, standings, and W/L/T can all disagree with the corrected lineup until re-finalize.

That matches wiki [Platform CSV closes the week](~/wiki/projects/sickos-league/decisions.md) (“Manual **Finalize Week** … for re-runs / … lineup fixes”) but conflicts with the user expectation: once NFL stats exist for the week, the league should reflect lineup changes without a platform-admin ritual.

**Not League Admin:** commissioner **Finalize lineups** (`finalize_week_lineups`) locks the week and auto-fills empties; it does not persist fantasy matchup scores. Only platform finalize / `finalize_week_scores` does.

## What done looks like

(Options below — pick in open questions.)

**Target behavior (user intent):** After `game_stats` exist for `(season, week)` and the week is locked for a league, saving a corrected lineup (owner path on locked week, or any save while locked+stats complete) **automatically** updates persisted scores for the one or two `league_matchups` rows involving that fantasy team, when `compute_lineup_score` is non-NULL for **both** sides. Standings, W/L/T, matchup cards (persisted branch), and GroupMe-visible scores match the new lineup without `/admin/import` **Finalize Week**.

**Observable checks:**

1. Import CSV for week W → `platform_finalize_week` → note matchup scores and standings.
2. Commissioner fixes a started team on week W via Save Lineup (owner override on locked week).
3. **Without** platform admin action: `league_matchups` scores and `is_complete` for affected H2Hs match `compute_lineup_score` for the new starters; standings/WLT update accordingly.
4. Matchups that still fail `compute_lineup_score` (missing `game_stats` for a starter, partial CSV) remain `is_complete = false` — same gate as today.
5. Idempotent: repeated saves with unchanged lineup do not corrupt scores or spam GroupMe.
6. Verify script or extend an existing gate (e.g. phase-4 / playoffs) covering locked-week lineup edit → persisted score change.

**Out of scope unless explicitly chosen:** re-importing CSV; unlocking weeks; letting non-owners edit locked weeks; changing `compute_lineup_score` / partial-stats rules.

## Open questions

(none — locked 2026-12-17 per shaped recommendations)

| # | Decision |
|---|----------|
| 1 | Auto rescore on lineup save (DB trigger), not League Admin button |
| 2 | Same authorization as the lineup write |
| 3 | Call `_advance_playoffs` when week ≥ RS |
| 4 | No extra GroupMe `week_scores` |
| 5 | Complete or clear `league_matchups` per `compute_lineup_score` gates |

## Notes

- **Related, not duplicate:** `admin-finalize-espn-nfl-matchups` (shipped) — explains *when* manual refinalize is needed today; this idea removes that step for lineup-only fixes.
- **ADR:** none found under `docs/adr/`.
- **Glossary:** `GLOSSARY.md` absent; terms: platform finalize, `game_stats`, `compute_lineup_score`, week lock.
- **Tier guess:** `edit` — one SQL migration (`_rescore_matchups_for_team` + call from `set_fantasy_lineup` or thin wrapper), verify script, ops doc tweak; no CSV path change.
- **Promote:** `/edit lineup-edit-auto-rescore` after open questions locked.
- **UI nuance:** Even with live recompute in hooks, standings DB paths ignore live sums; persisted-row fix is required for user-visible “scoring table” / W-L-T correctness.