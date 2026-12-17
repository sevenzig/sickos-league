title: Matchup card has no accessible name
status: shipped
task: tasks/20251216-league-home-ui-polish
kind: audit-finding
source: audit better-interface conversation 2026-12-16
severity: HIGH
risk-paths: none
task:
created: 2026-12-16

## Why

Weekly MatchupCard is a `role="button"` with Enter/Space handlers but no accessible name. Screen-reader and name-from-contents users get an unnamed control. Design fixture already uses an `aria-label` of the form “Week N matchup, A score versus B score. View breakdown.” better-interface **Block** until fixed (WCAG 4.1.2).

## What done looks like

- Shared `MatchupCard` exposes `aria-label` with week, both team names, both scores, winner/tie when known, and “View breakdown.”
- Decorative trophy is SVG with `aria-hidden`; winner announced via `sr-only` “Winner” where applicable.
- Verified in built `MatchupCard` (2026-12-16 duel pass). Mark **shipped** on the same commit as scorecard styling.

## Open questions

1. ~~Scope: shared only vs archive~~ → **Resolved:** shared card only.
2. ~~Trophy a11y~~ → **Resolved:** shipped with card.
3. ~~Button vs role=button~~ → **Resolved:** keep `Panel` + `aria-label`.

## Notes

- Implementation: `src/components/matchup-cards/2-team/MatchupCard.tsx`.
- Archive `Home.tsx` duplicate unchanged.
- Tier: **small**; fold into scorecard commit rather than separate task unless you want a isolated commit for audit trail.