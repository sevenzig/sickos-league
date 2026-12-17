title: GroupMe command to show NFL week schedule (nfl week X)
status: shipped
kind: feature
source: user (chat 2026-12-17)
risk-paths: server/src/groupmeCommands.ts, server/src/groupmeCallback.ts, server/src/nflKickoffs.ts
task: tasks/20261217-groupme-nfl-week-schedule
created: 2026-12-17

## Why

Today the GroupMe bot’s `matchup` command is **fantasy** head-to-head (`league_matchups`), not the NFL slate. ESPN is consumed only in the API process (`nflKickoffs.ts` → `matchups.game_time`). Managers in sickos GroupMe want the full **NFL week schedule** in chat on demand, grouped by kickoff window, without confusing it with fantasy `matchup`.

## What done looks like

1. **Command:** Public (no link), same as `scores` / `standings`.  
   - `@Bot nfl` → current BQBL open week (`currentOpenWeek`).  
   - `@Bot nfl week N` or `@Bot nfl N` (parse like `matchup`: bare integer or `week N`).  
   - Invalid args → `Usage: nfl [week N]`
2. **Data:** DB-first from `matchups` + `teams.name` (3-letter codes, away vs home). Live ESPN fallback only when week has zero rows (defaults). Kickoffs only — no scores (default).
3. **Message shape:**  
   - First line: `NFL Week N`  
   - Games sorted by kickoff ascending (America/New_York).  
   - **Group** consecutive games sharing the same kickoff window: blank-line-separated **slot header** only — `{weekday} {time} ET` (short weekday, 12h time, `ET` suffix — match `buildLineupReply`).  
   - **Game lines under that header:** `{AWY} vs {HOM}` (3-letter codes only; **do not** repeat day/time on each line).  
   - Away listed first (ESPN away @ home → `AWY vs HOM`).
4. **Empty / errors:** `No NFL schedule for week N yet.` when DB (and fallback) have no games; no fabricated times.
5. **Verify + docs:** extend `verify-groupme.mjs`; `help` mentions `nfl`; ops doc; fantasy `matchup` unchanged.
6. **Stretch deferred:** no auto-post after Wed kickoff sync (default).

## Open questions

(none — locked 2026-12-17)

| # | Decision |
|---|----------|
| 1 | DB-first; ESPN fallback if empty (default) |
| 2 | Default week = current open BQBL week (default) |
| 3 | **`nfl` / `nfl week X`** — not repurposing `matchup` |
| 4 | Kickoffs only, no scores (default) |
| 5 | **Slot header (`Thu 8:15 PM ET`) then `ABC vs DEF` lines under it**; split message if over GroupMe limit when implementing |
| 6 | On-demand only; no cron broadcast (default) |

## Notes

- **Sample output** (week 1 shape):

```
NFL Week 1

Wed 8:20 PM ET
NE vs SEA

Thu 8:35 PM ET
SF vs LAR

Sun 1:00 PM ET
TB vs CIN
NO vs DET
…
```

  ESPN week 17 can show `Sun 12:00 AM ET` placeholders until `nflKickoffs` / manual sync writes real `game_time` — production text from DB once synced.
- **Abbreviations:** use `teams.name` (3-letter) in bot output; map ESPN→DB names on fallback path (`WSH`, `LAR`, etc.).
- **Related:** `groupme-deadline-lineup-command` (personal); fantasy `matchup` week-arg task.
- **Tier:** `small` (DB read + command); `standard` if ESPN fallback + message splitting in v1.
- **Promote:** `/add groupme-nfl-week-schedule`