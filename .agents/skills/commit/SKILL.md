---
name: commit
description: Derive a conventional commit message from the task records after review passes. Refuses without a passing review.md (or green verify for small tasks). Presents the message for human confirmation; surfaces map drift.
---

# Commit

Build the message from records, not memory.

## Gate

- `standard` / `high-risk`: `{task}/review.md` must contain `Verdict: PASS`, `Verify: green`, `Cleared for commit: yes`. Otherwise stop and say what is missing.
- `small`: `{task}/brief.md` must contain `Verify: green`.
- The diff being committed must match what the records describe. If files outside `brief.md ## Changes Made` are staged, stop and list them.

## Process

1. **Type** from `brief.md ## Changes Made`: `feat` (new behavior) > `fix` > `refactor` > `test` > `chore` > `docs`. The highest applicable wins.
2. **Scope**: the module most named in `## Changes Made`. One short word, or omit.
3. **Subject**: `type(scope): subject`. Imperative, sentence case, no period, 72 characters max. From the first sentence of `brief.md ## Changelog`.
4. **Body**: root cause or motivation, then what changed, from `brief.md` and `findings.md`. Wrap at 72.
5. **Footer**: `BREAKING CHANGE:` from `## Contract Changes` when external; `Task: <task folder name>`; `Idea: <slug>` when `task.md` has one.

Present the message in a code block. Do not run `git commit` until the user confirms. After the commit: set `status: committed` in `task.md`.

## Drift

If `brief.md ## Drift Detected` exists, say after the message: run `orient` in incremental mode before the next task, and list the items.

## Wiring

- Reads: `task.md`, `review.md`, `brief.md`, `findings.md`.
- Writes: `status` in `task.md`. Nothing else.
- Triggers: `orient` (incremental) when drift exists. The git pre-commit gate repeats the gate check.
