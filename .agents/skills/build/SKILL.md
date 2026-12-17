---
name: build
description: Implement an approved spec with the smallest effective change, for a new feature or a repair. Use after spec (standard, high-risk) or directly for small tasks. Writes findings.md and brief.md; changes application code.
---

# Build

Understand first, change the least, record why. This skill covers both new features and repairs.

## Prerequisites

- `task.md` in the task folder. Its `tier` decides the inputs:
  - `standard` / `high-risk`: `spec.md` with `status: approved` and `spec-approved: yes` in `task.md`. If not, stop and run `spec`.
  - `small`: no spec. State the intent and the check that will prove it in `brief.md` before editing.
- `{MAP}`. Its coupling map sets the blast radius. **External** and **shared** contracts are off limits unless `spec.md` permits the change.
- If `review.md` exists with `Verdict: FAIL`, fix each listed failure; do not re-do the whole task.

## Process

### Understand (writes `findings.md`; skip the repair parts for new features)

1. **Reproduce or locate.** For a bug: reproduce it, ideally as a failing test. For a feature: find the code the change attaches to. Quote the symptom or the attachment point.
2. **Root cause (bugs).** Trace to the mechanism, in cause-and-effect words. Give confidence (high / medium / low). List competing hypotheses you ruled out and why.
3. **Blast radius.** Every file, function, type, and interface that could be affected, using `{MAP} ## Coupling Map`.

### Change

4. **Intent.** One sentence, mapped to acceptance criteria ids. If the intent maps to no criterion, fix the spec first or drop the intent.
5. **Test first.** For a fix, write the failing test. For a feature, write the test for the first acceptance criterion. Test through the module's interface, not its internals.
6. **Implement.** The least code that makes the test pass. No new dependencies, patterns, or abstractions unless the spec needs them. Match existing style. Follow the quality bar in `principles.md` items 9–10: validate input, enforce authorization on the server, no secrets in code or logs, no unbounded queries.
7. **Run `verify`.** Fix what is red. Do not mark anything skipped as passed.
8. **Regression check.** For each blast radius item: affected or not affected, with the reason.
9. **Drift.** If entry points, data flows, contracts, implicit contracts, coupling, or the security surface changed, write `## Drift Detected` naming what changed.

## Output

`{task}/findings.md`:

```
## Meta        date, spec-ref, map-ref
## Symptom / Attachment Point
## Intended Behavior
## Root Cause   (bugs; confidence)
## Competing Hypotheses
## Blast Radius
```

`{task}/brief.md`:

```
## Meta        date, spec-ref, map-ref
## Intent      (maps to AC ids)
## Changes Made     file/function — one sentence: what and why
## Preserved / Out of Scope
## Contract Changes     with every affected call site
## Tests Added or Changed
## Spec Validation      each AC: pass | fail — one sentence
## Regression Check
## Verify
Verify: green | red | partial      (this exact line; the commit gate reads it for small tasks)
<paste the verify summary>        (run verify.sh with no --strict; baselined checks show as KNOWN-*)
## Changelog    plain words: what was missing or broken, what changed, why it is right
## Status       resolved | partial | pending verification
## Drift Detected   (only if something changed)
```

Set `status: building` in `task.md` at the start, `reviewed` is set by `review`.

## Wiring

- Reads: `task.md`, `spec.md`, `{MAP}`, `review.md` (on retry).
- Writes: code, `findings.md`, `brief.md`.
- Consumed by: `review`, `commit`, `handoff`, `orient` (drift).
