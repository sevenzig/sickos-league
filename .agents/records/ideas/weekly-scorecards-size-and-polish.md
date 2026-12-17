title: Weekly scorecards too large; most components lack lustre and polish
status: shipped
task: tasks/20251216-league-home-ui-polish
kind: fix
source: user
risk-paths: none
task:
created: 2026-12-16

## Why

League home weekly MatchupCards use large padding (`py-6`), `text-6xl` scores, and upsized logos. On phone they dominate the viewport; the design fixture’s `.compact` overrides (≈2rem scores, tighter pads, 28px logos) were never ported to React. Cards also feel unfinished (large VS pill, emoji trophy, raw type sizes instead of project roles). User asked for smaller scorecards and more polish.

## What done looks like

- **MatchupCard (duel layout):** shipped in working tree — compact split strip, winner hierarchy, roster row with bench alternates, `gap-2` grid on `LeagueView` / `LeagueSchedule`, `aria-label` on card. Reference: `design-test/weekly-scorecards-mock-261216.html`, wiki decisions 2026-12-16.
- **Follow-on (not this idea’s remaining scope):** standings + season W/L/T → see `league-standings-wlt-match-scorecard-styling.md`.

## Open questions

1. ~~Scope for the first task~~ → **Done:** MatchupCard + home/schedule grid only.
2. ~~Size target~~ → **Done:** denser at all breakpoints; `text-score` winner/loser scale.
3. ~~MatchupModal in same task?~~ → **No** (modal stays larger).
4. ~~Accessible name separate?~~ → **Shipped with card** (pending commit); `matchup-card-accessible-name` can close with scorecard commit.

## Notes

- Primary files: `MatchupCard.tsx`, `useMatchupScores.ts` (bench breakdowns), `LeagueView.tsx`, `LeagueSchedule.tsx`.
- Remaining “most components” polish: tracked in `league-standings-wlt-match-scorecard-styling.md`.
- Tier: card slice **standard**; commit + deploy web when user approves.