title: Standings + season W/L/T chart match duel scorecard styling
status: shipped
task: tasks/20251216-league-home-ui-polish
kind: fix
source: user
risk-paths: none
task:
created: 2026-12-16

## Why

League home now uses the compact **duel** `MatchupCard` (split score strip, calm win/loss hierarchy, `text-score` / `text-caption`, semantic `success`/`danger` tokens, bench row). The bottom **Standings** table and **Season W/L/T** grid on the same page still use heavier chrome (gradient table header, large cell padding, saturated W/L/T pills with `scale-110` hover, raw `green-400`/`red-400` streak colors, `yellow-500` ties). Visually they read as a different product and compete with the scorecards for attention.

## What done looks like

- `StandingsTable` and `SeasonWLTChart` on league home (and any shared standings surface) feel like the same family as the new `MatchupCard`: `Panel` rhythm, type roles (`text-heading`, `text-caption`, `text-label`), tabular nums, semantic tokens — **no decorative gradients or “2026” motion chrome**.
- **W/L/T meaning is obvious** without loud UI: W/L/T cells use the same semantic colors as elsewhere; ties use `warning` (not ad-hoc yellow blocks) unless project docs say otherwise.
- **Density** aligns with the home fixture + scorecard pass: tighter row padding on narrow viewports; bottom grid gap matches matchup grid (`gap-2` / `gap-8` → consistent step — pick one and apply to `LeagueView` bottom `bottom-grid`).
- **Accessibility (better-interface):** every interactive W/L/T cell has an **accessible name** (fixture pattern: “{team}, week {n}, win|loss|tie”); use native `<button>` per cell where possible instead of `role="button"` on `<td>` without a name. Focus rings use `ring-ring`. Legend swatches are `aria-hidden`.
- Review mocks: `design-test/standings-wlt-mock-261216.html` (3 standings + 3 W/L/T tabs each). Pick combinations before React.

## Open questions

1. **Scope:** `StandingsTable` everywhere it mounts (`LeagueView`, `LeagueStandingsPage`) + `SeasonWLTChart` on `LeagueView` only — or also the legacy W/L/T grid on archive `Home.tsx`?
   - **Recommend:** shared components only (`StandingsTable.tsx`, `SeasonWLTChart.tsx`); skip archive `Home.tsx` unless you want full parity.
2. **W/L/T cell interaction:** drop `group-hover:scale-110` and strong ring hover on every cell?
   - **Recommend:** yes — calmer hover (background only or subtle ring), consistent with duel card (no high-frequency motion).
3. **Tie color:** keep saturated `yellow-500` pills or shift to `warning` token / outline style?
   - **Recommend:** `warning` background at lower saturation (readable with `text-foreground` or dark text per contrast check).
4. **Standings rank badges:** keep playoff tint badges (`success`/`warning` for top 4) or simplify to neutral ranks with one highlight for #1?
   - **Recommend:** keep playoff signal but use design-system `Badge` variants only (no one-off greens).
5. **Ship order:** mock HTML first or implement directly from fixture `league-home-ui-test-261008.html` standings + `wltHtml()`?
   - **Recommend:** implement from fixture + new scorecard as reference; mock only if tie/hover choices need another round.

## Notes

**Touch points**

- `src/components/league/StandingsTable.tsx` — row density, streak colors → `text-success` / `text-danger`, mono columns.
- `src/components/tables/SeasonWLTChart.tsx` — thead (drop gradient), cell buttons, legend, tooltip portal styling, record column color.
- `src/pages/LeagueView.tsx` — `bottom-grid` gap / column balance with matchup row above (`gap-2` scorecards vs `gap-8` tables today).

**Reference**

- Shipped scorecard: `src/components/matchup-cards/2-team/MatchupCard.tsx`; design `design-test/weekly-scorecards-mock-261216.html` (Duel, calm variant).
- Fixture parity: `design-test/league-home-ui-test-261008.html` `standingsHtml()`, `wltHtml()` (includes `aria-label` on `.wlt` buttons).

**better-interface hooks (for `/edit`)**

- HIGH if unchanged: W/L/T `<td role="button">` without accessible name (current `SeasonWLTChart.tsx` ~145–158).
- MEDIUM: state (W/L/T) relies on color-only pills — add visible letter + label (already has letter; ensure name for AT).
- MEDIUM: `text-green-400` / `text-red-400` streak in standings instead of `success`/`danger` tokens.

**Related ideas**

- `weekly-scorecards-size-and-polish` — duel card portion built (pending commit); this idea is the **next slice** (standings + WLT).
- `matchup-card-accessible-name` — implemented in new `MatchupCard` (`aria-label` + trophy `sr-only`); can mark **shipped** when scorecard task commits.

**Tier guess when promoted:** `standard` (two components, a11y names, responsive pass).

**Duplicates:** none. Does not include `MatchupModal` score hero sizes.