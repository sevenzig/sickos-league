## Summary
Complete CSV-once / lineup-rescore contract: migration 000006 + admin/ops copy (audit SC-01, SC-02, SC-03).

## Changes
- `db/migrations/20251217000006_lineup_rescore_explicit.sql` — `_maybe_rescore_lineup_week`, explicit hook in `set_fantasy_lineup` / `set_fantasy_lineup_admin`, improved trigger
- `src/pages/AdminImport.tsx` — clarify no re-upload for lineup fixes; Finalize Week scope
- `docs/ops.md` — commissioner post-lock saves; confirm step

## Deploy
`docker compose -f docker-compose.prod.yml up -d --build api`

## Verify
`node scripts/verify-lineup-auto-rescore.mjs` (requires compose API on :3001)