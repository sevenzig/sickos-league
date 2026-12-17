# Spec — admin NFL week schedule panel

## Acceptance criteria

1. `GET /api/admin/nfl-week-schedule?week=&season=` — platform admin only; returns week, season, source, games[], teamsPlaying[], teamsNotPlaying[], statsImported.
2. Schedule load: DB `matchups` with `game_time` first; else `fetchEspnNflWeek(season, week)`; shared module used by GroupMe `nfl`.
3. `/admin/import`: single week + season controls; import, finalize, NFL panel share them.
4. Panel: kickoff-grouped games, not-playing line, amber caption when statsImported ≠ teamsPlaying.length (non-blocking).
5. `docs/ops.md` note; `scripts/verify-admin-nfl-schedule.mjs` (403 non-admin, 200 + shape for admin).

## Unchanged

- GroupMe `nfl` reply text/shape; CSV import/finalize RPC semantics; commissioner Admin.