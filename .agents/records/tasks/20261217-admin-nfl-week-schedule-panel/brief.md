# Brief

## Changes

- `server/src/nflScheduleLoad.ts` — shared DB/ESPN schedule load + admin JSON builder
- `server/src/adminNflSchedule.ts` — `GET /api/admin/nfl-week-schedule`
- `server/src/groupmeCommands.ts` — use shared loader
- `server/src/index.ts` — mount `/api/admin`
- `src/services/adminNflSchedule.ts`, `src/components/admin/AdminNflWeekReference.tsx`
- `src/pages/AdminImport.tsx` — unified week/season + reference panel
- `scripts/verify-admin-nfl-schedule.mjs`, `docs/ops.md`

Verify: green server + web build; `node scripts/verify-admin-nfl-schedule.mjs` when API + db up.