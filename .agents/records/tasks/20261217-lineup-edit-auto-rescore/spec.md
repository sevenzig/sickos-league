## Meta
date: 2026-12-17
map-ref: 2026-12-16
adr-refs: none

## Requirement
When a commissioner or authorized manager saves a lineup for a **week-locked** league week and `game_stats` exist, persisted `league_matchups` scores must update automatically without platform admin **Finalize Week**.

## Inputs
- `fantasy_lineups` row change (`active_nfl_teams`) via `set_fantasy_lineup` / `set_fantasy_lineup_admin` / direct write.
- `weeks.is_locked = true` for that league/week.
- `leagues.season` scopes `game_stats`.

## Outputs
- Updated `league_matchups.team1_score`, `team2_score`, `is_complete` for 1–2 H2Hs involving the edited team.
- When week ≥ `regular_season_weeks`, `_advance_playoffs(league_id)` may run (same as `finalize_week_scores`).
- No GroupMe `week_scores` enqueue.

## Decisions (from idea recommendations)
1. Auto on save (trigger), not League Admin button.
2. Same auth as lineup save (trigger follows DB write).
3. Playoffs advance on rescore when applicable.
4. No duplicate GroupMe posts.
5. Incomplete → complete when both sides become scoreable; clear scores when not.

## Invariants
- `compute_lineup_score` partial-stats rules unchanged.
- `finalize_week_scores` / `platform_finalize_week` unchanged (platform admin still valid).
- RPC allowlist unchanged.

## Boundaries
- No CSV import changes; no client hook changes required for correctness.
- No new authenticated RPC.

## Acceptance Criteria
- **AC1:** Given locked week W with full `game_stats` and finalized matchup, when owner `set_fantasy_lineup` changes starters, then matchup scores update without `finalize_week_scores`. *Check:* `verify-lineup-auto-rescore.mjs`.
- **AC2:** Given matchup not scoreable (missing stats), when lineup save on locked week, then row stays or becomes incomplete. *Check:* same script optional case / code review.
- **AC3:** `verify-phase4.mjs` still passes (idempotent finalize).
- **AC4:** `docs/ops.md` notes lineup-only fixes no longer require platform finalize.

## Risks
- Trigger runs on bulk lineup writes during finalize before week lock — mitigated: week lock happens after auto-fill in `_finalize_league_week_lineups`.
- Playoff bracket re-advance after correction — accepted per decision 3.

## Threat Model
- Trigger is SECURITY DEFINER internal; only runs after authorized lineup writes (existing `set_fantasy_lineup` gates). No new caller surface.

## Efficiency Note
- 1–2 matchup updates per lineup save; `compute_lineup_score` per side.

## Approval
status: approved