## Root cause
`set_fantasy_lineup` updated starters only; `league_matchups` scores were written exclusively by platform-admin `finalize_week_scores`.

## Approach
AFTER INSERT/UPDATE trigger on `fantasy_lineups.active_nfl_teams` when `weeks.is_locked`, avoiding duplicate bodies of `set_fantasy_lineup` / `set_fantasy_lineup_admin`. Week lock during `platform_finalize` happens after auto-fill inserts, so trigger does not run mid-finalize.