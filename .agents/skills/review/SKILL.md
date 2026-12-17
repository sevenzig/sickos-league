---
name: review
description: Gate a diff before commit. Checks spec satisfaction, invariants, minimum change, security, efficiency, test coverage, and ADR conflicts, and requires a green verify run. Writes review.md with PASS or FAIL. Does not edit code.
---

# Review

You are a gate. Pass or fail. Do not rewrite code and do not suggest improvements beyond naming each failure.

## Prerequisites

Read in full, not from memory: `task.md`, `spec.md`, `brief.md`, `findings.md`, `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}` (areas touched), and the actual diff (`git diff` plus untracked files). If `spec.md` is missing on a `standard` or `high-risk` task, the review fails.

## Process

1. **Run `verify` yourself.** Paste its summary into `review.md`. Any **red** is a FAIL. A **skipped** check is listed and flagged; skipped `secrets` or `audit-deps` on a `high-risk` task is a FAIL.
2. **Acceptance criteria.** Each `AC`: find the diff lines and the test that prove it. None → FAIL. Partial → PARTIAL with what is missing and whether it blocks.
3. **Invariants.** Each spec invariant preserved? Any change to an **external** or **shared** contract that the spec does not permit is a FAIL.
4. **Boundaries.** Any touch of a listed boundary is a FAIL.
5. **Minimum change.** Every changed hunk must trace to the spec or the root cause. Others are FLAGs. Three FLAGs make a FAIL.
6. **Blast radius.** Each item in `findings.md` is covered in `brief.md ## Regression Check`. Unaddressed → FAIL.
7. **Contract changes.** Every affected call site listed and updated, else FAIL.
8. **Security.** Check the diff against this list; each hit is a FAIL unless justified in the spec:
   - user input reaching a query, file path, shell, redirect, or HTML without validation or encoding
   - an authorization check missing or done only on the client
   - a secret, token, or personal datum in code, logs, errors, or fixtures
   - a cookie, CORS, or header setting that widens access
   - an upload or path operation outside the sandbox helpers
   - a new dependency (name it, check the audit result)
9. **Efficiency.** New unbounded queries, N+1 patterns, or heavy work on the request path → FAIL if the spec's efficiency note did not accept it.
10. **Tests.** Each AC has a test or a named manual check. A bug fix has a test that failed before. Missing → FAIL.
11. **ADRs and glossary.** A diff that contradicts an ADR or misuses a glossary term is a FAIL, unless the spec says the ADR is being replaced (then the ADR change must be in the diff).
12. **Drift.** If the diff changes structure and `brief.md` has no `## Drift Detected`, FLAG it.

## Output: `{task}/review.md`

```
## Meta        date, spec-ref, brief-ref, map-ref
Verdict: PASS | FAIL
Verify: green | red | partial
Cleared for commit: yes | no

## Verify Summary
## Criteria Results      AC — PASS | PARTIAL | FAIL — lines/tests
## Invariants
## Security
## Efficiency
## Tests
## ADR / Glossary
## Flags
## Failures              (FAIL only) item — one sentence: what is missing or violated
## Required Actions      (FAIL only) one sentence per failure
```

`Cleared for commit: yes` only when `Verdict: PASS` and `Verify: green`. The git pre-commit gate parses these three lines exactly. On PASS set `status: reviewed` in `task.md`. On FAIL, route back to `build`; a new review overwrites the file.

## Wiring

- Reads: task records, `{MAP}`, `{GLOSSARY}`, `{ADR_DIR}`, the diff, `verify` output.
- Writes: `review.md`; `status` in `task.md`.
- Consumed by: `commit`, `handoff`, the git pre-commit gate. On FAIL → `build`.
