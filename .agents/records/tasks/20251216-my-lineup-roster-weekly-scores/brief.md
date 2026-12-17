## Meta
date: 2026-12-16
spec-ref: AC1–AC5

## Intent
Show per-roster-team BQBL week score and Started/Benched on My Lineup cards using existing stats fetch and scoring helpers (AC1–AC4).

## Changes
- `src/pages/LeagueLineups.tsx`: fetch week stats on `selectedWeek`; map by team name; render score and role labels on roster cards.

## Regression Check
- Save Lineup / kickoff locks: not affected (no logic change).
- Opponent panel: not affected (AC5).
- LeagueView/Schedule scoring: not affected.

## Verify
green — `npx tsc --noEmit` exit 0