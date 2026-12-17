# Findings

## Root cause

League home mixed fixture-era chrome (gradient tables, saturated pills, heavy modal-adjacent tooltips) with new duel scorecards — visual inconsistency and a11y gaps on W/L/T cells.

## Regression surfaces

- `LeagueSchedule` uses shared `MatchupCard` + rosters hook.
- `LeagueStandingsPage` mounts `StandingsTable` + `RecordTable`.
- W/L/T peek depends on `teamWeekMatchupDetails` built in `LeagueView` (scores + team names; optional fantasy team ids for future use).

## Wiki

`~/wiki/projects/sickos-league/decisions.md` updated for duel card, standings/WLT, records/lineups, peek.