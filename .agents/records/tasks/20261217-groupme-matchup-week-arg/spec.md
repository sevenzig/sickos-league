## Meta
date: 2026-12-17
map-ref: 2026-12-16
adr-refs: none

---

## Requirement

The `matchup` GroupMe bot command must default to the current open week and show
the matchup regardless of completion status, and must accept an optional week
specifier (`matchup 3`, `matchup week 3`, `matchup last`, `matchup last week`) to
retrieve any named week.

---

## Inputs

| Name | Type | Valid range | Invalid / missing behaviour |
|---|---|---|---|
| `rawArgs` | `string[]` | 0–2 whitespace-split tokens from the message after the verb | 0 tokens → use current open week; unrecognised pattern → reply with usage hint |
| Week specifier (parsed from rawArgs) | one of: absent \| integer 1–18 \| "last" \| "last week" | 1–18 for a league season | Out-of-range integer → "No matchup for week N." (not an error) |

**Specifier forms accepted (case-insensitive):**
- *(no args)* → current open week
- `3` → week 3
- `week 3` → week 3
- `last` → open week − 1
- `last week` → open week − 1

Anything else (e.g. `matchup foo`, `matchup next`) → usage reply: `Usage: matchup [week N | last week]`

---

## Outputs

**Normal — matchup found:**
```
Week N — Your Team X.XX vs Opponent X.XX        (complete)
Week N — Your Team vs Opponent (in progress)    (not complete / no scores)
```
Team names are taken from `fantasy_teams.team_name`. The calling user's team
is always listed first (same as current behaviour for completed matchups).

**Normal — no matchup scheduled for the requested week:**
```
No matchup for week N.
```

**Error — no open week exists (league not started):**
```
No active week found.
```

**Error — unrecognised specifier:**
```
Usage: matchup [week N | last week]
```

Side effects: none. No DB writes.

---

## Invariants

1. The function must not write to any table.
2. `fantasyTeamId` and `leagueId` come from `groupme_user_links` (set at link time by authenticated user) — the caller guarantees these are valid before invoking `buildMatchupReply`.
3. All DB queries use `adminPool` with parameterised inputs — no string interpolation of user-supplied values.
4. The 200-immediate-response pattern for the GroupMe webhook is preserved; `buildMatchupReply` runs inside the async command block, not on the synchronous response path.
5. The external contract for `buildMatchupReply` changes signature from `(fantasyTeamId, leagueId)` to `(fantasyTeamId, leagueId, rawArgs: string[])`. The only call site is `groupmeCallback.ts` line 141 — that call site must be updated. No other file calls this function.
6. `buildScoresReply` already accepts an optional week arg (`args[0]`); `buildMatchupReply` follows the same pattern so the two commands behave consistently.

---

## Boundaries

- No changes to any DB schema, migration files, or SQL functions.
- No changes to any file outside `server/src/groupmeCommands.ts` and `server/src/groupmeCallback.ts`, except the verify script (`scripts/verify-groupme.mjs`).
- No changes to the HTTP route layer, auth middleware, or rate-limiter.
- No changes to the `start`, `roster`, `lineup`, `scores`, or `standings` commands.

---

## Acceptance Criteria

**AC1** — Default shows current week in-progress
Given a linked user whose current week matchup is not yet complete,
when they send `@bot matchup`,
then the reply is `Week N — Their Team vs Opponent (in progress)`.
*Check: unit test / stub with `is_complete = false, scores null`.*

**AC2** — Default shows current week complete
Given a linked user whose current week matchup is complete with scores,
when they send `@bot matchup`,
then the reply is `Week N — Their Team X.XX vs Opponent X.XX`.
*Check: unit test / stub with `is_complete = true, scores populated`.*

**AC3** — Explicit week number
Given a linked user and a completed week 1 matchup,
when they send `@bot matchup week 1` or `@bot matchup 1`,
then the reply contains `Week 1`.
*Check: manual or e2e against seeded data.*

**AC4** — `last` / `last week` resolves to open week − 1
Given current open week is N (N > 1),
when they send `@bot matchup last` or `@bot matchup last week`,
then the reply contains `Week N-1`.
*Check: unit test against stubbed `currentOpenWeek`.*

**AC5** — Unknown specifier returns usage hint
Given any linked user,
when they send `@bot matchup foo`,
then the reply is `Usage: matchup [week N | last week]`.
*Check: unit test against `parseMatchupWeek('foo', 5)`.*

**AC6** — No matchup for the requested week
Given a linked user and no matchup row for week 7,
when they send `@bot matchup 7`,
then the reply is `No matchup for week 7.`.
*Check: unit test / query stub returning empty rows.*

**AC7** — Calling user's team is always listed first
Given a completed matchup where the user's team is `fantasy_team2_id`,
when they send `@bot matchup`,
then the reply lists their team name before the opponent's.
*Check: unit test flipping team1/team2 assignment.*

---

## Risks

- **`currentOpenWeek` returns null** if the league has no weeks table row. Guard: return `No active week found.` and exit early. Already handled by existing code path; must be preserved.
- **`last week` when open week is 1** produces week 0. Guard: return `No matchup for week 0.` (the query will return no rows, handled by the no-matchup branch).
- **Two-word specifier collision**: "last week" is two args; the bigram check must run before the single-word check to avoid treating "last" as an unknown when "week" follows. This mirrors the `parseTeamTokens` bigram-first approach.

---

## Threat Model

Entry point: `POST /api/groupme/callback` (GroupMe webhook).

| Who can call | What they control | Must not be able to do | Control |
|---|---|---|---|
| GroupMe server (verified by `GROUPME_CALLBACK_SECRET`) | `text`, `sender_id`, `group_id` | Retrieve another user's matchup; query arbitrary weeks | `fantasyTeamId` resolved only from authenticated link; week is parsed to integer 1–18 or null — no raw string reaches a query |
| Any group member (by crafting a text message) | The week specifier string | Cause unbounded DB scan or error leak | Integer parse + range check before query; query uses `$` params |

No secrets or personal data returned. Scores and team names are league-visible.

---

## Efficiency Note

Hot path per command: 1–2 DB round-trips (1 `currentOpenWeek` SELECT + 1 matchup SELECT).
Both are indexed on `(league_id, week)`. No loops, no unbounded queries.
No change from current behaviour.

---

## Approval
status: approved
