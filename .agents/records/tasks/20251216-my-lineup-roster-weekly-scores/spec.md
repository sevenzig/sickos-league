## Meta
date: 2026-12-16
map-ref: 2026-12-16
adr-refs: none

## Requirement
On My Lineup, show each rostered NFL team's BQBL point total for the selected week, with started/benched/bye cues, without changing lineup save rules or opponent UI.

## Inputs
- `selectedWeek` (1..max week): from WeekNavigation.
- `league.season`: season for `game_stats` query.
- Roster entries (`nfl_team_id`, `nfl_team_name`).
- Saved/editable lineup (`selectedTeams` synced from `fantasy_lineups` on load).
- `game_stats` rows via `getWeeklyQBPerformancesFromDb(week, season)`.
- Bye set from `getNflWeekTeamStatus` when week seeded.

## Outputs
- Per roster card: score text (`{n} pts` from `computeBqblScore`, or `—` if no stat row).
- Per roster card: role label when week has stats or is seeded — **Started** (in active lineup), **Benched** (rostered, not active), **Bye** (bye week).

## Invariants
- `set_fantasy_lineup` / Save Lineup behavior unchanged.
- Opponent panel unchanged.
- Scoring math uses `computeBqblScore` like Home/Schedule.
- No new RPC or schema.

## Boundaries
- No season grid, no breakdown modal, no opponent roster scores.
- No changes to `useMatchupScores`, matchup cards, or server.

## Acceptance Criteria
- **AC1:** Given imported `game_stats` for week W and a roster team T that played, when viewing My Lineup on week W, then card for T shows `computeBqblScore` total as `{n} pts`. Manual: lineups page with finalized week data.
- **AC2:** Given no `game_stats` row for T on week W, when viewing that week, then card shows `—` (not 0). Manual or dev DB.
- **AC3:** Given T in saved/active lineup for week W, card shows **Started**; if rostered but not active, **Benched**; if bye (seeded), **Bye** label remains and score is `—` when no stats.
- **AC4:** Changing `selectedWeek` reloads stats and updates all four cards. Manual scrubber.
- **AC5:** Opponent section HTML/behavior unchanged from pre-change (no score on opponent chips).

## Risks
- Team name mismatch roster vs `game_stats.team_abbr` → `—` wrongly; mitigated by existing Home/Schedule mapping.
- Extra DB read per week change; same as Schedule (cached 30s).

## Threat Model
Client-only read of public `game_stats` (existing RLS). No new user-controlled queries.

## Efficiency Note
One `game_stats` select per week change (cached). Bounded to 32 rows per week.

## Approval
status: approved