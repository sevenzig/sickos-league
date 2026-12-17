title: League Admin GroupMe buttons to send league-wide messages on demand
status: ready
task: tasks/20261217-groupme-admin-manual-broadcast
kind: feature
source: user
risk-paths: src/pages/LeagueAdmin.tsx, server/src/leagueGroupme.ts, server/src/groupme.ts, db/migrations/
created: 2026-12-17

## Why

League owners run sickos chatter in GroupMe. Cron already posts Wed/Sun lineup reminders and post-finalize `week_scores`, but the commissioner sometimes needs the **same** league-wide copy **now** (nudge before kickoff, re-send after a config fix, or scores after a locked-week lineup correction) without waiting for the schedule or re-running platform finalize for the whole season.

League Admin already has owner-only **Save GroupMe** and **Send test** (`POST /api/leagues/:id/groupme/test` — arbitrary short text, not lineup/score templates). This idea adds **template broadcasts** tied to real league state.

Distinct from `groupme-commissioner-chat-commands` (owner types `@bot admin …` in chat); this is authenticated **web UI** only, same trust model as config + test.

## What done looks like

1. **League Admin → GroupMe tab** (owner only, GroupMe enabled, not archived): **Send to group** section with:
   - **Send lineup reminder** — current open week for this league only.
   - **Send week scores** — dropdown defaulting to latest week with complete scored `league_matchups` in this league.
   Buttons show loading/disabled state; inline success/error like today’s `groupmeMessage`.

2. **Lineup reminder content** — Same logic as automated enqueue + `renderMessage` for live state:
   - Opt-in missing managers → saved + still-need lists + lineups URL (+ starts block when present).
   - Every managed team has saved → **All lineups set … Spergon Out!** (even mid-week).
   - Skip with clear UI reason when send would be empty (e.g. only opted-out managers missing).

3. **Week scores content** — Same `week_scores` template as post-finalize for selected week.

4. **API** — Owner-only `POST /api/leagues/:id/groupme/broadcast` (or two narrow routes) with rate limit (~3/min/league). **Immediate** `postGroupMeMessage` after `renderMessage`; no client token exposure.

5. **Dedupe** — Manual sends **do not** share Wed/Sun/`week_scores` outbox dedupe keys; cron and manual are independent. Manual may repeat same day.

6. **Verify** — Member 403; owner dry-run success; payload/copy matches fixture.

7. **Docs** — `groupme-bot-operational.md` documents manual sends.

**Out of scope:** freeform broadcast (test exists); Wed/Sun separate buttons; chat commissioner commands.

## Open questions

*(Resolved 2026-12-17)*

| # | Decision |
|---|----------|
| Buttons | Lineup reminder + week scores only |
| Delivery | Immediate post, same `renderMessage` |
| Dedupe | Independent from cron |
| Lineup week | Current open week only |
| Role | League owner only (unchanged from config/test) |

## Notes

- Factor single-league payload builders shared with `enqueue_groupme_*` to avoid copy drift.
- Single-league `week_scores` builder from `enqueue_groupme_week_scores` logic.
- **Tier:** `standard`.
- **Promote:** `/edit` or `/add` with slug `groupme-admin-manual-broadcast-buttons`.