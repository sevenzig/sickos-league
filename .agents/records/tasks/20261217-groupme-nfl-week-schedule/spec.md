## Meta
date: 2026-12-17
map-ref: 2026-12-16
adr-refs: none

---

## Requirement

The GroupMe bot must answer `@bot nfl` and `@bot nfl week N` with a formatted NFL regular-season schedule for that week (all games, grouped by kickoff window in America/New_York), using league context only to pick the default week when N is omitted.

---

## Inputs

| Name | Type | Valid range | Invalid / missing behaviour |
|---|---|---|---|
| `leagueId` | UUID | From `resolveLeagueByGroupId(group_id)` | Unknown group → callback returns 200, no reply (existing) |
| `rawArgs` | `string[]` | 0–2 tokens after verb `nfl` | See week parsing below |
| Week (parsed) | absent \| integer \| `week` + integer | 1–18 NFL regular season | Invalid pattern → usage reply; out-of-range integer → `No NFL schedule for week N yet.` |

**Week parsing (case-insensitive, mirror `parseMatchupWeek` without `last`):**
- *(no args)* → `currentOpenWeek(leagueId)`
- `3` → week 3
- `week 3` → week 3
- Anything else → `Usage: nfl [week N]`

**No `groupme_user_links` required** — public command like `scores` / `standings`.

---

## Outputs

**Normal — schedule found (multi-line text, one GroupMe message):**

```
NFL Week N

{weekday} {time} ET
{AWY} vs {HOM}
{AWY} vs {HOM}

{weekday} {time} ET
{AWY} vs {HOM}
```

- First line: `NFL Week N` where N is the resolved week number.
- Games sorted by `game_time` ascending.
- Consecutive games with the same formatted slot string share one slot header; blank line before each new slot header (after the title, before first slot, and between slot groups).
- Slot header and time formatting match `buildLineupReply` (`en-US`, `America/New_York`, short weekday, 12h time, ` ET` suffix).
- Game lines: `teams.name` for away (`team1`) and home (`team2`); convention `team1 = away`, `team2 = home` on `matchups`.

**Normal — no schedule data:**

```
No NFL schedule for week N yet.
```

After DB query returns zero usable games (no rows or all `game_time` null), optionally call ESPN scoreboard for `NFL_SEASON_YEAR` (default 2026) once; if still empty, same message.

**Error — usage:**

```
Usage: nfl [week N]
```

Side effects: none on DB. ESPN fallback is read-only HTTP when enabled.

---

## Invariants

1. Fantasy `matchup` / `mygame` / `score` verbs and replies unchanged.
2. GroupMe callback: 200 immediately; reply via `replyGroupMeInLeague` async (existing).
3. Parameterised SQL only; week integer never interpolated.
4. No new migrations or RPC surface.
5. `help` text lists `nfl` and distinguishes from fantasy `matchup`.

---

## Boundaries

- Touch only: `server/src/groupmeCommands.ts`, `server/src/groupmeCallback.ts`, optional shared ESPN helper extracted from `server/src/nflKickoffs.ts` (or inline fallback in commands module if extraction is overkill), `scripts/verify-groupme.mjs`, `docs/groupme-bot-operational.md`, wiki `~/wiki/projects/sickos-league/apis.md` (short note).
- Do not add cron/outbox templates, scores on slate, or auto-broadcast.
- Do not change `nflKickoffs` cron behaviour except deduplicating fetch logic if extracted.

---

## Acceptance Criteria

**AC1** — Default week  
Given a league with open week 5 and seeded `matchups` for week 5, when anyone sends `@bot nfl`, then the reply starts with `NFL Week 5` and lists all week-5 games grouped by slot.  
*Check: `verify-groupme.mjs`.*

**AC2** — Explicit week  
Given seeded week 1, when `@bot nfl week 1` or `@bot nfl 1`, then same as AC1 for week 1.  
*Check: verify script.*

**AC3** — Format  
Given two games in the same kickoff window, when schedule is rendered, then one slot header appears and two `AWY vs HOM` lines follow without repeating time on game lines.  
*Check: verify script assertion on fixture text.*

**AC4** — Empty week  
Given week 99 or week with no `matchups` and ESPN returns no events, when `@bot nfl week 99`, then reply is `No NFL schedule for week 99 yet.`  
*Check: verify script.*

**AC5** — Usage  
When `@bot nfl foo`, then `Usage: nfl [week N]`.  
*Check: verify script or policy.*

**AC6** — No link  
When sender has no `groupme_user_links`, `@bot nfl` still returns schedule.  
*Check: verify script.*

**AC7** — Help  
When `@bot help`, body includes `nfl`.  
*Check: verify script or manual.*

---

## Risks

- ESPN fallback latency on cold DB week could slow callback async work (mitigate: timeout + empty message).
- Placeholder ESPN times (`12:00 AM`) if fallback used before sync (mitigate: prefer DB; document ops).
- Long message for 16 games (~400–600 chars) stays under GroupMe limits; split only if implementation exceeds limit in test.

---

## Threat Model

| Entry | Caller | Controls | Must not | Control |
|---|---|---|---|---|
| `POST /api/groupme/callback` | GroupMe (secret) + any group member | `text`, `group_id` | DB writes, arbitrary league data leak | Existing callback secret + rate limit; week parsed to int 1–18; read-only queries; no user-supplied SQL |

No PII in reply beyond public NFL schedule. No secrets in response text.

---

## Efficiency Note

Hot path: 1× `currentOpenWeek` (if default week) + 1× schedule SELECT on `matchups`/`teams`; optional 1× ESPN HTTP if zero rows. O(games) formatting in memory, games ≤ 16 per week.

---

## Approval
status: approved