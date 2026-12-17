title: Admin weekly finalization UI shows NFL matchups from ESPN
status: shipped
kind: feature
source: user
risk-paths: server/src/index.ts, server/src/groupmeCommands.ts, server/src/nflEspn.ts, server/src/nflScheduleFormat.ts, src/pages/AdminImport.tsx
task: tasks/20261217-admin-nfl-week-schedule-panel
created: 2026-12-17

## Why

Platform admin closes a BQBL week on `/admin/import` (CSV → `game_stats` → `platform_finalize_week`). `finalize_week_scores` only completes a fantasy H2H when **every started NFL team** has a row in `game_stats` for that week/season. Partial CSVs (only teams that played) are valid inputs, but there is **no in-app view of who actually played** that NFL week—so admins import/finalize blind.

Prod example (JJ McCarthy, 2026): weeks 8–9 had 28/30 `game_stats` rows matching partial CSVs; lineups still included **New Orleans** (week 8) and **Tennessee** (week 9), which were not in the file. Three of four fantasy matchups per week finalized; one per week stayed `is_complete = false` and four managers had empty Season W/L/T cells until lineups were fixed and scores re-persisted.

Managers already get the NFL slate via GroupMe `@bot nfl` (DB kickoffs, ESPN fallback). Platform admin finalize flow should show the same **reference slate** when picking import/finalize week—who played vs who is effectively on bye—so CSV coverage and post-finalize lineup fixes are easier to reason about.

## What done looks like

1. **Surface:** `/admin/import` only (`AdminImport.tsx`, `AdminRoute` / platform admin). Not League Admin commissioner screens.
2. **API:** New authenticated platform-admin endpoint (e.g. `GET /api/admin/nfl-week-schedule?week=&season=`) returns JSON:
   - `week`, `season`
   - `source`: `db` | `espn` | `empty` (DB = rows in `matchups` with `game_time`; else live `fetchEspnNflWeek`; else empty)
   - `games`: ordered list `{ awayAbbr, homeAbbr, kickoffEt }` (reuse `nflScheduleFormat` / `dbTeamNameToDisplayAbbr`; kickoffs America/New_York)
   - `teamsPlaying`: flat list of display abbreviations (32 max, 16 games × 2)
   - `teamsNotPlaying`: abbreviations for the rest of the 32 (bye / no game that week)
   - `statsImported`: count of `game_stats` rows for `(season, week)`
3. **UI:** **Single shared week + season** at top of `/admin/import`; CSV import, Finalize Week, and NFL reference panel all use the same values.
4. **Reference panel:** Kickoff-grouped game list (same spirit as GroupMe `nfl`) plus compact **not playing** line; caption when `statsImported !== teamsPlaying.length` (amber, **display-only**, does not block actions).
5. **Loading / errors:** Spinner while fetching; non-blocking warning if ESPN fails and DB empty.
6. **Refactor:** Extract `loadNflScheduleGamesFromDb` + ESPN fallback from `groupmeCommands.ts` into a shared server module; GroupMe `nfl` and admin route both call it.
7. **Verify:** Script or extend gate (`verify-admin-nfl-schedule.mjs` or similar) + manual smoke on `/admin/import`.
8. **Docs:** Short note in `docs/ops.md` weekly loop.

**Out of scope v1:** blocking Import/Finalize; per-league fantasy matchup list; live ESPN scores; orphan `game_stats` diff; auto-fix lineups.

## Open questions

(none — locked 2026-12-17)

| # | Decision |
|---|----------|
| 1 | **Shared** week + season control for import, finalize, and NFL panel |
| 2 | **Games + not-playing/bye line** under the slate |
| 3 | **Warn only** when stats count ≠ teams playing; no blocking |

## Notes

- **Not a duplicate** of shipped `groupme-nfl-week-schedule` (chat UX); shared loader, admin web consumer.
- **Tier guess:** `edit` (api + web, small refactor).
- **Promote:** `/add admin-finalize-espn-nfl-matchups` or hand name `admin-nfl-week-schedule-panel`.
- Related: `bye-week-short-empty-lineups`, wiki partial-finalize / known-issues.