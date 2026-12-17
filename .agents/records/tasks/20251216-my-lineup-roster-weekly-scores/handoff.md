## Meta
date: 2026-12-16
task: 20251216-my-lineup-roster-weekly-scores
spec-ref: 2026-12-16 approved
review-ref: PASS 2026-12-16
map-ref: 2026-12-16

## Problem
Managers could not see weekly BQBL points for benched roster teams on My Lineup.

## Root cause or Design
Page never loaded `game_stats`; only lineup selection UI.

## Changes Made
- `src/pages/LeagueLineups.tsx`: `getWeeklyQBPerformancesFromDb`, `computeBqblScore`, week score + Started/Benched on roster cards.

## Preserved / Out of Scope
Opponent panel, save/lock rules, no season grid, no breakdown modal.

## Decisions
Reuse Schedule/Home stats fetch pattern; show role labels when week seeded or stats exist.

## Open Questions
None for v1.

## Status
pending verification — manual smoke on lineups page with imported week

## Map State
current — no structural map update (client-only page field)

## Commit
not committed