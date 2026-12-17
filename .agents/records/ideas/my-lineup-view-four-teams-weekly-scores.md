title: My Lineup — per-week BQBL scores for all rostered NFL teams
status: shipped
kind: feature
source: user
risk-paths: src/pages/LeagueLineups.tsx, src/services/database.ts, src/hooks/useMatchupScores.ts (reuse patterns), src/utils/scoring.ts
task: tasks/20251216-my-lineup-roster-weekly-scores
created: 2026-12-16

## Why

Managers roster four NFL teams but start only `teams_started_per_week` (1–4). My Lineup (`LeagueLineups.tsx`, tab **My Lineup**) shows pick/save state, kickoff locks, season start counts `n/4`, and opponent starters — not how many points each roster team actually scored. Home and Schedule already load `game_stats` via `getWeeklyQBPerformancesFromDb` and sum started teams through `computeMatchupScores` / `computeBqblScore`. Wiki backlog still says bench scores stay off the lineup page; this closes that gap so users can see what every roster team would have scored each week (started or benched), which supports start decisions and post-mortems without opening matchup modals.

## What done looks like

- On `/leagues/:leagueId/lineups`, for the **week selected** in `WeekNavigation`, each roster card shows that NFL team’s BQBL **point total** for that week when a `game_stats` row exists for the league season; otherwise **`—`** (no invented zeros).
- Totals use **`computeBqblScore`** on the same performance shape Home/Schedule use (consistent with finalized matchup cards).
- Each card visually indicates **started** (in saved/active lineup for that week), **benched** (rostered, not started), or **bye** (seeded bye / no stat row) without changing save or lock behavior.
- **Opponent panel unchanged** — no per-team scores for the opponent.
- **No** season-wide 4×weeks matrix in this task; **no** tap-to-expand breakdown modal on My Lineup in this task.
- After ship, wiki backlog line that bench scores stay off My Lineup is updated or removed.

## Open questions

Resolved (2026-12-16, user: defaults):

1. Selected week on roster cards only; no season grid in v1.
2. All four roster teams; started/benched/bye distinction on cards.
3. `—` until `game_stats` exists for team/week/season.
4. Point total on card only; no breakdown modal in v1.
5. Manager roster only; opponent panel unchanged.

## Notes

**Scope / options**

- Page: `src/pages/LeagueLineups.tsx` — load week stats when `selectedWeek` changes (pattern from `LeagueView.tsx` / `LeagueSchedule.tsx`: `getWeeklyQBPerformancesFromDb(week, league.season)`).
- Map NFL team name → performance: same as `useMatchupScores` (`perfByTeam[p.team]` keyed by full team name).
- Bye: no `game_stats` row → `—` or existing bye copy; do not change fantasy scoring rules.
- Leagues with `teams_started_per_week` &lt; 4: still four roster cards with per-team scores.
- **Duplicate / conflict:** Wiki backlog — update when shipped. Not a duplicate of scorecard polish or a11y ideas.
- Tier: **standard** (client fetch + UI; no new RPC required).

User request (original): a way for users to view all 4 of their teams and the scores they would have gotten per week on their my lineup page.