# Spec — League home UI polish

## Acceptance criteria

- **AC1:** `MatchupCard` uses duel layout (split score strip, winner top-edge + tint + trophy, roster row with bench alternates from roster minus active starters).
- **AC2:** `StandingsTable` uses compact panel (`padding="md"`), semantic streak tokens, tighter rows.
- **AC3:** `SeasonWLTChart` uses calm cells (native buttons, `aria-label`, token fills), flat header, muted record column; hover shows `WltDuelPeek` (compact duel strip, both team names visible, portal padding).
- **AC4:** `RecordTable` on standings page matches compact standings tokens/density.
- **AC5:** `LeagueLineups` keeps NFL card state semantics; panel/badges calmer, no tile glow shadows.
- **AC6:** `LeagueView` matchup grid and bottom standings/WLT grid use consistent `gap-2`.
- **AC7:** Design mocks document choices (`standings-wlt-mock`, `weekly-scorecards-mock`, `league-followon-ui-mock`).

## Invariants

- No change to scoring, schedule, or auth contracts.
- W/L/T cell click still opens matchup modal via existing `openWLTModal` flow.
- Archive `Home.tsx` unchanged.

## Boundaries

- Do not restyle `MatchupModal` (fixture kept).
- Do not refactor unrelated pages (GroupMe admin, etc.) in this commit.

## Manual checks

- League home: scorecards, standings, W/L/T B; hover W/L/T cell on completed week.
- Standings tab: records table compact.
- My Lineup: emerald/blue/bye cards unchanged semantically; less chrome noise.