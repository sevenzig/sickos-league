## Summary
DB trigger rescopes persisted matchup scoring to lineup saves on locked weeks.

## Changes
- `db/migrations/20251217000005_lineup_save_auto_rescore.sql` — `_rescore_matchups_for_fantasy_team`, trigger `fantasy_lineups_rescore_after_save`
- `scripts/verify-lineup-auto-rescore.mjs` + `.agents/config` VERIFY line
- `docs/ops.md` — lineup fixes vs platform finalize

## Verify
`node scripts/verify-lineup-auto-rescore.mjs` — **skipped here** (local `docker compose` db not running). Run after migration apply on stack.

## Deploy
Apply migration `20251217000005` on prod Postgres before relying on auto-rescore.