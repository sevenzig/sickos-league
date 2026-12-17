# Handoff — GroupMe nfl schedule

**Shipped:** 2026-12-17  
**Idea:** `ideas/groupme-nfl-week-schedule.md` (status: shipped)

## Summary

Public GroupMe command `nfl` returns the NFL week schedule grouped by ET kickoff slots (`AWY vs HOM` under each header). Defaults to BQBL open week. Data from `matchups` first; ESPN fallback via `server/src/nflEspn.ts`.

## Deploy

Rebuild and restart **api** only. No DB migration.

## Verify

```bash
cd server && npm run build
cd .. && sh .agents/scripts/verify.sh
```

## Docs

- Repo: `docs/groupme-bot-operational.md`
- Wiki: `decisions.md`, `apis.md`, `deploy.md`, `index.md`