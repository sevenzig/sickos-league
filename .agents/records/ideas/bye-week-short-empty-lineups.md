title: Bye-week short / empty lineups
status: shaped
kind: feature
source: user
risk-paths: none
task:
created: 2026-12-16

## Why

When kickoffs are seeded, bye teams cannot be started. With a 4-team roster and `teams_started_per_week` of 2, three or four roster byes leave fewer than two eligible starters. Managers were stuck (Save blocked; finalize could raise). Rule: required starters = `LEAST(teams_started_per_week, eligible non-bye roster count)` — start the one that plays, or save empty when none play; open slots score 0.

## What done looks like

(Locks after open questions.)

## Open questions

1. Core rule already shipped (`6c712e4` / `20241031000050`; commissioner short-count `fe0276c` / `20241031000052`). Treat this idea as **follow-ups only**, or mark **dropped** / wait for `handoff` to `shipped`?
   - **Recommend:** follow-ups only — keep the file for remaining product holes, then `handoff` when those ship.
2. League Admin still marks a legal short lineup as **Missing**. Fix that display in this idea’s next task?
   - **Recommend:** yes — include Admin “Missing” vs legal short/empty as the next slice.
3. Prod: `000052` still needs api+web rebuild (known-issues). Is deploy in scope for whoever picks this up, or ops-only outside the idea?
   - **Recommend:** ops-only; idea tracks product gaps, not the restart checklist.

## Notes

**Scope / options**

- Already in tree: `set_fantasy_lineup` short/empty when seeded; finalize auto-fill short/empty; My Lineup dynamic `startersNeeded` + bye copy; verify cases in `verify-nfl-kickoff-locks.mjs`; Rules one-liner; wiki decisions/apis.
- Left: Admin Missing false positive; confirm prod image has `000052`.
- No MAP / GLOSSARY / ADR_DIR in repo yet — shaped from wiki decisions + code.
- Duplicate: none. Does not conflict with scorecard ideas.
