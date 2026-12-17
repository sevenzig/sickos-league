---
name: verify
description: Run the project's objective checks (typecheck, tests, dependency audit, secret scan) and report each as pass, fail, or skipped. Use inside build and review, or alone before any commit.
---

# Verify

One command answers "is this code sound": `.agents/scripts/verify.sh` (added in rollout step 2). It runs every `VERIFY name :: command` line in `.agents/config` and prints:

```
verify: typecheck-api    PASS
verify: test-shared      FAIL  (exit 1)
verify: secrets          SKIPPED  (gitleaks not installed)
verify: RESULT red
```

`RESULT` is `green` (all pass), `red` (any fail), or `partial` (no fail, at least one skipped).

## Baseline

`.agents/verify-baseline` lists checks that were already failing or skipped when the workflow was adopted. They print `KNOWN-FAIL` / `KNOWN-SKIP` and do not make the result red or partial, so gates block only **new** problems. `verify.sh --strict` ignores the baseline; `audit` always uses `--strict`. When a baselined check passes, the script says so: remove its line. Never add a line to hide a check you broke; only the user adds baseline entries.

## Rules

- Run it; do not infer results from reading code.
- Never report a skipped check as passed. Say which was skipped and why.
- If `verify.sh` does not exist yet, run the `VERIFY` commands from `.agents/config` by hand, one at a time, and report the same way.
- Do not edit `config` or the script to make a check pass. Fix the code, or tell the user the check itself is wrong.
- Only `green` allows `Cleared for commit: yes`.

## Wiring

- Reads: `.agents/config`.
- Writes: nothing. Output is pasted into `brief.md ## Verify` and `review.md ## Verify Summary`.
- Consumed by: `build`, `review`, `audit`, CI, the git pre-commit gate.
