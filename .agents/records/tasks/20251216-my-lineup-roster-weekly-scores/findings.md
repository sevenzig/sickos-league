## Meta
date: 2026-12-16
spec-ref: spec.md approved
map-ref: 2026-12-16

## Attachment point
`LeagueLineups.tsx` loads per-week lineup state but never fetched `game_stats`. Home/Schedule use `getWeeklyQBPerformancesFromDb` + `computeBqblScore` via `useMatchupScores`.

## Blast radius
- `LeagueLineups.tsx` — direct change.
- `database.ts` / `scoring.ts` — read-only reuse.
- Opponent panel, save flow, RPCs — unchanged.

## Root cause
N/A (feature).