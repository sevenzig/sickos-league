# Brief

## Changelog

Align league home UI with duel scorecard family: compact standings and records, calm W/L/T grid with accessible cells, compact hover peek, calmer lineup panel chrome, tighter grid gaps, and HTML design mocks.

## Changes Made

- `src/components/matchup-cards/2-team/MatchupCard.tsx` — duel layout, bench breakdown, a11y.
- `src/components/matchup-cards/WltDuelPeek.tsx` — W/L/T hover peek (new).
- `src/components/league/StandingsTable.tsx`, `RecordTable.tsx` — compact B styling.
- `src/components/tables/SeasonWLTChart.tsx` — calm B + peek portal.
- `src/hooks/useMatchupScores.ts` — bench breakdown for cards.
- `src/pages/LeagueView.tsx`, `LeagueSchedule.tsx`, `LeagueLineups.tsx` — wiring and chrome.
- `design-test/*-mock-261216.html` — design iterations.

## Verify

```
npm run build — PASS
.agents/scripts/verify.sh — RESULT green (groupme-policy, groupme-mention, groupme-e2e)
```

## Regression Check

- Manual: league home week with completed matchups; standings tab; lineups tile states.
- Build/typecheck covers TS compile of touched components.

## Contract Changes

None (presentation only).

## Drift Detected

Working tree contains unrelated GroupMe/server changes — exclude from this commit.