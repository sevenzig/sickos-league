---
name: resume
description: Restore context at the start of a session continuing earlier work. Lists open tasks and ideas, reads the handoff and map state, briefs the user, and names the next skill. Writes nothing.
---

# Resume

Surface what exists. Do not start coding and do not re-derive what the records already say.

## Process

1. Read `.agents/config`, `AGENTS.md`, `.agents/principles.md`.
2. List open tasks: folders in `{RECORDS}/tasks/` whose `task.md` status is not `done`. If the user named a task, use it. If several are open, list them and ask which.
3. For the chosen task read `handoff.md` if present, else `task.md` plus the newest record (`review.md` > `brief.md` > `spec.md`).
4. Read `{MAP}` Meta and `## Unknowns`. Run `git status` and `git log -5 --oneline` and compare with the record.
5. List ideas with status `ready` (count and titles).
6. Brief in chat:
   - where we left off (task, tier, status)
   - system state (map current or stale; working tree clean or not; last verify result in the records)
   - open questions, inherited as they are
   - recommended next skill

## Routing

| State | Next |
|---|---|
| No task, `ready` ideas exist | `ideas`, then `add` |
| Map stale or drift pending | `orient` (incremental) |
| `spec.md` draft | `spec` (finish and approve) |
| `spec-approved`, no `brief.md` | `build` |
| `review.md` FAIL | `build` |
| `brief.md` present, no PASS review | `review` |
| `review.md` PASS, not committed | `commit` |
| Done with open questions | `edit` or `add` for the follow-up |
| Done, no open questions | confirm with the user |
| No records at all | `orient` (full) |

Wait for the user to confirm before running the next skill.

## Wiring

- Reads: records, `{MAP}`, git state.
- Writes: nothing.
