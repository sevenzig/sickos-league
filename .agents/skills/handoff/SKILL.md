---
name: handoff
description: Compress a finished or paused task into handoff.md so a new session can continue without chat memory. Also updates the idea file and, if configured, writes a short summary to the wiki. Run at the end of every standard or high-risk task.
---

# Handoff

Write the portable record of the task. Add nothing that is not in the source records. Do not recommend next steps beyond listing open questions. Write no code.

## Process

1. Read `task.md`, `spec.md`, `findings.md`, `brief.md`, `review.md` (those that exist).
2. Write `{task}/handoff.md`:

```
## Meta
date:
task: <folder>
spec-ref, review-ref, map-ref (with dates)

## Problem
## Root Cause or Design
## Changes Made
## Preserved / Out of Scope
## Decisions        what was chosen, what was rejected, and why
## Open Questions   unresolved gaps, unverified callers, untested paths, deferred choices
## Status           resolved | partial | pending verification
## Map State        current | stale (drift items) | unknown
## Commit           hash if committed, else "not committed"
```

3. Set `status: done` in `task.md` if committed and no open questions block it; otherwise leave it.
4. **Idea link.** If `task.md` names an idea file, set its `status` to `shipped` (done) or leave it `ready` (partial), and add a `Task:` line.
5. **New ideas.** Anything out of scope worth doing later becomes a `raw` idea file (see `ideas`). Do not leave it only in prose.
6. **Wiki.** If `WIKI` in `.agents/config` is set and the folder exists, append short entries (3–6 lines each) to its `decisions.md`, `known-issues.md`, `deploy.md`, `apis.md` where the task touched them. If `WIKI` is empty or missing, skip silently. Never copy full records there; the repo is the source of truth.
7. Add one row to `{RECORDS}/tasks/INDEX.md`: `| <task folder> | <title> | <tier> | <status> |`. Create the file with a header row if absent.

## Wiring

- Reads: all task records.
- Writes: `handoff.md`, `tasks/INDEX.md`, idea files, optional wiki entries.
- Consumed by: `resume`. A task folder with `handoff.md` and status `done` is closed.
