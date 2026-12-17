---
name: edit
description: Change or fix existing behavior end to end (bug fix, regression, behavior change, refactor) with the smallest effective change. Picks a tier, then runs orient, spec, build, review, verify, commit, and handoff with hard gates.
---

# Edit

Entry skill for changing what exists. Same chain as `add`; the difference is the evidence required first.

Read `.agents/README.md`, `.agents/principles.md`, `.agents/config`.

## Step 0: Set up the task

1. **Source.** An idea (often an audit finding) or a plain request. Create an idea file if none exists, as in `add`.
2. **Task folder and tier.** As in `add`. A typo or one-file fix with no contract change is `small`. Bugs in auth, uploads, database, deploy, or secrets are `high-risk`.
3. **Evidence first.** For a bug, `build` must reproduce it (a failing test if possible) and state the root cause before changing code. For a behavior change or refactor, the spec lists the behavior that must stay the same, and tests that pin it exist before the change. If they do not exist, add them first as a separate small step.

## Chain

Identical to `add`:

| Tier | Steps |
|---|---|
| `small` | `orient` (read-only) → `build` → `verify` → `commit` |
| `standard` | `orient` → `spec` (approved) → `build` → `review` → `commit` → `handoff` |
| `high-risk` | `standard` + complete threat model + explicit approval before `build` |

Rules:

- No refactoring outside the spec. Unrelated problems become `raw` ideas, not edits.
- Refactors must leave every existing test green and change no external contract.
- Stop at every gate failure; three FAIL rounds on one item means stop and report the pattern.
- Do not run `git commit` without confirmation.

## Wiring

- Reads: ideas, config, step skills.
- Writes: `task.md`, idea status.
- Calls: `orient`, `spec`, `build`, `review`, `verify`, `commit`, `handoff`.
