title: League home UI polish — duel cards, standings/WLT, peek, records, lineups chrome
tier: standard
status: reviewed
idea: ideas/league-standings-wlt-match-scorecard-styling.md
spec-approved: yes

## Scope (this task only)

League home visual family: `MatchupCard` duel, compact `StandingsTable`, calm `SeasonWLTChart` + `WltDuelPeek` hover, compact `RecordTable`, calm chrome on `LeagueLineups`, schedule/view spacing, design-test mocks.

**Out of scope:** `/archive` `Home.tsx`, `MatchupModal` fixture styling, `FantasyTeamRosterModal`, unrelated GroupMe / server changes in the working tree.

## Locked decisions (2026-12-16)

- Standings B compact; W/L/T B calm; follow-on mock 1 fixture modal, 2 compact records, 3 duel peek (B size + C strip), 4 lineups calm chrome, 5 legacy archive.
- W/L/T hover: compact duel peek (~216px + portal pad), no roster row.