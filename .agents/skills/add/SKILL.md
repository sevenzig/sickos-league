---
name: add
description: Add a new feature or capability end to end. Takes a ready idea or a plain request, picks a tier, then runs orient, spec, build, review, verify, commit, and handoff with hard gates. Use for anything that adds behavior.
---

# Add

Entry skill for new behavior. It orchestrates; the step skills hold the detail.

Read `.agents/README.md`, `.agents/principles.md`, `.agents/config`.

## Step 0: Set up the task

1. **Source.** Input is either an idea (`{RECORDS}/ideas/<slug>.md` with `status: ready`) or a plain request. For a request with no idea file, create one with `status: ready` first, so the work is always traceable. If the idea is `raw` or `shaped`, send the user to `ideas`.
2. **Task folder.** Create `{RECORDS}/tasks/<yyyymmdd>-<slug>/` with `task.md` (fields in README). `status: open`, `spec-approved: no`.
3. **Tier.** Propose `small`, `standard`, or `high-risk` with a one-line reason. Any path in `RISK_PATHS` forces `high-risk`. Ask the user to confirm or change. Write it to `task.md`.
4. Say: `task=<folder> tier=<tier>`.

## Chain

| Tier | Steps |
|---|---|
| `small` | `orient` (read-only) → `build` → `verify` → `commit` |
| `standard` | `orient` (incremental if drift pending, full if no map) → `spec` (user approves) → `build` → `review` → `commit` → `handoff` |
| `high-risk` | `standard`, with the spec's threat model complete and the user's explicit approval before `build` |

Rules:

- Stop at every gate failure. Do not skip, soften, or work around a gate.
- `review` FAIL → back to `build` with the failures; then `review` again. After three FAIL rounds on the same item, stop and bring the user the pattern.
- Do not run `git commit` without the user's confirmation of the message.
- After `commit`: if drift exists, run `orient` incremental before closing.
- At the end, anything deferred becomes a `raw` idea (see `ideas`).

## Wiring

- Reads: ideas, config, every step skill.
- Writes: `task.md`, idea status.
- Calls: `orient`, `spec`, `build`, `review`, `verify`, `commit`, `handoff`.
